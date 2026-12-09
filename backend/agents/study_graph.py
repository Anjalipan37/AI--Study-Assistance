from typing import TypedDict, Optional, List, Literal, AsyncIterator
from langgraph.graph import StateGraph, END, START
from langchain_anthropic import ChatAnthropic
from langchain_core.messages import SystemMessage, HumanMessage

from config import settings


class QuizContext(TypedDict):
    question: str
    topic: str
    source_chunks: List[str]


class AgentState(TypedDict):
    session_id: str
    user_message: str
    intent: str
    context_docs: List[dict]
    conversation_history: List[dict]
    quiz_context: Optional[QuizContext]
    response: str
    sources: List[str]


class StudyGraph:
    def __init__(self, vector_store):
        self.vector_store = vector_store
        self.llm = ChatAnthropic(
            model=settings.claude_model,
            api_key=settings.anthropic_api_key,
            temperature=0.7,
            max_tokens=2048,
        )
        self.graph = self._build_graph()

    # ── Graph construction ────────────────────────────────────────────────────

    def _build_graph(self):
        workflow = StateGraph(AgentState)

        workflow.add_node("router", self._router_node)
        workflow.add_node("teacher", self._teacher_node)
        workflow.add_node("quiz_generator", self._quiz_generator_node)
        workflow.add_node("quiz_evaluator", self._quiz_evaluator_node)
        workflow.add_node("searcher", self._searcher_node)

        workflow.add_edge(START, "router")
        workflow.add_conditional_edges(
            "router",
            lambda s: s["intent"],
            {
                "teach": "teacher",
                "general": "teacher",
                "quiz_generate": "quiz_generator",
                "quiz_evaluate": "quiz_evaluator",
                "search": "searcher",
            },
        )
        for node in ("teacher", "quiz_generator", "quiz_evaluator", "searcher"):
            workflow.add_edge(node, END)

        return workflow.compile()

    # ── Router ────────────────────────────────────────────────────────────────

    async def _router_node(self, state: AgentState) -> AgentState:
        has_active_quiz = state.get("quiz_context") is not None
        history_snippet = self._format_history(state.get("conversation_history", []), max_turns=3)

        system = (
            "You are an intent classifier for an AI study assistant.\n"
            "Classify the user message into exactly one of these intents:\n"
            "- teach        : user wants explanation / wants to learn ('what is X', 'explain X', 'how does X')\n"
            "- quiz_generate: user wants a quiz, test, or practice question\n"
            "- quiz_evaluate: user is answering an active quiz question\n"
            "- search       : user wants to find specific info in materials ('find', 'where is', 'search for')\n"
            "- general      : greeting, meta question, unclear intent\n"
            "Respond with ONLY the intent word."
        )

        user_content = (
            f"Active quiz in progress: {has_active_quiz}\n"
            f"Recent conversation:\n{history_snippet}\n\n"
            f"User message: {state['user_message']}\n\nIntent:"
        )

        resp = await self.llm.ainvoke([SystemMessage(content=system), HumanMessage(content=user_content)])
        intent = resp.content.strip().lower()

        # If quiz is active and user didn't ask for a new quiz or explicit search/teach
        if has_active_quiz and intent not in ("quiz_generate", "teach", "search", "general"):
            intent = "quiz_evaluate"

        valid = {"teach", "quiz_generate", "quiz_evaluate", "search", "general"}
        if intent not in valid:
            intent = "teach"

        return {**state, "intent": intent}

    # ── Teaching Agent ────────────────────────────────────────────────────────

    async def _teacher_node(self, state: AgentState) -> AgentState:
        docs = self.vector_store.similarity_search(state["user_message"], k=5)
        if not docs:
            return {**state, "response": _no_docs_msg(), "sources": [], "context_docs": []}

        context = _format_docs(docs)
        sources = _unique_sources(docs)
        history = self._format_history(state.get("conversation_history", []))

        system = (
            "You are an expert AI tutor. Teach the student using their uploaded study materials.\n"
            "- Explain clearly and progressively; use examples and analogies\n"
            "- Break complex topics into digestible parts\n"
            "- Reference specific content from the materials\n"
            "- Be encouraging and supportive"
        )
        user = (
            f"Study Materials:\n{context}\n\n"
            + (f"Conversation so far:\n{history}\n\n" if history else "")
            + f"Student question: {state['user_message']}"
        )

        resp = await self.llm.ainvoke([SystemMessage(content=system), HumanMessage(content=user)])
        return {**state, "response": resp.content, "sources": sources, "context_docs": docs}

    # ── Quiz Generator Agent ──────────────────────────────────────────────────

    async def _quiz_generator_node(self, state: AgentState) -> AgentState:
        docs = self.vector_store.similarity_search(state["user_message"], k=5)
        if not docs:
            return {**state, "response": _no_docs_msg(), "sources": [], "context_docs": []}

        context = _format_docs(docs)
        sources = _unique_sources(docs)

        system = (
            "You are an expert educator creating assessment questions.\n"
            "Generate ONE focused quiz question that tests understanding (not just recall).\n"
            "Format:\n**Question:** [question here]\n**Topic:** [brief topic label]\n"
            "Do NOT include the answer."
        )
        user = f"Study Materials:\n{context}\n\nGenerate a quiz question about: {state['user_message']}"

        resp = await self.llm.ainvoke([SystemMessage(content=system), HumanMessage(content=user)])

        quiz_ctx: QuizContext = {
            "question": resp.content,
            "topic": state["user_message"],
            "source_chunks": [d["content"] for d in docs[:3]],
        }
        return {
            **state,
            "response": resp.content,
            "sources": sources,
            "context_docs": docs,
            "quiz_context": quiz_ctx,
        }

    # ── Quiz Evaluator Agent ──────────────────────────────────────────────────

    async def _quiz_evaluator_node(self, state: AgentState) -> AgentState:
        quiz_ctx = state.get("quiz_context")
        if not quiz_ctx:
            return {
                **state,
                "response": "No active quiz found. Ask me to quiz you on a topic first!",
                "sources": [],
            }

        source_context = "\n\n".join(quiz_ctx.get("source_chunks", []))

        system = (
            "You are an expert teacher evaluating a student's answer.\n"
            "1. State whether the answer is correct / partially correct / incorrect\n"
            "2. Provide specific, constructive feedback\n"
            "3. Explain the correct answer using the study materials\n"
            "4. Encourage the student to keep learning"
        )
        user = (
            f"Reference Materials:\n{source_context}\n\n"
            f"Quiz Question: {quiz_ctx['question']}\n\n"
            f"Student's Answer: {state['user_message']}\n\nEvaluate:"
        )

        resp = await self.llm.ainvoke([SystemMessage(content=system), HumanMessage(content=user)])
        # Clear quiz context after evaluation
        return {**state, "response": resp.content, "sources": [], "quiz_context": None}

    # ── Search Agent ──────────────────────────────────────────────────────────

    async def _searcher_node(self, state: AgentState) -> AgentState:
        docs = self.vector_store.similarity_search(state["user_message"], k=7)
        if not docs:
            return {
                **state,
                "response": "No relevant information found in your study materials.",
                "sources": [],
            }

        context = _format_docs(docs, with_source=True)
        sources = _unique_sources(docs)

        system = (
            "You are a precise information retrieval assistant.\n"
            "Find and present the most relevant information from the study materials.\n"
            "Quote directly when relevant and cite the source document."
        )
        user = f"Study Materials:\n{context}\n\nSearch Query: {state['user_message']}"

        resp = await self.llm.ainvoke([SystemMessage(content=system), HumanMessage(content=user)])
        return {**state, "response": resp.content, "sources": sources, "context_docs": docs}

    # ── Public API ────────────────────────────────────────────────────────────

    async def run(
        self,
        session_id: str,
        user_message: str,
        conversation_history: List[dict],
        quiz_context=None,
    ) -> dict:
        initial: AgentState = {
            "session_id": session_id,
            "user_message": user_message,
            "intent": "general",
            "context_docs": [],
            "conversation_history": conversation_history,
            "quiz_context": quiz_context,
            "response": "",
            "sources": [],
        }
        result = await self.graph.ainvoke(initial)
        return {
            "response": result["response"],
            "intent": result["intent"],
            "sources": result.get("sources", []),
            "quiz_context": result.get("quiz_context"),
        }

    async def stream(
        self,
        session_id: str,
        user_message: str,
        conversation_history: List[dict],
        quiz_context=None,
    ) -> AsyncIterator[dict]:
        # Step 1: determine intent (fast, non-streaming router call)
        stub: AgentState = {
            "session_id": session_id,
            "user_message": user_message,
            "intent": "general",
            "context_docs": [],
            "conversation_history": conversation_history,
            "quiz_context": quiz_context,
            "response": "",
            "sources": [],
        }
        routed = await self._router_node(stub)
        intent = routed["intent"]

        # Step 2: retrieve context
        if intent in ("teach", "general", "quiz_generate", "search"):
            docs = self.vector_store.similarity_search(user_message, k=5 if intent != "search" else 7)
        else:
            docs = []

        sources = _unique_sources(docs)
        yield {"type": "metadata", "intent": intent, "sources": sources}

        # Step 3: build prompt based on intent
        messages = self._build_stream_messages(intent, user_message, docs, conversation_history, quiz_context)

        # Step 4: stream LLM tokens
        accumulated = ""
        async for chunk in self.llm.astream(messages):
            if chunk.content:
                accumulated += chunk.content
                yield {"type": "token", "content": chunk.content}

        # Step 5: update quiz context state on the frontend
        if intent == "quiz_generate" and docs:
            yield {
                "type": "quiz_context",
                "data": {
                    "question": accumulated,
                    "topic": user_message,
                    "source_chunks": [d["content"] for d in docs[:3]],
                },
            }
        elif intent == "quiz_evaluate":
            # Tell the frontend to clear the active quiz after evaluation
            yield {"type": "quiz_context", "data": None}

    # ── Helpers ───────────────────────────────────────────────────────────────

    def _build_stream_messages(self, intent, user_message, docs, history, quiz_context):
        context = _format_docs(docs) if docs else ""
        history_str = self._format_history(history)

        if intent == "quiz_evaluate" and quiz_context:
            src = "\n\n".join(quiz_context.get("source_chunks", []))
            system = (
                "You are an expert teacher evaluating a student's answer.\n"
                "State correctness, give constructive feedback, explain the correct answer, and encourage."
            )
            user = f"Reference:\n{src}\n\nQuestion: {quiz_context['question']}\n\nStudent Answer: {user_message}\n\nEvaluate:"

        elif intent == "quiz_generate":
            system = (
                "You are an expert educator. Generate ONE focused quiz question testing understanding.\n"
                "Format: **Question:** [question]\n**Topic:** [label]\nDo NOT include the answer."
            )
            user = f"Materials:\n{context}\n\nGenerate a quiz about: {user_message}"

        elif intent == "search":
            system = "You are a precise information retrieval assistant. Find and cite relevant information from the materials."
            user = f"Materials:\n{context}\n\nSearch: {user_message}"

        else:
            system = (
                "You are an expert AI tutor. Teach the student effectively using their study materials.\n"
                "Use clear explanations, examples, and break down complex topics."
            )
            user = (
                f"Materials:\n{context}\n\n"
                + (f"History:\n{history_str}\n\n" if history_str else "")
                + f"Question: {user_message}"
            )

        return [SystemMessage(content=system), HumanMessage(content=user)]

    def _format_history(self, history: List[dict], max_turns: int = 6) -> str:
        if not history:
            return ""
        recent = history[-max_turns * 2:]
        lines = []
        for m in recent:
            content = m["content"]
            if len(content) > 300:
                content = content[:297] + "..."
            lines.append(f"{m['role'].title()}: {content}")
        return "\n".join(lines)


# ── Module-level helpers ──────────────────────────────────────────────────────

def _no_docs_msg() -> str:
    return (
        "I don't have any study materials to reference yet. "
        "Please upload your notes, textbooks, or documents first using the upload panel."
    )


def _format_docs(docs: List[dict], with_source: bool = False) -> str:
    parts = []
    for doc in docs:
        if with_source:
            src = doc["metadata"].get("filename", "Unknown")
            parts.append(f"[{src}]\n{doc['content']}")
        else:
            parts.append(doc["content"])
    return "\n\n---\n\n".join(parts)


def _unique_sources(docs: List[dict]) -> List[str]:
    seen = set()
    sources = []
    for doc in docs:
        name = doc["metadata"].get("filename", "Unknown")
        if name not in seen:
            seen.add(name)
            sources.append(name)
    return sources

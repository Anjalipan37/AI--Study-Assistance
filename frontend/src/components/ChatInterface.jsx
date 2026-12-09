import { useState, useRef, useEffect, useCallback } from "react";
import { streamChat } from "../api/client.js";
import MessageBubble from "./MessageBubble.jsx";

const QUICK_ACTIONS = [
  { label: "Explain a concept", prompt: "Explain the main concepts from my study materials" },
  { label: "Quiz me", prompt: "Quiz me on my study materials" },
  { label: "Summarize", prompt: "Give me a summary of the key points in my materials" },
  { label: "Test my knowledge", prompt: "Test my understanding with a challenging question" },
];

export default function ChatInterface({ sessionId, mode, quizContext, onQuizContextChange, hasDocuments }) {
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState("");
  const [isThinking, setIsThinking] = useState(false);
  const [streamingId, setStreamingId] = useState(null);
  const bottomRef = useRef(null);
  const inputRef = useRef(null);
  const abortRef = useRef(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, isThinking]);

  const addMessage = useCallback((msg) => {
    setMessages((prev) => [...prev, { id: `${Date.now()}-${Math.random()}`, ...msg }]);
  }, []);

  const sendMessage = useCallback(
    (text) => {
      const trimmed = (text || input).trim();
      if (!trimmed || isThinking) return;

      setInput("");
      addMessage({ role: "user", content: trimmed });
      setIsThinking(true);

      // Placeholder for streaming assistant message
      const assistantId = `${Date.now()}-${Math.random()}`;
      setStreamingId(assistantId);
      setMessages((prev) => [
        ...prev,
        { id: assistantId, role: "assistant", content: "", intent: null, sources: [], isStreaming: true },
      ]);

      const abort = streamChat(sessionId, trimmed, quizContext, {
        onToken: (token) => {
          setMessages((prev) =>
            prev.map((m) =>
              m.id === assistantId ? { ...m, content: m.content + token } : m
            )
          );
        },
        onMeta: ({ intent, sources }) => {
          setMessages((prev) =>
            prev.map((m) =>
              m.id === assistantId ? { ...m, intent, sources } : m
            )
          );
        },
        onQuizCtx: (ctx) => {
          onQuizContextChange(ctx);
        },
        onDone: () => {
          setIsThinking(false);
          setStreamingId(null);
          setMessages((prev) =>
            prev.map((m) => (m.id === assistantId ? { ...m, isStreaming: false } : m))
          );
        },
        onError: (err) => {
          console.error(err);
          setIsThinking(false);
          setStreamingId(null);
          setMessages((prev) =>
            prev.map((m) =>
              m.id === assistantId
                ? { ...m, content: "Sorry, something went wrong. Please try again.", isStreaming: false }
                : m
            )
          );
        },
      });

      abortRef.current = abort;
    },
    [input, isThinking, sessionId, quizContext, addMessage, onQuizContextChange]
  );

  const handleKeyDown = (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  };

  const stopStreaming = () => {
    abortRef.current?.();
    setIsThinking(false);
    setStreamingId(null);
    setMessages((prev) => prev.map((m) => ({ ...m, isStreaming: false })));
  };

  const isEmpty = messages.length === 0;

  return (
    <div className="flex flex-col h-full">
      {/* Messages */}
      <div className="flex-1 overflow-y-auto scrollbar-thin px-4 py-4 space-y-4">
        {isEmpty && (
          <div className="flex flex-col items-center justify-center h-full text-center gap-6 py-12">
            <div className="w-16 h-16 rounded-2xl bg-primary-600/20 flex items-center justify-center">
              <svg className="w-8 h-8 text-primary-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5}
                  d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253" />
              </svg>
            </div>
            <div>
              <h2 className="text-xl font-semibold text-white mb-2">
                {hasDocuments ? "Ready to Study!" : "Upload Your Materials"}
              </h2>
              <p className="text-slate-400 text-sm max-w-sm">
                {hasDocuments
                  ? "Ask me to explain concepts, quiz you, or help you study your uploaded materials."
                  : "Upload your notes, textbooks, or documents from the sidebar to get started."}
              </p>
            </div>
            {hasDocuments && (
              <div className="grid grid-cols-2 gap-2 w-full max-w-sm">
                {QUICK_ACTIONS.map((action) => (
                  <button
                    key={action.label}
                    onClick={() => sendMessage(action.prompt)}
                    disabled={isThinking}
                    className="text-left px-3 py-2.5 rounded-xl bg-surface-800 border border-slate-700 hover:border-primary-500/50 hover:bg-surface-700 transition-colors text-sm text-slate-300 hover:text-white"
                  >
                    {action.label}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {messages.map((msg) => (
          <MessageBubble
            key={msg.id}
            role={msg.role}
            content={msg.content}
            intent={msg.intent}
            sources={msg.sources}
            isStreaming={msg.isStreaming}
          />
        ))}

        <div ref={bottomRef} />
      </div>

      {/* Active quiz banner */}
      {quizContext && (
        <div className="mx-4 mb-2 px-4 py-2.5 rounded-xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span className="text-amber-400 text-xs font-semibold flex-shrink-0">QUIZ ACTIVE</span>
            <span className="text-slate-300 text-xs truncate">Type your answer below</span>
          </div>
          <button
            onClick={() => onQuizContextChange(null)}
            className="text-slate-500 hover:text-slate-300 text-xs flex-shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Input area */}
      <div className="px-4 pb-4 flex-shrink-0">
        <div className="flex gap-2 items-end bg-surface-800 border border-slate-700 rounded-2xl p-2 focus-within:border-primary-500/50 transition-colors">
          <textarea
            ref={inputRef}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={
              quizContext
                ? "Type your answer..."
                : hasDocuments
                ? "Ask me to explain, quiz, or search your materials..."
                : "Upload documents first..."
            }
            disabled={!hasDocuments || isThinking}
            rows={1}
            className="flex-1 bg-transparent text-sm text-slate-100 placeholder-slate-500 resize-none outline-none min-h-[36px] max-h-32 py-1.5 px-2 scrollbar-thin disabled:opacity-50"
            style={{ height: "auto" }}
            onInput={(e) => {
              e.target.style.height = "auto";
              e.target.style.height = Math.min(e.target.scrollHeight, 128) + "px";
            }}
          />

          {isThinking ? (
            <button
              onClick={stopStreaming}
              className="flex-shrink-0 p-2 rounded-xl bg-red-500/20 text-red-400 hover:bg-red-500/30 transition-colors"
              title="Stop generating"
            >
              <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 24 24">
                <rect x="6" y="6" width="12" height="12" rx="2" />
              </svg>
            </button>
          ) : (
            <button
              onClick={() => sendMessage()}
              disabled={!input.trim() || !hasDocuments}
              className="flex-shrink-0 p-2 rounded-xl bg-primary-600 text-white hover:bg-primary-700 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                  d="M12 19l9 2-9-18-9 18 9-2zm0 0v-8" />
              </svg>
            </button>
          )}
        </div>
        <p className="text-center text-xs text-slate-600 mt-2">
          Shift+Enter for new line · Enter to send
        </p>
      </div>
    </div>
  );
}

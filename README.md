# 🎓 AI Study Assistant

An agentic AI study companion that answers questions from your own study material. Multiple specialised agents, orchestrated with **LangGraph**, retrieve relevant content through semantic search and generate grounded answers instead of relying on the LLM's memory alone.

---

## ✨ What It Does

- 📄 **Ingests study material** ([PDFs / notes / text files]) and indexes it for semantic search
- 🔍 **Retrieves relevant context** using vector embeddings (FAISS / Pinecone)
- 🤖 **Routes each question to the right agent** via LangGraph, for example [Q&A / summarisation / quiz generation / explanation]
- 💬 **Real-time chat UI** built in React
- 🔌 **REST API** (FastAPI) that exposes the whole pipeline

---

## 🏗️ Architecture

```
            ┌──────────────┐
            │  React UI    │
            └──────┬───────┘
                   │ HTTP / JSON
            ┌──────▼───────┐
            │   FastAPI    │
            └──────┬───────┘
                   │
        ┌──────────▼──────────┐
        │  LangGraph          │
        │  Orchestrator       │
        └───┬─────┬─────┬─────┘
            │     │     │
     ┌──────▼┐ ┌──▼────┐ ┌▼────────┐
     │Agent 1│ │Agent 2│ │Agent 3  │
     │[role] │ │[role] │ │[role]   │
     └──────┬┘ └──┬────┘ └┬────────┘
            └─────┼───────┘
            ┌─────▼───────┐
            │ Vector Store│  FAISS / Pinecone
            └─────────────┘
```


---

## 🛠️ Tech Stack

| Layer | Technology |
|---|---|
| Agent orchestration | LangChain, LangGraph |
| LLM | [OpenAI / Gemini / Groq / other] |
| Vector search | FAISS (local) / Pinecone (cloud) |
| Backend | FastAPI (Python) [+ Node.js if used] |
| Frontend | React, [Tailwind CSS] |
| Version control | Git, GitHub |

---

## 📁 Project Structure

```
ai-study-assistant/
├── backend/
│   ├── main.py              # FastAPI app and routes
│   ├── agents/              # Agent definitions
│   ├── graph.py             # LangGraph workflow
│   ├── vectorstore.py       # FAISS / Pinecone setup
│   └── requirements.txt
├── frontend/
│   └── src/                 # React app
├── .env.example
└── README.md
```

---

## 🚀 Getting Started

### Prerequisites
- Python 3.10+
- Node.js 18+
- An API key for [your LLM provider]
- (Optional) A Pinecone account and API key

### 1. Clone the repo
```bash
git clone https://github.com/Anjalipan37/ai-study-assistant.git
cd ai-study-assistant
```

### 2. Backend setup
```bash
cd backend
python -m venv venv
source venv/bin/activate        # Windows: venv\Scripts\activate
pip install -r requirements.txt
```

Create a `.env` file:
```env
LLM_API_KEY=your_key_here
PINECONE_API_KEY=your_key_here      # only if using Pinecone
PINECONE_INDEX=your_index_name
```

Run the server:
```bash
uvicorn main:app --reload
```
API docs are available at `http://localhost:8000/docs`.

### 3. Frontend setup
```bash
cd frontend
npm install
npm start
```
The app runs at `http://localhost:3000`.

---

## 📡 API Endpoints

| Method | Endpoint | Description |
|---|---|---|
| `POST` | `/upload` | [Upload and index study material] |
| `POST` | `/ask` | [Ask a question, get a grounded answer] |
| `GET` | `/health` | Health check |

**Example request**
```json
POST /ask
{
  "question": "Explain the difference between BFS and DFS"
}
```

**Example response**
```json
{
  "answer": "...",
  "sources": ["notes_ch3.pdf (p. 12)"],
  "agent_used": "[agent name]"
}
```

---

## 🔄 How It Works

1. **Ingest:** documents are split into chunks, embedded, and stored in the vector database.
2. **Route:** LangGraph receives the user's question and decides which agent should handle it.
3. **Retrieve:** the top-k most semantically similar chunks are pulled from FAISS/Pinecone.
4. **Generate:** the LLM answers using only the retrieved context.
5. **Respond:** the answer is returned to the UI through the FastAPI layer.

---

## 🗺️ Roadmap

- [ ] Deploy publicly (Render / Railway / Hugging Face Spaces)
- [ ] Add automated evaluation with GitHub Actions
- [ ] Add conversation memory across sessions
- [ ] Support more file formats

---

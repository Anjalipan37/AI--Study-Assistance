import json
import uuid
from pathlib import Path

import aiofiles
from fastapi import FastAPI, File, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse

from agents.study_graph import StudyGraph
from config import settings
from document_processor import DocumentProcessor
from models import (
    ChatRequest,
    ChatResponse,
    DeleteResponse,
    DocumentInfo,
    DocumentListResponse,
    HealthResponse,
    QuizContext,
    UploadResponse,
)
from vector_store.faiss_store import FAISSVectorStore

# ── App setup ─────────────────────────────────────────────────────────────────

app = FastAPI(title="AI Study Assistant API", version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# ── Services ──────────────────────────────────────────────────────────────────

vector_store = FAISSVectorStore()
doc_processor = DocumentProcessor(vector_store)
study_graph = StudyGraph(vector_store)

UPLOAD_DIR = Path(settings.upload_dir)
UPLOAD_DIR.mkdir(exist_ok=True)

ALLOWED_EXTENSIONS = {".pdf", ".txt", ".docx", ".md"}
MAX_SIZE_BYTES = settings.max_file_size_mb * 1024 * 1024

# In-memory stores (replace with Redis/DB for production)
documents_db: dict[str, DocumentInfo] = {}
sessions_db: dict[str, list] = {}

# ── Health ────────────────────────────────────────────────────────────────────


@app.get("/api/health", response_model=HealthResponse)
async def health():
    return HealthResponse(status="healthy", documents_count=len(documents_db))


# ── Documents ─────────────────────────────────────────────────────────────────


@app.post("/api/upload", response_model=UploadResponse)
async def upload_document(file: UploadFile = File(...)):
    ext = Path(file.filename).suffix.lower()
    if ext not in ALLOWED_EXTENSIONS:
        raise HTTPException(400, f"Unsupported file type '{ext}'. Allowed: {ALLOWED_EXTENSIONS}")

    content = await file.read()
    if len(content) > MAX_SIZE_BYTES:
        raise HTTPException(413, f"File exceeds {settings.max_file_size_mb} MB limit")

    doc_id = str(uuid.uuid4())
    file_path = UPLOAD_DIR / f"{doc_id}{ext}"

    async with aiofiles.open(file_path, "wb") as f:
        await f.write(content)

    try:
        num_chunks = await doc_processor.process(str(file_path), doc_id, file.filename)
    except Exception as exc:
        file_path.unlink(missing_ok=True)
        raise HTTPException(500, f"Failed to process document: {exc}") from exc

    doc_info = DocumentInfo(
        id=doc_id,
        filename=file.filename,
        size=len(content),
        num_chunks=num_chunks,
        file_path=str(file_path),
    )
    documents_db[doc_id] = doc_info
    return UploadResponse(success=True, document=doc_info)


@app.get("/api/documents", response_model=DocumentListResponse)
async def list_documents():
    return DocumentListResponse(documents=list(documents_db.values()))


@app.delete("/api/documents/{doc_id}", response_model=DeleteResponse)
async def delete_document(doc_id: str):
    if doc_id not in documents_db:
        raise HTTPException(404, "Document not found")

    doc = documents_db.pop(doc_id)
    vector_store.delete_by_doc_id(doc_id)
    Path(doc.file_path).unlink(missing_ok=True)
    return DeleteResponse(success=True)


# ── Chat (non-streaming) ──────────────────────────────────────────────────────


@app.post("/api/chat", response_model=ChatResponse)
async def chat(request: ChatRequest):
    if not documents_db:
        return ChatResponse(
            response="Please upload your study materials first before starting a session.",
            intent="general",
            sources=[],
        )

    _ensure_session(request.session_id)
    history = sessions_db[request.session_id]

    quiz_ctx = request.quiz_context.model_dump() if request.quiz_context else None

    result = await study_graph.run(
        session_id=request.session_id,
        user_message=request.message,
        conversation_history=history,
        quiz_context=quiz_ctx,
    )

    _update_history(request.session_id, request.message, result["response"])

    qc_out = QuizContext(**result["quiz_context"]) if result.get("quiz_context") else None

    return ChatResponse(
        response=result["response"],
        intent=result["intent"],
        sources=result.get("sources", []),
        quiz_context=qc_out,
    )


# ── Chat (streaming SSE) ──────────────────────────────────────────────────────


@app.post("/api/chat/stream")
async def chat_stream(request: ChatRequest):
    if not documents_db:
        async def no_docs():
            yield f"data: {json.dumps({'type': 'token', 'content': 'Please upload study materials first.'})}\n\n"
            yield "data: [DONE]\n\n"
        return StreamingResponse(no_docs(), media_type="text/event-stream")

    _ensure_session(request.session_id)
    history = list(sessions_db[request.session_id])
    quiz_ctx = request.quiz_context.model_dump() if request.quiz_context else None

    async def event_stream():
        accumulated = ""

        async for chunk in study_graph.stream(
            session_id=request.session_id,
            user_message=request.message,
            conversation_history=history,
            quiz_context=quiz_ctx,
        ):
            if chunk["type"] == "token":
                accumulated += chunk["content"]
            yield f"data: {json.dumps(chunk)}\n\n"

        _update_history(request.session_id, request.message, accumulated)
        yield "data: [DONE]\n\n"

    return StreamingResponse(
        event_stream(),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
    )


# ── Sessions ──────────────────────────────────────────────────────────────────


@app.delete("/api/sessions/{session_id}")
async def clear_session(session_id: str):
    sessions_db.pop(session_id, None)
    return {"success": True}


# ── Helpers ───────────────────────────────────────────────────────────────────


def _ensure_session(session_id: str):
    if session_id not in sessions_db:
        sessions_db[session_id] = []


def _update_history(session_id: str, user_msg: str, assistant_msg: str):
    sessions_db[session_id].extend([
        {"role": "user", "content": user_msg},
        {"role": "assistant", "content": assistant_msg},
    ])
    # Keep last 20 messages to avoid unbounded growth
    if len(sessions_db[session_id]) > 20:
        sessions_db[session_id] = sessions_db[session_id][-20:]


# ── Entry point ───────────────────────────────────────────────────────────────

if __name__ == "__main__":
    import uvicorn
    uvicorn.run("main:app", host="0.0.0.0", port=8000, reload=True)

from pydantic import BaseModel, Field
from typing import List, Optional, Dict, Any
from datetime import datetime


class DocumentInfo(BaseModel):
    id: str
    filename: str
    size: int
    num_chunks: int
    file_path: str
    uploaded_at: str = Field(default_factory=lambda: datetime.utcnow().isoformat())


class DocumentListResponse(BaseModel):
    documents: List[DocumentInfo]


class QuizContext(BaseModel):
    question: str
    topic: str
    source_chunks: List[str]


class ChatRequest(BaseModel):
    message: str
    session_id: str
    quiz_context: Optional[QuizContext] = None


class ChatResponse(BaseModel):
    response: str
    intent: str
    sources: List[str] = []
    quiz_context: Optional[QuizContext] = None


class UploadResponse(BaseModel):
    success: bool
    document: DocumentInfo


class DeleteResponse(BaseModel):
    success: bool


class HealthResponse(BaseModel):
    status: str
    documents_count: int
    version: str = "1.0.0"

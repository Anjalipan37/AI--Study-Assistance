import asyncio
from pathlib import Path
from typing import List

from langchain_text_splitters import RecursiveCharacterTextSplitter
from langchain_community.document_loaders import PyPDFLoader, TextLoader, Docx2txtLoader

from config import settings


class DocumentProcessor:
    def __init__(self, vector_store):
        self.vector_store = vector_store
        self.splitter = RecursiveCharacterTextSplitter(
            chunk_size=settings.chunk_size,
            chunk_overlap=settings.chunk_overlap,
            separators=["\n\n", "\n", ".", "!", "?", " ", ""],
        )

    async def process(self, file_path: str, doc_id: str, filename: str) -> int:
        ext = Path(file_path).suffix.lower()
        docs = await asyncio.to_thread(self._load_document, file_path, ext)

        chunks = self.splitter.split_documents(docs)

        texts = []
        metadatas = []
        for i, chunk in enumerate(chunks):
            texts.append(chunk.page_content)
            metadatas.append({
                "doc_id": doc_id,
                "filename": filename,
                "chunk_index": i,
                "total_chunks": len(chunks),
                "page": chunk.metadata.get("page", 0),
            })

        if texts:
            await asyncio.to_thread(self.vector_store.add_texts, texts, metadatas)

        return len(chunks)

    def _load_document(self, file_path: str, ext: str) -> List:
        if ext == ".pdf":
            loader = PyPDFLoader(file_path)
        elif ext in (".txt", ".md"):
            loader = TextLoader(file_path, encoding="utf-8")
        elif ext == ".docx":
            loader = Docx2txtLoader(file_path)
        else:
            raise ValueError(f"Unsupported file type: {ext}")

        return loader.load()

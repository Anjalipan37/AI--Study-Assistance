import os
import json
import pickle
from pathlib import Path
from typing import List, Dict, Any, Optional

import faiss
import numpy as np
from sentence_transformers import SentenceTransformer

from config import settings


class FAISSVectorStore:
    EMBEDDING_DIM = 384  # all-MiniLM-L6-v2 dimension

    def __init__(self):
        self.store_path = Path(settings.vector_store_path)
        self.store_path.mkdir(exist_ok=True)

        self.index_path = self.store_path / "faiss.index"
        self.meta_path = self.store_path / "metadata.pkl"

        self.encoder = SentenceTransformer("all-MiniLM-L6-v2")
        self.index = faiss.IndexFlatL2(self.EMBEDDING_DIM)
        self.metadata: List[Dict[str, Any]] = []
        self.texts: List[str] = []

        self._load()

    def _load(self):
        if self.index_path.exists() and self.meta_path.exists():
            self.index = faiss.read_index(str(self.index_path))
            with open(self.meta_path, "rb") as f:
                data = pickle.load(f)
                self.metadata = data.get("metadata", [])
                self.texts = data.get("texts", [])

    def _save(self):
        faiss.write_index(self.index, str(self.index_path))
        with open(self.meta_path, "wb") as f:
            pickle.dump({"metadata": self.metadata, "texts": self.texts}, f)

    def add_texts(self, texts: List[str], metadatas: List[Dict[str, Any]]):
        embeddings = self.encoder.encode(texts, show_progress_bar=False)
        embeddings = np.array(embeddings, dtype=np.float32)

        self.index.add(embeddings)
        self.texts.extend(texts)
        self.metadata.extend(metadatas)

        self._save()

    def similarity_search(self, query: str, k: int = 5) -> List[Dict[str, Any]]:
        if self.index.ntotal == 0:
            return []

        k = min(k, self.index.ntotal)
        query_embedding = self.encoder.encode([query], show_progress_bar=False)
        query_embedding = np.array(query_embedding, dtype=np.float32)

        distances, indices = self.index.search(query_embedding, k)

        results = []
        for dist, idx in zip(distances[0], indices[0]):
            if idx == -1:
                continue
            results.append({
                "content": self.texts[idx],
                "metadata": self.metadata[idx],
                "score": float(dist),
            })

        return results

    def delete_by_doc_id(self, doc_id: str):
        # FAISS flat index doesn't support deletion directly — rebuild without deleted doc
        keep_indices = [
            i for i, meta in enumerate(self.metadata)
            if meta.get("doc_id") != doc_id
        ]

        if len(keep_indices) == len(self.metadata):
            return  # nothing to delete

        kept_texts = [self.texts[i] for i in keep_indices]
        kept_meta = [self.metadata[i] for i in keep_indices]

        self.index = faiss.IndexFlatL2(self.EMBEDDING_DIM)
        self.texts = []
        self.metadata = []

        if kept_texts:
            embeddings = self.encoder.encode(kept_texts, show_progress_bar=False)
            embeddings = np.array(embeddings, dtype=np.float32)
            self.index.add(embeddings)
            self.texts = kept_texts
            self.metadata = kept_meta

        self._save()

    @property
    def total_chunks(self) -> int:
        return self.index.ntotal

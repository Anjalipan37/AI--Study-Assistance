import axios from "axios";

const BASE = "/api";

const http = axios.create({ baseURL: BASE });

export const api = {
  health: () => http.get("/health"),

  uploadDocument: (file, onProgress) => {
    const form = new FormData();
    form.append("file", file);
    return http.post("/upload", form, {
      headers: { "Content-Type": "multipart/form-data" },
      onUploadProgress: (e) => onProgress?.(Math.round((e.loaded * 100) / e.total)),
    });
  },

  listDocuments: () => http.get("/documents"),

  deleteDocument: (docId) => http.delete(`/documents/${docId}`),

  chat: (sessionId, message, quizContext = null) =>
    http.post("/chat", { session_id: sessionId, message, quiz_context: quizContext }),

  clearSession: (sessionId) => http.delete(`/sessions/${sessionId}`),
};

/**
 * Open a streaming chat connection (Server-Sent Events).
 * Returns a cleanup function to abort.
 */
export function streamChat(sessionId, message, quizContext, { onToken, onMeta, onQuizCtx, onDone, onError }) {
  const controller = new AbortController();

  fetch(`${BASE}/chat/stream`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ session_id: sessionId, message, quiz_context: quizContext }),
    signal: controller.signal,
  })
    .then(async (res) => {
      if (!res.ok) throw new Error(`HTTP ${res.status}`);

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop();

        for (const line of lines) {
          if (!line.startsWith("data: ")) continue;
          const payload = line.slice(6).trim();
          if (payload === "[DONE]") {
            onDone?.();
            return;
          }
          try {
            const chunk = JSON.parse(payload);
            if (chunk.type === "token") onToken?.(chunk.content);
            else if (chunk.type === "metadata") onMeta?.(chunk);
            else if (chunk.type === "quiz_context") onQuizCtx?.(chunk.data);
          } catch {
            // malformed chunk — skip
          }
        }
      }
      onDone?.();
    })
    .catch((err) => {
      if (err.name !== "AbortError") onError?.(err);
    });

  return () => controller.abort();
}

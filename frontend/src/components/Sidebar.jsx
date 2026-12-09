import { useState } from "react";
import DocumentUpload from "./DocumentUpload.jsx";
import { api } from "../api/client.js";

function formatBytes(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

const MODE_OPTS = [
  {
    id: "chat",
    icon: (
      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
          d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z" />
      </svg>
    ),
    label: "Chat & Learn",
    desc: "Ask questions, get explanations",
  },
  {
    id: "quiz",
    icon: (
      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
          d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4" />
      </svg>
    ),
    label: "Quiz Mode",
    desc: "Test your knowledge",
  },
];

export default function Sidebar({ documents, mode, onModeChange, onDocumentUploaded, onDocumentDeleted, onNewSession }) {
  const [deletingId, setDeletingId] = useState(null);

  const handleDelete = async (docId) => {
    setDeletingId(docId);
    try {
      await api.deleteDocument(docId);
      onDocumentDeleted(docId);
    } catch {
      // ignore
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <aside className="h-full flex flex-col bg-surface-800 border-r border-slate-700">
      {/* Logo */}
      <div className="px-4 py-4 border-b border-slate-700 flex-shrink-0">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-lg bg-primary-600 flex items-center justify-center text-white font-bold text-sm">
            AI
          </div>
          <div>
            <p className="text-sm font-semibold text-white leading-tight">Study Assistant</p>
            <p className="text-xs text-slate-500">Powered by Claude</p>
          </div>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto scrollbar-thin px-3 py-3 space-y-4">
        {/* Mode selector */}
        <section>
          <p className="text-xs font-medium text-slate-500 uppercase tracking-wider mb-2 px-1">Mode</p>
          <div className="space-y-1">
            {MODE_OPTS.map((opt) => (
              <button
                key={opt.id}
                onClick={() => onModeChange(opt.id)}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-left transition-colors ${
                  mode === opt.id
                    ? "bg-primary-600/20 text-primary-400 border border-primary-500/30"
                    : "text-slate-400 hover:bg-slate-700 hover:text-slate-200"
                }`}
              >
                <span className="flex-shrink-0">{opt.icon}</span>
                <div className="min-w-0">
                  <p className="text-sm font-medium leading-tight">{opt.label}</p>
                  <p className="text-xs opacity-70 truncate">{opt.desc}</p>
                </div>
              </button>
            ))}
          </div>
        </section>

        {/* Upload */}
        <section>
          <p className="text-xs font-medium text-slate-500 uppercase tracking-wider mb-2 px-1">Upload Materials</p>
          <DocumentUpload onUploaded={onDocumentUploaded} />
        </section>

        {/* Documents list */}
        {documents.length > 0 && (
          <section>
            <p className="text-xs font-medium text-slate-500 uppercase tracking-wider mb-2 px-1">
              Documents ({documents.length})
            </p>
            <div className="space-y-1">
              {documents.map((doc) => (
                <div
                  key={doc.id}
                  className="flex items-center gap-2 px-3 py-2 rounded-lg bg-slate-800/50 border border-slate-700 group"
                >
                  <FileIcon ext={doc.filename.split(".").pop()} />
                  <div className="flex-1 min-w-0">
                    <p className="text-xs font-medium text-slate-200 truncate">{doc.filename}</p>
                    <p className="text-xs text-slate-500">
                      {formatBytes(doc.size)} · {doc.num_chunks} chunks
                    </p>
                  </div>
                  <button
                    onClick={() => handleDelete(doc.id)}
                    disabled={deletingId === doc.id}
                    className="opacity-0 group-hover:opacity-100 p-1 rounded text-slate-500 hover:text-red-400 transition-all"
                    title="Remove document"
                  >
                    {deletingId === doc.id ? (
                      <div className="w-3 h-3 border border-current border-t-transparent rounded-full animate-spin" />
                    ) : (
                      <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                      </svg>
                    )}
                  </button>
                </div>
              ))}
            </div>
          </section>
        )}
      </div>

      {/* Footer actions */}
      <div className="px-3 py-3 border-t border-slate-700 flex-shrink-0">
        <button
          onClick={onNewSession}
          className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-xl text-slate-400 hover:text-white hover:bg-slate-700 transition-colors text-sm"
        >
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
              d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
          </svg>
          New Session
        </button>
      </div>
    </aside>
  );
}

function FileIcon({ ext }) {
  const colors = {
    pdf: "text-red-400",
    txt: "text-slate-400",
    md: "text-purple-400",
    docx: "text-blue-400",
  };
  return (
    <span className={`text-xs font-bold uppercase flex-shrink-0 w-8 text-center ${colors[ext] || "text-slate-400"}`}>
      {ext}
    </span>
  );
}

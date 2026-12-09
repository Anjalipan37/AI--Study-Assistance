import { useState, useEffect, useCallback } from "react";
import { v4 as uuidv4 } from "uuid";
import Sidebar from "./components/Sidebar.jsx";
import ChatInterface from "./components/ChatInterface.jsx";
import { api } from "./api/client.js";

const SESSION_KEY = "study_session_id";

function getOrCreateSession() {
  let id = sessionStorage.getItem(SESSION_KEY);
  if (!id) {
    id = uuidv4();
    sessionStorage.setItem(SESSION_KEY, id);
  }
  return id;
}

export default function App() {
  const [sessionId] = useState(getOrCreateSession);
  const [documents, setDocuments] = useState([]);
  const [quizContext, setQuizContext] = useState(null);
  const [mode, setMode] = useState("chat"); // "chat" | "quiz"
  const [sidebarOpen, setSidebarOpen] = useState(true);

  // Load documents on mount
  useEffect(() => {
    api.listDocuments()
      .then((res) => setDocuments(res.data.documents))
      .catch(() => {});
  }, []);

  const handleDocumentUploaded = useCallback((doc) => {
    setDocuments((prev) => [...prev, doc]);
  }, []);

  const handleDocumentDeleted = useCallback((docId) => {
    setDocuments((prev) => prev.filter((d) => d.id !== docId));
  }, []);

  const handleNewSession = useCallback(() => {
    api.clearSession(sessionId).catch(() => {});
    setQuizContext(null);
    // Reload page to get a fresh session ID
    sessionStorage.removeItem(SESSION_KEY);
    window.location.reload();
  }, [sessionId]);

  return (
    <div className="flex h-screen overflow-hidden bg-surface-900">
      {/* Sidebar */}
      <div
        className={`transition-all duration-300 flex-shrink-0 ${
          sidebarOpen ? "w-72" : "w-0 overflow-hidden"
        }`}
      >
        <Sidebar
          documents={documents}
          mode={mode}
          onModeChange={setMode}
          onDocumentUploaded={handleDocumentUploaded}
          onDocumentDeleted={handleDocumentDeleted}
          onNewSession={handleNewSession}
        />
      </div>

      {/* Main content */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top bar */}
        <header className="flex items-center gap-3 px-4 py-3 border-b border-slate-700 bg-surface-800 flex-shrink-0">
          <button
            onClick={() => setSidebarOpen((o) => !o)}
            className="p-2 rounded-lg hover:bg-slate-700 transition-colors text-slate-400 hover:text-white"
            aria-label="Toggle sidebar"
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
            </svg>
          </button>

          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-lg bg-primary-600 flex items-center justify-center text-white text-sm font-bold">
              A
            </div>
            <span className="font-semibold text-white">AI Study Assistant</span>
          </div>

          <div className="ml-auto flex items-center gap-2">
            <span className="text-xs text-slate-500">
              {documents.length} doc{documents.length !== 1 ? "s" : ""} loaded
            </span>
            {mode === "quiz" && quizContext && (
              <span className="px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-400 text-xs font-medium">
                Quiz active
              </span>
            )}
          </div>
        </header>

        {/* Chat / Quiz area */}
        <div className="flex-1 min-h-0">
          <ChatInterface
            sessionId={sessionId}
            mode={mode}
            quizContext={quizContext}
            onQuizContextChange={setQuizContext}
            hasDocuments={documents.length > 0}
          />
        </div>
      </div>
    </div>
  );
}

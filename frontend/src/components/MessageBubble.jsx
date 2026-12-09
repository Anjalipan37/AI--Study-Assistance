import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

const INTENT_LABELS = {
  teach: { label: "Teaching", color: "text-blue-400", bg: "bg-blue-500/10" },
  quiz_generate: { label: "Quiz", color: "text-amber-400", bg: "bg-amber-500/10" },
  quiz_evaluate: { label: "Evaluation", color: "text-green-400", bg: "bg-green-500/10" },
  search: { label: "Search", color: "text-purple-400", bg: "bg-purple-500/10" },
  general: { label: "General", color: "text-slate-400", bg: "bg-slate-500/10" },
};

export default function MessageBubble({ role, content, intent, sources, isStreaming }) {
  const isUser = role === "user";
  const badge = intent ? INTENT_LABELS[intent] : null;

  return (
    <div className={`flex gap-3 ${isUser ? "flex-row-reverse" : ""}`}>
      {/* Avatar */}
      <div
        className={`w-8 h-8 rounded-full flex-shrink-0 flex items-center justify-center text-xs font-bold ${
          isUser
            ? "bg-primary-600 text-white"
            : "bg-slate-700 text-slate-300"
        }`}
      >
        {isUser ? "You" : "AI"}
      </div>

      {/* Bubble */}
      <div className={`max-w-[78%] ${isUser ? "items-end" : "items-start"} flex flex-col gap-1`}>
        {/* Intent badge */}
        {!isUser && badge && (
          <span className={`text-xs font-medium px-2 py-0.5 rounded-full ${badge.bg} ${badge.color}`}>
            {badge.label}
          </span>
        )}

        <div
          className={`rounded-2xl px-4 py-3 text-sm leading-relaxed ${
            isUser
              ? "bg-primary-600 text-white rounded-tr-sm"
              : "bg-surface-800 text-slate-100 rounded-tl-sm border border-slate-700"
          }`}
        >
          {isUser ? (
            <p className="whitespace-pre-wrap break-words">{content}</p>
          ) : (
            <div className="prose prose-sm prose-dark max-w-none">
              <ReactMarkdown remarkPlugins={[remarkGfm]}>{content}</ReactMarkdown>
              {isStreaming && (
                <span className="inline-flex gap-1 ml-1 align-middle">
                  <span className="w-1.5 h-1.5 bg-slate-400 rounded-full typing-dot" />
                  <span className="w-1.5 h-1.5 bg-slate-400 rounded-full typing-dot" />
                  <span className="w-1.5 h-1.5 bg-slate-400 rounded-full typing-dot" />
                </span>
              )}
            </div>
          )}
        </div>

        {/* Sources */}
        {!isUser && sources?.length > 0 && (
          <div className="flex flex-wrap gap-1 mt-1">
            {sources.map((src, i) => (
              <span
                key={i}
                className="text-xs px-2 py-0.5 bg-slate-800 border border-slate-600 rounded-full text-slate-400"
              >
                {src}
              </span>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export function TypingIndicator() {
  return (
    <div className="flex gap-3">
      <div className="w-8 h-8 rounded-full flex-shrink-0 flex items-center justify-center text-xs font-bold bg-slate-700 text-slate-300">
        AI
      </div>
      <div className="bg-surface-800 border border-slate-700 rounded-2xl rounded-tl-sm px-4 py-3">
        <span className="inline-flex gap-1 align-middle">
          <span className="w-2 h-2 bg-slate-400 rounded-full typing-dot" />
          <span className="w-2 h-2 bg-slate-400 rounded-full typing-dot" />
          <span className="w-2 h-2 bg-slate-400 rounded-full typing-dot" />
        </span>
      </div>
    </div>
  );
}

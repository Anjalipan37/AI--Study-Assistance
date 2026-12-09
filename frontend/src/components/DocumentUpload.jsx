import { useState, useCallback } from "react";
import { useDropzone } from "react-dropzone";
import { api } from "../api/client.js";

const ALLOWED = { "application/pdf": [".pdf"], "text/plain": [".txt"], "text/markdown": [".md"],
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": [".docx"] };

export default function DocumentUpload({ onUploaded }) {
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState(null);

  const onDrop = useCallback(
    async (accepted) => {
      if (!accepted.length) return;
      const file = accepted[0];
      setUploading(true);
      setError(null);
      setProgress(0);

      try {
        const res = await api.uploadDocument(file, setProgress);
        onUploaded(res.data.document);
      } catch (err) {
        const msg = err.response?.data?.detail || "Upload failed. Please try again.";
        setError(msg);
      } finally {
        setUploading(false);
        setProgress(0);
      }
    },
    [onUploaded]
  );

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    accept: ALLOWED,
    maxFiles: 1,
    disabled: uploading,
  });

  return (
    <div>
      <div
        {...getRootProps()}
        className={`border-2 border-dashed rounded-xl p-4 text-center cursor-pointer transition-all ${
          isDragActive
            ? "border-primary-500 bg-primary-500/10"
            : uploading
            ? "border-slate-600 opacity-60 cursor-not-allowed"
            : "border-slate-600 hover:border-slate-500 hover:bg-slate-800/50"
        }`}
      >
        <input {...getInputProps()} />

        {uploading ? (
          <div className="space-y-2">
            <div className="w-6 h-6 border-2 border-primary-500 border-t-transparent rounded-full animate-spin mx-auto" />
            <p className="text-xs text-slate-400">Uploading… {progress}%</p>
            <div className="w-full bg-slate-700 rounded-full h-1.5">
              <div
                className="bg-primary-500 h-1.5 rounded-full transition-all duration-300"
                style={{ width: `${progress}%` }}
              />
            </div>
          </div>
        ) : (
          <div className="space-y-1">
            <svg className="w-6 h-6 mx-auto text-slate-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5}
                d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12" />
            </svg>
            <p className="text-xs text-slate-400">
              {isDragActive ? "Drop to upload" : "Drop or click to upload"}
            </p>
            <p className="text-xs text-slate-600">PDF, TXT, MD, DOCX · max 50 MB</p>
          </div>
        )}
      </div>

      {error && (
        <p className="mt-2 text-xs text-red-400 bg-red-500/10 rounded-lg px-3 py-2">{error}</p>
      )}
    </div>
  );
}

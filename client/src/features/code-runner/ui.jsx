import Editor from "@monaco-editor/react";
import "./monaco.js";
import { EDITOR_LANGUAGE } from "./templates.js";
import "./code-runner.css";

export const VERDICTS = {
  accepted: { label: "Accepted", test: "Passed", tone: "good" },
  wrong_answer: { label: "Wrong Answer", test: "Wrong Answer", tone: "bad" },
  time_limit_exceeded: { label: "Time Limit Exceeded", test: "Time Limit Exceeded", tone: "warn" },
  memory_limit_exceeded: { label: "Memory Limit Exceeded", test: "Memory Limit Exceeded", tone: "warn" },
  runtime_error: { label: "Runtime Error", test: "Runtime Error", tone: "bad" },
  compilation_error: { label: "Compilation Error", test: "Compilation Error", tone: "bad" },
  not_run: { label: "Not run", test: "Not run", tone: "muted" },
};

export const LANGUAGE_LABEL = { cpp: "C++", java: "Java", python: "Python", javascript: "JavaScript" };

// `forTest`: a single test says "Passed" instead of "Accepted".
export function VerdictBadge({ verdict, forTest = false, large = false }) {
  const info = VERDICTS[verdict] || VERDICTS.not_run;
  return (
    <span className={`cr-verdict cr-verdict--${info.tone}${large ? " cr-verdict--large" : ""}`}>
      {forTest ? info.test : info.label}
    </span>
  );
}

export function formatMs(ms) {
  if (ms === null || ms === undefined) return "–";
  return ms >= 1000 ? `${(ms / 1000).toFixed(2)} s` : `${ms} ms`;
}

export function formatKb(kb) {
  if (kb === null || kb === undefined) return "–";
  return kb >= 1024 ? `${(kb / 1024).toFixed(1)} MB` : `${kb} KB`;
}

export function formatWhen(value) {
  const date = new Date(value);
  const minutes = Math.round((Date.now() - date.getTime()) / 60000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes} min ago`;
  if (minutes < 60 * 24) return `${Math.round(minutes / 60)} h ago`;
  return date.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

// The code editor (Monaco). `onMount` receives the editor, e.g. to add keyboard shortcuts.
export function CodeEditor({ language, value, onChange, readOnly = false, height = "100%", onMount }) {
  return (
    <Editor
      height={height}
      language={EDITOR_LANGUAGE[language]}
      value={value}
      onChange={(next) => onChange?.(next ?? "")}
      onMount={onMount}
      theme="vs"
      loading={<div className="cr-editor-loading">Loading the editor…</div>}
      options={{
        readOnly,
        fontSize: 14,
        fontFamily: 'ui-monospace, "JetBrains Mono", "Cascadia Code", Menlo, Consolas, monospace',
        minimap: { enabled: false },
        scrollBeyondLastLine: false,
        tabSize: 4,
        automaticLayout: true,
        renderLineHighlight: readOnly ? "none" : "line",
        padding: { top: 12, bottom: 12 },
        wordWrap: "off",
        lineNumbersMinChars: 3,
        fixedOverflowWidgets: true,
      }}
    />
  );
}

// Text from a program (or a test) in a scrollable box. Shows trailing spaces as they are.
export function OutputBox({ label, text, tone, empty = "(empty)" }) {
  return (
    <div className={`cr-out${tone ? ` cr-out--${tone}` : ""}`}>
      <span className="cr-out-label">{label}</span>
      <pre>{text === "" || text === undefined || text === null ? <span className="cr-faint">{empty}</span> : text}</pre>
    </div>
  );
}

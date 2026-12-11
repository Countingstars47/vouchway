// Finds the line (and column, when the message has one) that a compiler or interpreter error
// points to, so the editor can underline it. Works on the messages of g++ (C++), javac (Java),
// CPython and Node.js. Returns [{ line, column, endColumn, message, severity }], at most 20.
// `code` is the code that ran: line numbers outside it are ignored.

const MAX_MARKERS = 20;
const caretSpan = (caretLine) => {
  const match = /[\^~]+/.exec(caretLine || "");
  return match ? { start: match.index, length: match[0].length } : null;
};

function cppErrors(text) {
  const found = [];
  const pattern = /^[^\n:]+:(\d+):(\d+):\s*(fatal error|error|warning):\s*(.+)$/gm;
  for (const match of text.matchAll(pattern)) {
    found.push({
      line: Number(match[1]),
      column: Number(match[2]),
      message: match[4].trim(),
      severity: match[3] === "warning" ? "warning" : "error",
    });
  }
  return found;
}

function javaErrors(text) {
  const found = [];
  const lines = text.split("\n");
  lines.forEach((row, index) => {
    const match = /^[^\n:]*\.java:(\d+):\s*(error|warning):\s*(.+)$/.exec(row);
    if (!match) return;
    // javac prints the source line, then a caret under the column.
    const caret = /^\s*\^\s*$/.test(lines[index + 2] || "") ? caretSpan(lines[index + 2]) : null;
    found.push({
      line: Number(match[1]),
      column: caret ? caret.start + 1 : null,
      message: match[3].trim(),
      severity: match[2] === "warning" ? "warning" : "error",
    });
  });
  return found;
}

function pythonErrors(text, codeLines) {
  const lines = text.split("\n");
  // The last frame in the user's own file (not inside Python's libraries).
  let frame = -1;
  lines.forEach((row, index) => {
    const match = /^\s*File "([^"]+)", line (\d+)/.exec(row);
    if (match && !match[1].startsWith("<") && !/[\\/]lib[\\/]python/i.test(match[1])) frame = index;
  });
  if (frame === -1) return [];
  const line = Number(/line (\d+)/.exec(lines[frame])[1]);
  const message = [...lines].reverse().find((row) => /^\w+(Error|Exception|Warning|Interrupt|Exit)\b/.test(row.trim()))?.trim()
    || lines.filter((row) => row.trim()).at(-1).trim();
  // Python prints the source line without its indentation (after 4 spaces), then a caret line.
  let column = null;
  let endColumn = null;
  const shown = lines[frame + 1];
  const caret = /^\s*[\^~]+\s*$/.test(lines[frame + 2] || "") ? caretSpan(lines[frame + 2]) : null;
  if (shown !== undefined && caret) {
    const printedIndent = shown.length - shown.trimStart().length;
    const source = codeLines[line - 1] || "";
    const sourceIndent = source.length - source.trimStart().length;
    column = caret.start - printedIndent + sourceIndent + 1;
    endColumn = column + caret.length;
  }
  return [{ line, column, endColumn, message, severity: "error" }];
}

function javascriptErrors(text) {
  const lines = text.split("\n");
  const message = lines.find((row) => /^\w*(Error|Exception)\b.*/.test(row.trim()))?.trim() || lines.find((row) => row.trim())?.trim() || "";
  // Node prints "file.js:LINE", the source line, then a caret under the column.
  const head = lines.findIndex((row) => /\.(?:c|m)?js:(\d+)\s*$/.test(row));
  if (head !== -1) {
    const line = Number(/:(\d+)\s*$/.exec(lines[head])[1]);
    const caret = /^\s*\^+\s*$/.test(lines[head + 2] || "") ? caretSpan(lines[head + 2]) : null;
    return [{ line, column: caret ? caret.start + 1 : null, endColumn: caret ? caret.start + 1 + caret.length : null, message, severity: "error" }];
  }
  // Otherwise the first stack frame in the user's file: "(…/main.js:LINE:COL)".
  const frame = lines.find((row) => /\.(?:c|m)?js:\d+:\d+\)?\s*$/.test(row) && !row.includes("node:internal"));
  if (!frame) return [];
  const match = /:(\d+):(\d+)\)?\s*$/.exec(frame);
  return [{ line: Number(match[1]), column: Number(match[2]), message, severity: "error" }];
}

const PARSERS = { cpp: cppErrors, java: javaErrors, python: pythonErrors, javascript: javascriptErrors };

export function parseErrors(language, text, code = "") {
  if (!text || !PARSERS[language]) return [];
  const codeLines = code.split("\n");
  const seen = new Set();
  return PARSERS[language](text.replace(/\r\n?/g, "\n"), codeLines)
    .filter((item) => Number.isInteger(item.line) && item.line >= 1 && item.line <= codeLines.length)
    .filter((item) => {
      const key = `${item.line}:${item.column}:${item.message}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .slice(0, MAX_MARKERS);
}

// Turns parsed errors into Monaco markers: a squiggle under the word at the column,
// or under the whole line when there's no column.
export function toMonacoMarkers(monaco, model, errors) {
  return errors.map((item) => {
    const lineEnd = model.getLineMaxColumn(item.line);
    const firstChar = model.getLineFirstNonWhitespaceColumn(item.line) || 1;
    let startColumn = item.column ? Math.min(item.column, lineEnd) : firstChar;
    let endColumn = item.endColumn ? Math.min(item.endColumn, lineEnd) : lineEnd;
    if (item.column && !item.endColumn) {
      const word = model.getWordAtPosition({ lineNumber: item.line, column: startColumn });
      endColumn = word ? word.endColumn : startColumn + 1;
    }
    if (startColumn >= lineEnd) startColumn = Math.max(1, lineEnd - 1); // e.g. "expected ';'" after the last character
    if (endColumn <= startColumn) endColumn = Math.min(lineEnd, startColumn + 1);
    return {
      startLineNumber: item.line,
      endLineNumber: item.line,
      startColumn,
      endColumn: Math.max(endColumn, startColumn + 1),
      message: item.message,
      severity: item.severity === "warning" ? monaco.MarkerSeverity.Warning : monaco.MarkerSeverity.Error,
      source: "Run",
    };
  });
}

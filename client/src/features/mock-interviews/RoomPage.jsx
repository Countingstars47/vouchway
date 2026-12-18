import { useEffect, useRef, useState } from "react";
import PageShell from "../../common/PageShell.jsx";
import ProblemView from "../coding/ProblemView.jsx";
import { CUSTOM_STATUS, ExampleResults, TestFacts } from "../code-runner/SolvePage.jsx";
import { TEMPLATES } from "../code-runner/templates.js";
import { CodeEditor, LANGUAGE_LABEL, OutputBox } from "../code-runner/ui.jsx";
import { DifficultyBadge, Notice } from "./ui.jsx";
import useRoom from "./useRoom.js";

const isStarter = (code) => !code.trim() || Object.values(TEMPLATES).includes(code);

function Timer({ endsAt, serverNow }) {
  const [, setTick] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => setTick((tick) => tick + 1), 1000);
    return () => clearInterval(timer);
  }, []);
  const left = Math.max(0, new Date(endsAt).getTime() - serverNow());
  const minutes = Math.floor(left / 60000);
  const seconds = Math.floor((left % 60000) / 1000);
  const tone = left <= 60000 ? "bad" : left <= 5 * 60000 ? "warn" : "ok";
  return (
    <span className={`mi-timer mi-timer--${tone}`} role="timer" aria-label={`${minutes} minutes ${seconds} seconds left`}>
      {String(minutes).padStart(2, "0")}:{String(seconds).padStart(2, "0")}
      <small>left</small>
    </span>
  );
}

function Presence({ names, presence, role }) {
  return (
    <span className="mi-presence">
      {["referrer", "seeker"].map((side) => (
        <span key={side} className={`mi-presence-person ${presence[side] ? "is-on" : ""}`} title={presence[side] ? "In the room" : "Not in the room"}>
          <span className="mi-presence-dot" aria-hidden="true" />
          {side === role ? "You" : names[side]?.split(" ")[0]}
          <span className="pb-sr-only">{presence[side] ? " (in the room)" : " (not in the room)"}</span>
        </span>
      ))}
    </span>
  );
}

function Chat({ chat, role, names, onSend }) {
  const [text, setText] = useState("");
  const [error, setError] = useState("");
  const list = useRef(null);
  useEffect(() => {
    if (list.current) list.current.scrollTop = list.current.scrollHeight;
  }, [chat.length]);

  const send = async (event) => {
    event.preventDefault();
    if (!text.trim()) return;
    const reply = await onSend(text);
    if (reply?.error) setError(reply.error);
    else {
      setText("");
      setError("");
    }
  };

  return (
    <section className="pb-panel mi-chat" aria-label="Chat">
      <header className="mi-chat-head">Chat</header>
      <ol className="mi-chat-list" ref={list}>
        {chat.length === 0 && <li className="mi-faint mi-chat-empty">Messages stay with the interview, so both of you can read them later.</li>}
        {chat.map((message, index) => (
          <li key={index} className={`mi-bubble ${message.from === role ? "is-mine" : ""}`}>
            <span className="mi-bubble-who">
              {message.from === role ? "You" : names[message.from]?.split(" ")[0]} ·{" "}
              {new Date(message.at).toLocaleTimeString("en-GB", { hour: "numeric", minute: "2-digit", hour12: true })}
            </span>
            <p>{message.text}</p>
          </li>
        ))}
      </ol>
      <form className="mi-chat-form" onSubmit={send}>
        <label className="pb-sr-only" htmlFor="mi-chat-input">
          Message
        </label>
        <input id="mi-chat-input" className="mi-input" value={text} maxLength={500} placeholder="Type a message…" autoComplete="off" onChange={(event) => setText(event.target.value)} />
        <button type="submit" className="pb-btn pb-btn--primary" disabled={!text.trim()}>
          Send
        </button>
      </form>
      {error && <p className="mi-chat-error">{error}</p>}
    </section>
  );
}

function CustomResult({ result }) {
  if (!result) return null;
  return (
    <div className="cr-custom-result">
      <header className="cr-case-head">
        <span className={`cr-status cr-status--${result.status === "finished" ? "good" : "bad"}`}>
          {CUSTOM_STATUS[result.status] || `Exited with code ${result.exitCode}`}
        </span>
        <TestFacts timeMs={result.timeMs} memoryKb={result.memoryKb} />
      </header>
      <OutputBox label="Input" text={result.input} />
      <OutputBox label="Output" text={result.output} />
      {result.error && <OutputBox label="Error output (stderr)" text={result.error} tone="bad" />}
    </div>
  );
}

// /mock-interviews/:id/room
export default function RoomPage({ user, id }) {
  const room = useRoom(id);
  const { state, run } = room;
  const [tab, setTab] = useState("examples"); // console: examples | custom
  const [mobileTab, setMobileTab] = useState("code"); // phone: problem | code | chat
  const [customInput, setCustomInput] = useState("");
  const [notice, setNotice] = useState("");
  const [confirmEnd, setConfirmEnd] = useState(false);
  const started = useRef(false);

  const role = state?.role;
  const typing = state && state.controller === role;

  // The first person to type gets the starter code for the language.
  useEffect(() => {
    if (!state || started.current) return;
    started.current = true;
    if (typing && !state.code.trim()) room.changeLanguage(state.language, TEMPLATES[state.language]);
  }, [state, typing, room]);

  // A run started by the other person: show it on the right tab.
  useEffect(() => {
    if (run.mode) setTab(run.mode === "custom" ? "custom" : "examples");
  }, [run.mode, run.running]);

  const doRun = async () => {
    setNotice("");
    const reply = await room.runCode(tab === "custom" ? customInput : undefined);
    if (reply?.error) setNotice(reply.error);
  };

  const onEditorMount = (editor, monaco) => {
    editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.Enter, () => document.getElementById("mi-run")?.click());
  };

  if (room.connection === "closed" && room.ended) {
    return (
      <PageShell user={user}>
        <div className="pb-page mi-page mi-page--narrow">
          <section className="mi-callout mi-callout--go mi-ended">
            <div>
              <strong>The interview has ended{room.ended.early ? " (ended by the interviewer)" : ""}.</strong>
              <p>
                {role === "referrer"
                  ? "Your code and the chat are saved. Fill in the scorecard while it's fresh: it's due within 7 days."
                  : "Your code and the chat are saved. You'll get the scorecard on the interview page and by email."}
              </p>
            </div>
            <a className="pb-btn pb-btn--primary pb-btn--large" href={`/mock-interviews/${id}${role === "referrer" ? "#scorecard" : ""}`}>
              {role === "referrer" ? "Fill in the scorecard" : "Back to the interview"}
            </a>
          </section>
        </div>
      </PageShell>
    );
  }

  if (room.connection === "closed" || !state) {
    return (
      <PageShell user={user}>
        <div className="pb-page mi-page mi-page--narrow">
          <a className="mi-back" href={`/mock-interviews/${id}`}>
            ← Back to the interview
          </a>
          {room.closedInfo ? (
            <section className="mi-callout mi-callout--muted">
              <div>
                <strong>{room.closedInfo.message}</strong>
                {room.closedInfo.opensAt && (
                  <p>
                    It opens at{" "}
                    {new Date(room.closedInfo.opensAt).toLocaleTimeString("en-GB", { hour: "numeric", minute: "2-digit", hour12: true })}.
                  </p>
                )}
              </div>
            </section>
          ) : (
            <p className="cr-running">Joining the room…</p>
          )}
        </div>
      </PageShell>
    );
  }

  const other = role === "referrer" ? "seeker" : "referrer";
  const problem = state.problem && { ...state.problem, topics: state.problem.topics || [] };

  return (
    <PageShell user={user}>
      <div className="pb-page cr-page mi-room" data-mobile-tab={mobileTab}>
        <header className="mi-room-bar">
          <div className="mi-room-title">
            <a className="mi-back" href={`/mock-interviews/${id}`}>
              ← Interview
            </a>
            <strong>{problem?.title}</strong>
            {problem && <DifficultyBadge value={problem.difficulty} />}
          </div>
          <div className="mi-room-tools">
            {room.connection === "reconnecting" && <span className="mi-chip mi-chip--wait">Reconnecting…</span>}
            <Presence names={state.names} presence={state.presence} role={role} />
            <Timer endsAt={state.endsAt} serverNow={room.serverNow} />
            {state.callLink && (
              <a className="pb-btn" href={state.callLink} target="_blank" rel="noreferrer">
                Join the call ↗
              </a>
            )}
            {role === "referrer" &&
              (confirmEnd ? (
                <span className="mi-confirm">
                  End for both of you?
                  <button type="button" className="pb-btn pb-btn--danger" onClick={() => room.endInterview()}>
                    End now
                  </button>
                  <button type="button" className="pb-btn" onClick={() => setConfirmEnd(false)}>
                    Keep going
                  </button>
                </span>
              ) : (
                <button type="button" className="pb-btn" onClick={() => setConfirmEnd(true)}>
                  End interview
                </button>
              ))}
          </div>
        </header>

        <nav className="mi-room-tabs" aria-label="Room sections">
          {[
            ["problem", "Problem"],
            ["code", "Code"],
            ["chat", `Chat${state.chat.length ? ` (${state.chat.length})` : ""}`],
          ].map(([key, label]) => (
            <button key={key} type="button" className={`cr-tab ${mobileTab === key ? "cr-tab--on" : ""}`} aria-pressed={mobileTab === key} onClick={() => setMobileTab(key)}>
              {label}
            </button>
          ))}
        </nav>

        <div className="mi-room-grid">
          <section className="pb-panel mi-room-problem" aria-label="Problem">
            {problem ? <ProblemView problem={problem} /> : <p className="mi-empty">This problem was removed from the Problem Bank.</p>}
          </section>

          <div className="mi-room-code">
            <section className="pb-panel cr-editor-panel">
              <div className="cr-toolbar">
                <label className="cr-language">
                  <span className="pb-sr-only">Language</span>
                  <select
                    value={state.language}
                    disabled={!typing}
                    onChange={(event) => {
                      const language = event.target.value;
                      room.changeLanguage(language, isStarter(state.code) ? TEMPLATES[language] : state.code);
                    }}
                  >
                    {Object.entries(LANGUAGE_LABEL).map(([key, label]) => (
                      <option key={key} value={key}>
                        {label}
                      </option>
                    ))}
                  </select>
                </label>
                <span className={`mi-typing ${typing ? "is-me" : ""}`}>
                  {typing ? "You're typing" : `${state.names[other]?.split(" ")[0]} is typing`}
                </span>
                {!typing && (
                  <button type="button" className="pb-btn" onClick={room.takeControl}>
                    Take over typing
                  </button>
                )}
                <span className="cr-toolbar-note">
                  Runs: {state.runs.used} / {state.runs.max} for this interview
                </span>
              </div>
              <div className="cr-editor mi-editor">
                <CodeEditor
                  language={state.language}
                  value={state.code}
                  readOnly={!typing}
                  onChange={(code) => typing && room.edit(state.language, code)}
                  onMount={onEditorMount}
                />
              </div>
            </section>

            <section className="pb-panel cr-console">
              <div className="cr-tabs" role="tablist" aria-label="Run on">
                <button type="button" role="tab" aria-selected={tab === "examples"} className={`cr-tab ${tab === "examples" ? "cr-tab--on" : ""}`} onClick={() => setTab("examples")}>
                  Examples
                </button>
                <button type="button" role="tab" aria-selected={tab === "custom"} className={`cr-tab ${tab === "custom" ? "cr-tab--on" : ""}`} onClick={() => setTab("custom")}>
                  Your input
                </button>
              </div>
              <div className="cr-console-body">
                <Notice onClose={() => setNotice("")}>{notice || run.error}</Notice>
                {run.running && (
                  <p className="cr-running">
                    {run.by === role ? "Running your code…" : `${state.names[run.by]?.split(" ")[0]} is running the code…`}
                  </p>
                )}
                {!run.running && run.result && run.by && (
                  <p className="mi-faint">Run by {run.by === role ? "you" : state.names[run.by]?.split(" ")[0]}. Both of you see this.</p>
                )}
                {tab === "examples" && !run.running && (
                  <>
                    <ExampleResults result={run.result?.mode === "samples" ? run.result : null} />
                  </>
                )}
                {tab === "custom" && (
                  <div className="cr-custom">
                    <label className="cr-custom-input">
                      <span>Your input</span>
                      <textarea value={customInput} spellCheck={false} placeholder="e.g. an empty list, or a very large number" onChange={(event) => setCustomInput(event.target.value)} />
                    </label>
                    {!run.running && run.result?.mode === "custom" && <CustomResult result={run.result} />}
                  </div>
                )}
              </div>
              <div className="cr-actions">
                <span className="cr-faint">Either of you can run the code. Results show for both.</span>
                <button id="mi-run" type="button" className="pb-btn pb-btn--primary" disabled={run.running || room.connection !== "live"} onClick={doRun}>
                  {run.running ? "Running…" : tab === "custom" ? "Run on your input" : "Run"}
                </button>
              </div>
            </section>
          </div>

          <Chat chat={state.chat} role={role} names={state.names} onSend={room.sendChat} />
        </div>
      </div>
    </PageShell>
  );
}

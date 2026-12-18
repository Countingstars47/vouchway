import { useCallback, useEffect, useRef, useState } from "react";
import { io } from "socket.io-client";
import { API_BASE_URL } from "../../api.js";
import { getToken } from "../../common/session.js";

// The live connection to one mock interview room (Socket.io, namespace /mock-interviews).
// The API may live on another site (VITE_API_BASE_URL); the live connection goes to the same place.
function serverOrigin() {
  return /^https?:\/\//.test(API_BASE_URL) ? new URL(API_BASE_URL).origin : window.location.origin;
}

const SEND_AFTER_MS = 120; // send the code this long after the last key press

export default function useRoom(interviewId) {
  const [connection, setConnection] = useState("connecting"); // connecting | live | reconnecting | closed
  const [closedInfo, setClosedInfo] = useState(null); // { message, opensAt? } when the room can't be joined
  const [state, setState] = useState(null); // everything from the server's snapshot, kept up to date
  const [ended, setEnded] = useState(null); // { status, early } once the room closes
  const [run, setRun] = useState({ running: false, by: null, mode: null, result: null, error: "" });
  const socketRef = useRef(null);
  const offset = useRef(0); // server clock minus this computer's clock
  const pending = useRef(null);
  const latest = useRef(null);
  useEffect(() => {
    latest.current = state;
  }, [state]);

  useEffect(() => {
    const socket = io(`${serverOrigin()}/mock-interviews`, {
      auth: { token: getToken() },
      reconnectionDelay: 800,
      reconnectionDelayMax: 4000,
    });
    socketRef.current = socket;

    // Join on every (re)connect: after a dropped connection we get the latest code back.
    socket.on("connect", () => {
      socket.emit("join", { interviewId }, (reply) => {
        if (!reply?.ok) {
          setClosedInfo({ message: reply?.error || "Couldn't join the room.", opensAt: reply?.opensAt || null });
          setConnection("closed");
          socket.disconnect();
          return;
        }
        offset.current = new Date(reply.state.now).getTime() - Date.now();
        setState(reply.state);
        setRun((current) => ({ ...current, running: reply.state.running }));
        setConnection("live");
      });
    });
    socket.on("connect_error", (error) => {
      if (error?.message === "Please log in again.") {
        setClosedInfo({ message: "Your session ended. Please log in again." });
        setConnection("closed");
        socket.disconnect();
      } else {
        setConnection("reconnecting");
      }
    });
    socket.on("disconnect", (reason) => {
      if (reason !== "io client disconnect") setConnection((current) => (current === "closed" ? current : "reconnecting"));
    });

    socket.on("edit", ({ language, code }) => setState((current) => current && { ...current, language, code }));
    socket.on("control", ({ controller }) => setState((current) => current && { ...current, controller }));
    socket.on("presence", (presence) => setState((current) => current && { ...current, presence }));
    socket.on("chat", (message) => setState((current) => current && { ...current, chat: [...current.chat, message] }));
    socket.on("run-start", ({ by, mode, runs }) => {
      setRun({ running: true, by, mode, result: null, error: "" });
      setState((current) => current && { ...current, runs });
    });
    socket.on("run-result", ({ by, result, runs }) => {
      setRun({ running: false, by, mode: result.mode, result, error: "" });
      setState((current) => current && { ...current, runs });
    });
    socket.on("run-error", ({ message, runs }) => {
      setRun((current) => ({ ...current, running: false, error: message }));
      setState((current) => current && { ...current, runs });
    });
    socket.on("ended", (info) => {
      setEnded(info);
      setConnection("closed");
    });

    return () => {
      clearTimeout(pending.current);
      socket.disconnect();
    };
  }, [interviewId]);

  // The person typing: update the screen now, send to the other person a moment later.
  const edit = useCallback((language, code) => {
    setState((current) => current && { ...current, language, code });
    clearTimeout(pending.current);
    pending.current = setTimeout(() => {
      pending.current = null;
      socketRef.current?.emit("edit", { language, code });
    }, SEND_AFTER_MS);
  }, []);

  // Language changes go out at once (with the new starter code).
  const changeLanguage = useCallback((language, code) => {
    clearTimeout(pending.current);
    setState((current) => current && { ...current, language, code });
    socketRef.current?.emit("edit", { language, code });
  }, []);

  const call = (event, payload) =>
    new Promise((resolve) => {
      const socket = socketRef.current;
      if (!socket?.connected) {
        resolve({ error: "You're offline. Reconnecting…" });
        return;
      }
      socket.timeout(15000).emit(event, payload, (error, reply) => resolve(error ? { error: "No answer from the server. Try again." } : reply));
    });

  const takeControl = useCallback(() => socketRef.current?.emit("take-control"), []);
  const sendChat = useCallback((text) => call("chat", { text }), []);
  const runCode = useCallback((customInput) => {
    // Send any code still waiting first, so the run uses what is on the screen.
    if (pending.current) {
      clearTimeout(pending.current);
      pending.current = null;
      const current = latest.current;
      if (current) socketRef.current?.emit("edit", { language: current.language, code: current.code });
    }
    return call("run", customInput === undefined ? {} : { customInput });
  }, []);
  const endInterview = useCallback(() => call("end", {}), []);
  const serverNow = useCallback(() => Date.now() + offset.current, []);

  return { connection, closedInfo, state, ended, run, edit, changeLanguage, takeControl, sendChat, runCode, endInterview, serverNow };
}

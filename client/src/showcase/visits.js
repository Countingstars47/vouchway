import { getToken, showcaseApi } from "./api";

const VISITOR_KEY = "vouchway_visitor_id";
const OWN_KEY = "vouchway_my_showcase";
const LOGIN_CHANNEL = "vouchway_visit_login";
const ASK_TIMEOUT_MS = 500;

// The login token lives in one tab only, and links to a showcase usually open a new
// one. Logged-in tabs answer here so the new tab's visit is still counted as theirs.
export function answerLoginRequests() {
  if (!window.BroadcastChannel) return undefined;
  const channel = new BroadcastChannel(LOGIN_CHANNEL);
  channel.onmessage = ({ data }) => {
    const token = getToken();
    if (data?.type === "ask" && token) channel.postMessage({ type: "answer", token });
  };
  return channel;
}

// This tab's token, or else one borrowed from another open tab. It is only used to
// record the visit and is never saved in this tab.
function visitorToken() {
  const own = getToken();
  if (own || !window.BroadcastChannel) return Promise.resolve(own);

  return new Promise((resolve) => {
    const channel = new BroadcastChannel(LOGIN_CHANNEL);
    const finish = (token) => {
      clearTimeout(timer);
      channel.close();
      resolve(token);
    };
    const timer = setTimeout(() => finish(null), ASK_TIMEOUT_MS);
    channel.onmessage = ({ data }) => {
      if (data?.type === "answer") finish(data.token);
    };
    channel.postMessage({ type: "ask" });
  });
}

// A random id for this browser, so visitors who are not logged in are not counted twice.
function visitorId() {
  let id = window.localStorage.getItem(VISITOR_KEY);
  if (!id) {
    id = Array.from(window.crypto.getRandomValues(new Uint8Array(16)), (byte) =>
      byte.toString(16).padStart(2, "0"),
    ).join("");
    window.localStorage.setItem(VISITOR_KEY, id);
  }
  return id;
}

// A tab may have no login token, so also remember whose showcase this browser manages.
export const rememberOwnShowcase = (username) => window.localStorage.setItem(OWN_KEY, username);

export async function recordShowcaseVisit(username) {
  const name = username.toLowerCase();
  // Counting a visit must never break the public page.
  try {
    const token = await visitorToken();
    if (!token && window.localStorage.getItem(OWN_KEY) === name) return;
    await showcaseApi.recordVisit(name, visitorId(), token);
  } catch {
    // Ignored on purpose.
  }
}

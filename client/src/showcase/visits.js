import { getToken, showcaseApi } from "./api";

const VISITOR_KEY = "vouchway_visitor_id";
const OWN_KEY = "vouchway_my_showcase";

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

// The login token lives in one tab only, so also remember whose showcase this browser manages.
export const rememberOwnShowcase = (username) => window.localStorage.setItem(OWN_KEY, username);

export function recordShowcaseVisit(username) {
  const name = username.toLowerCase();
  if (!getToken() && window.localStorage.getItem(OWN_KEY) === name) return;
  // Counting a visit must never break the public page.
  showcaseApi.recordVisit(name, visitorId()).catch(() => {});
}

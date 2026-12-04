// Sends plain-text email through the Gmail API (no extra package needed).
// Needs GMAIL_CLIENT_ID, GMAIL_CLIENT_SECRET, GMAIL_REFRESH_TOKEN and GMAIL_SENDER in server/.env.
// When they are not set, the email is only logged, so the app keeps working in development.

const clean = (value) => String(value || "").replace(/[\r\n]+/g, " ").trim();

function gmailConfigured() {
  const { GMAIL_CLIENT_ID, GMAIL_CLIENT_SECRET, GMAIL_REFRESH_TOKEN, GMAIL_SENDER } = process.env;
  return Boolean(GMAIL_CLIENT_ID && GMAIL_CLIENT_SECRET && GMAIL_REFRESH_TOKEN && GMAIL_SENDER);
}

function buildMessage({ from, to, subject, text }) {
  const encodedSubject = `=?UTF-8?B?${Buffer.from(clean(subject), "utf8").toString("base64")}?=`;
  const mime = [
    `From: VouchWay <${clean(from)}>`,
    `To: ${clean(to)}`,
    `Subject: ${encodedSubject}`,
    "MIME-Version: 1.0",
    "Content-Type: text/plain; charset=UTF-8",
    "Content-Transfer-Encoding: base64",
    "",
    Buffer.from(text, "utf8").toString("base64"),
  ].join("\r\n");
  return Buffer.from(mime, "utf8").toString("base64url");
}

async function sendEmail({ to, subject, text }) {
  if (!gmailConfigured()) {
    console.info(`[email not sent: Gmail is not configured] to=${clean(to)} subject="${clean(subject)}"`);
    return "skipped";
  }
  try {
    const { GMAIL_CLIENT_ID, GMAIL_CLIENT_SECRET, GMAIL_REFRESH_TOKEN, GMAIL_SENDER } = process.env;
    const tokenResponse = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        client_id: GMAIL_CLIENT_ID,
        client_secret: GMAIL_CLIENT_SECRET,
        refresh_token: GMAIL_REFRESH_TOKEN,
        grant_type: "refresh_token",
      }),
    });
    const token = await tokenResponse.json();
    if (!tokenResponse.ok || !token.access_token) throw new Error("Gmail token request failed.");

    const sendResponse = await fetch("https://gmail.googleapis.com/gmail/v1/users/me/messages/send", {
      method: "POST",
      headers: { Authorization: `Bearer ${token.access_token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ raw: buildMessage({ from: GMAIL_SENDER, to, subject, text }) }),
    });
    if (!sendResponse.ok) throw new Error(`Gmail send failed (${sendResponse.status}).`);
    return "sent";
  } catch (error) {
    console.error("Email failed.", { message: error.message });
    return "failed";
  }
}

module.exports = { buildMessage, gmailConfigured, sendEmail };

import { useEffect, useState } from "react";
import PageShell from "../../common/PageShell.jsx";
import { referralApi } from "./api.js";
import { AnswerNote, formatDate, Icon, Notice, PacketPreview, StatusChip } from "./ui.jsx";

function emailNote(request) {
  const name = request.referrer?.fullName || "The referrer";
  if (request.emailStatus === "sent") return `It's in ${name}'s referral inbox, and they were emailed about it.`;
  return `It's waiting in ${name}'s referral inbox.`;
}

// /referrals/:id: a sent request, read-only.
export default function RequestPage({ user, id }) {
  const [request, setRequest] = useState(null);
  const [error, setError] = useState("");
  const [copying, setCopying] = useState(false);
  const justSent = new URLSearchParams(window.location.search).get("sent") === "1";

  useEffect(() => {
    referralApi
      .get(id)
      .then((result) => {
        if (result.request.status === "draft") window.location.replace(`/referrals/${id}/edit`);
        else setRequest(result.request);
      })
      .catch((reason) => setError(reason.status === 404 ? "This request does not exist or is not yours." : reason.message));
  }, [id]);

  const copy = async () => {
    setCopying(true);
    try {
      const result = await referralApi.copy(id);
      window.location.assign(`/referrals/${result.request._id}/edit?copied=1`);
    } catch (reason) {
      setError(reason.message);
      setCopying(false);
    }
  };

  return (
    <PageShell user={user}>
      <div className="rr-page rr-detail">
        <a className="rr-back" href="/referrals">
          <Icon name="arrowLeft" className="rr-icon rr-icon--small" /> All requests
        </a>
        <Notice onClose={() => setError("")}>{error}</Notice>
        {!request && !error && <div className="rr-skeleton" aria-label="Loading" />}

        {request && (
          <>
            {justSent && (
              <div className="rr-sent-banner" role="status">
                <span className="rr-sent-icon">
                  <Icon name="send" />
                </span>
                <div>
                  <strong>Request sent to {request.referrer?.fullName}</strong>
                  <p>{emailNote(request)} You can follow it from your requests list.</p>
                </div>
              </div>
            )}

            <header className="rr-detail-head">
              <div>
                <p className="rr-eyebrow">{request.company?.name}</p>
                <h1>{request.jobTitle}</h1>
                <p className="rr-detail-meta">
                  <StatusChip status={request.status} />
                  <span>
                    <Icon name="clock" className="rr-icon rr-icon--tiny" /> Sent {formatDate(request.sentAt)}
                  </span>
                  {!justSent && request.status === "sent" && <span>{emailNote(request)}</span>}
                </p>
              </div>
              <button type="button" className="rr-button" onClick={copy} disabled={copying}>
                <Icon name="copy" className="rr-icon rr-icon--small" />{" "}
                {copying ? "Copying…" : request.status === "declined" ? "Ask someone else" : "Copy for a similar job"}
              </button>
            </header>

            <AnswerNote request={request} viewer="seeker" />

            <PacketPreview request={request} seekerName={user.fullName} />
            <p className="rr-footnote">Sent requests can’t be edited. To ask again for a similar job, copy this one.</p>
          </>
        )}
      </div>
    </PageShell>
  );
}

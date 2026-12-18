import { useEffect, useState } from "react";
import PageShell from "../../common/PageShell.jsx";
import { referralApi } from "./api.js";
import { formatRate, Icon, Notice } from "./ui.jsx";

// /referrals/inbox/stats: a verified referrer's own numbers (Module 3, Referral Stats).
export default function StatsPage({ user }) {
  const [stats, setStats] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    referralApi
      .stats()
      .then((result) => setStats(result.stats))
      .catch((reason) => setError(reason.message));
  }, []);

  const funnel = stats
    ? [
        ["Requests received", stats.received],
        ["Accepted", stats.accepted],
        ["Referrals made", stats.referralsMade],
        ["Led to interviews", stats.interviews],
        ["Led to offers", stats.offers],
        ["Led to hires", stats.hires],
      ]
    : [];
  const top = Math.max(1, stats?.received || 0);

  return (
    <PageShell user={user}>
      <div className="rr-page">
        <a className="rr-back" href="/referrals/inbox">
          <Icon name="arrowLeft" className="rr-icon rr-icon--small" /> Referral inbox
        </a>
        <div className="rr-hero">
          <div>
            <p className="rr-eyebrow">Referral stats</p>
            <h1>Your referrals in numbers</h1>
            <p className="rr-lede">
              Everything sent to you so far: what you accepted and declined, who you referred, and where those referrals led.
            </p>
          </div>
        </div>

        <Notice onClose={() => setError("")}>{error}</Notice>
        {!stats && !error && <div className="rr-skeleton" aria-label="Loading" />}

        {stats && (
          <>
            <section className="rr-stats" aria-label="Your numbers">
              <div className="rr-stat">
                <span>Requests received</span>
                <strong>{stats.received}</strong>
                <small>{stats.waiting} waiting for your answer</small>
              </div>
              <div className="rr-stat">
                <span>Accepted · declined</span>
                <strong>
                  {stats.accepted} <em>·</em> {stats.declined}
                </strong>
                <small>
                  {stats.expired} expired · acceptance rate {formatRate(stats.acceptanceRate)}
                </small>
              </div>
              <div className="rr-stat">
                <span>Referrals made</span>
                <strong>{stats.referralsMade}</strong>
                <small>
                  {stats.notReferred} not referred
                  {stats.toDecide > 0 && <> · {stats.toDecide} to record</>}
                </small>
              </div>
              <div className="rr-stat">
                <span>Interviews · offers · hires</span>
                <strong>
                  {stats.interviews} <em>·</em> {stats.offers} <em>·</em> {stats.hires}
                </strong>
                <small>from your referrals</small>
              </div>
            </section>

            {stats.toDecide > 0 && (
              <Notice tone="info">
                {stats.toDecide} accepted request{stats.toDecide === 1 ? " is" : "s are"} waiting for you to record whether you
                referred them. <a href="/referrals/inbox?tab=accepted">Open accepted requests</a>
              </Notice>
            )}

            <div className="rr-stats-grid">
              <section className="rr-panel rr-funnel" aria-label="From request to hire">
                <h2>From request to hire</h2>
                <ul>
                  {funnel.map(([label, value]) => (
                    <li key={label}>
                      <span className="rr-funnel-label">{label}</span>
                      <span className="rr-funnel-bar" aria-hidden="true">
                        <span style={{ width: `${(value / top) * 100}%` }} />
                      </span>
                      <strong>{value}</strong>
                    </li>
                  ))}
                </ul>
              </section>
              <section className="rr-panel rr-methods" aria-label="How you referred">
                <h2>How you referred</h2>
                <ul>
                  {stats.byMethod.map((item) => (
                    <li key={item.method}>
                      <span>{item.label}</span>
                      <strong>{item.count}</strong>
                    </li>
                  ))}
                </ul>
                <p className="rr-muted rr-small">Referral rate: {formatRate(stats.referralRate)} of accepted requests.</p>
              </section>
            </div>

            <p className="rr-footnote">
              Interviews, offers and hires are reported by the job seekers you referred. A hire also counts as an interview and an
              offer.
            </p>
          </>
        )}
      </div>
    </PageShell>
  );
}

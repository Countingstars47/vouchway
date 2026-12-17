import { RELATIONSHIPS } from "./vouchText";

// One accepted vouch, as visitors see it on the public showcase.
function VouchCard({ vouch }) {
  return (
    <figure className="rounded-2xl border border-emerald-100 bg-white p-5 shadow-sm">
      <blockquote className="leading-7 text-slate-800 [overflow-wrap:anywhere]">“{vouch.recommendation}”</blockquote>
      <figcaption className="mt-3 space-y-2 text-sm">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-semibold">{vouch.referrerName}</span>
          <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-medium text-emerald-800">
            ✓ Verified employee at {vouch.company}
          </span>
        </div>
        <p className="text-slate-500">
          {RELATIONSHIPS[vouch.relationship]} · vouching for {vouch.subjectType === "project" ? "the project " : ""}
          <span className="font-medium text-slate-700">{vouch.subject}</span>
        </p>
      </figcaption>
    </figure>
  );
}

export default VouchCard;

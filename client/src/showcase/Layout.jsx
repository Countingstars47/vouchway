function Layout({ backHref, backLabel, title, intro, children }) {
  return (
    <main className="min-h-screen bg-stone-50 text-slate-900">
      <header className="mx-auto flex max-w-5xl items-center justify-between px-6 py-6">
        <a className="text-2xl font-bold tracking-tight text-emerald-800" href="/dashboard">
          VouchWay<span className="text-emerald-500">.</span>
        </a>
        <a className="text-sm font-medium text-slate-600 hover:underline" href={backHref}>← {backLabel}</a>
      </header>
      <div className="mx-auto max-w-5xl space-y-6 px-6 pb-20">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight">{title}</h1>
          {intro && <p className="mt-2 text-slate-600">{intro}</p>}
        </div>
        {children}
      </div>
    </main>
  );
}

export const inputClass =
  "w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-100";
export const cardClass = "rounded-2xl border border-emerald-100 bg-white p-6 shadow-sm";
export const primaryButton = "rounded-lg bg-emerald-700 px-5 py-2 text-sm font-medium text-white disabled:opacity-50";
export const plainButton = "rounded-lg border border-slate-300 px-3 py-1 text-sm font-medium disabled:opacity-50";

export const formatDate = (value) =>
  new Date(value).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });

export function ErrorNote({ children }) {
  if (!children) return null;
  return (
    <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">
      {children}
    </p>
  );
}

export default Layout;

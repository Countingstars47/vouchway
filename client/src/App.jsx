function App() {
  return (
    <main className="min-h-screen bg-stone-50 text-slate-900">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-6 py-6">
        <a className="text-2xl font-bold tracking-tight text-emerald-800" href="/">
          VouchWay<span className="text-emerald-500">.</span>
        </a>
        <span className="rounded-full border border-emerald-200 bg-white px-4 py-2 text-sm font-medium text-emerald-800">
          Made for Bangladesh
        </span>
      </header>

      <section className="mx-auto grid max-w-6xl gap-12 px-6 pb-24 pt-16 md:grid-cols-[1.2fr_0.8fr] md:items-center md:pt-28">
        <div>
          <p className="mb-5 text-sm font-semibold uppercase tracking-[0.2em] text-emerald-700">
            Your next opportunity, within reach
          </p>
          <h1 className="max-w-2xl text-5xl font-semibold leading-tight tracking-tight sm:text-6xl">
            Good people open{" "}
            <span className="text-emerald-700">great doors.</span>
          </h1>
          <p className="mt-6 max-w-xl text-lg leading-8 text-slate-600">
            VouchWay connects tech job seekers in Bangladesh with verified
            professionals who can help them take the next step in their career.
          </p>
          <div className="mt-9 flex flex-wrap gap-3">
            <span className="rounded-xl bg-emerald-700 px-5 py-3 font-medium text-white">
              A better way to get referred
            </span>
            <span className="rounded-xl border border-slate-200 bg-white px-5 py-3 font-medium text-slate-700">
              Built on trusted connections
            </span>
          </div>
        </div>

        <aside className="rounded-3xl border border-emerald-100 bg-white p-8 shadow-xl shadow-emerald-950/5">
          <div className="mb-8 flex items-center justify-between">
            <span className="text-sm font-semibold text-slate-500">
              THE VOUCHWAY APPROACH
            </span>
            <span aria-hidden="true" className="text-2xl text-emerald-600">
              ✳
            </span>
          </div>
          <ol className="space-y-7">
            <li className="flex gap-4">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-emerald-100 font-semibold text-emerald-800">
                1
              </span>
              <div>
                <h2 className="font-semibold">Find your next move</h2>
                <p className="mt-1 text-sm leading-6 text-slate-600">
                  Discover tech opportunities that fit your ambitions.
                </p>
              </div>
            </li>
            <li className="flex gap-4">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-emerald-100 font-semibold text-emerald-800">
                2
              </span>
              <div>
                <h2 className="font-semibold">Meet verified professionals</h2>
                <p className="mt-1 text-sm leading-6 text-slate-600">
                  Connect with people who know the teams and roles.
                </p>
              </div>
            </li>
            <li className="flex gap-4">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-emerald-100 font-semibold text-emerald-800">
                3
              </span>
              <div>
                <h2 className="font-semibold">Move forward with confidence</h2>
                <p className="mt-1 text-sm leading-6 text-slate-600">
                  Make trusted introductions part of your job search.
                </p>
              </div>
            </li>
          </ol>
        </aside>
      </section>
    </main>
  );
}

export default App;

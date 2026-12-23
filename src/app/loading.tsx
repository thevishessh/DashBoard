// Shown while the data is read on first load (a few seconds); shaped like the Overview that follows.
export default function Loading() {
  return (
    <div className="deck min-h-dvh gap-5 p-3 sm:p-4 lg:flex" aria-busy="true" aria-live="polite">
      <div className="panel h-28 lg:h-[calc(100dvh-32px)] lg:w-[256px]" />
      <main className="mt-5 min-w-0 flex-1 lg:mt-0">
        <h1 className="pt-3">Registrar Office</h1>
        <p className="mt-1 text-sm text-muted">Reading the student data.</p>
        <div className="panel mt-6 h-[420px]" />
        <div className="mt-5 grid gap-5 xl:grid-cols-3">
          {Array.from({ length: 3 }, (_, i) => (
            <div key={i} className="panel h-64" />
          ))}
        </div>
      </main>
    </div>
  );
}

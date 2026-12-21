export default function ReportsLoading() {
  return (
    <div className="min-h-screen bg-emerald-50/80 px-5 py-10" aria-busy="true" aria-live="polite">
      <div className="mx-auto max-w-4xl space-y-4">
        <div className="h-8 w-56 animate-pulse rounded-lg bg-emerald-100" />
        <div className="h-40 animate-pulse rounded-2xl bg-white" />
        <div className="h-56 animate-pulse rounded-2xl bg-white" />
      </div>
    </div>
  );
}

export function PageLoading({ compact = false }: { compact?: boolean }) {
  return (
    <div className="mx-auto w-full max-w-7xl px-4 py-6 lg:px-8" aria-busy="true" role="status" aria-label="جارٍ تحميل الصفحة">
      <div className="animate-pulse rounded-2xl border border-[var(--line)] bg-[var(--surface-raised)] p-4">
        <div className="h-6 w-48 rounded-lg bg-[var(--surface-muted)]" />
        {!compact ? (
          <>
            <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
              {Array.from({ length: 10 }, (_, index) => (
                <div key={index} className="aspect-[.78] rounded-2xl bg-[var(--surface-muted)]" />
              ))}
            </div>
          </>
        ) : (
          <div className="mt-5 grid gap-3">
            {Array.from({ length: 5 }, (_, index) => (
              <div key={index} className="h-20 rounded-xl bg-[var(--surface-muted)]" />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

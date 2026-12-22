import { Skeleton } from './ui/Skeleton';

const card = 'rounded-[20px] border border-border bg-card p-5 shadow-[var(--shadow-soft)] sm:p-6';

/** Placeholder shaped like the results page: score card, product card, then the bento grid. */
export function ResultSkeleton() {
  return (
    <div
      className="mx-auto max-w-[1200px] space-y-6 px-4 py-8 sm:px-6"
      aria-busy="true"
      data-testid="result-skeleton"
    >
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className={`${card} flex flex-col items-center justify-center gap-4`}>
          <Skeleton className="h-40 w-40 rounded-full sm:h-48 sm:w-48" />
          <Skeleton className="h-8 w-28 rounded-full" />
          <Skeleton className="h-3 w-44 max-w-full" />
        </div>
        <div className={`${card} flex flex-col gap-5 lg:col-span-2`}>
          <div className="grid grid-cols-[auto_minmax(0,1fr)] gap-4 sm:gap-5">
            <Skeleton className="h-24 w-24 rounded-[16px] sm:h-40 sm:w-40" />
            <div className="min-w-0 space-y-3">
              <Skeleton className="h-3 w-32 max-w-full" />
              <Skeleton className="h-7 w-3/4" />
              <Skeleton className="h-4 w-full" />
              <Skeleton className="h-4 w-5/6" />
            </div>
          </div>
          <Skeleton className="h-10 w-full" />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 lg:gap-6">
        <div className={`${card} lg:col-span-5`}>
          <Skeleton className="h-5 w-40 max-w-full" />
          <Skeleton className="mt-2 h-3 w-56 max-w-full" />
          <div className="mt-5 space-y-5">
            {[0, 1, 2].map((row) => (
              <div key={row}>
                <div className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3">
                  <Skeleton className="h-9 w-9" />
                  <Skeleton className="h-4 w-24 max-w-full" />
                  <Skeleton className="h-4 w-12" />
                </div>
                <Skeleton className="mt-2.5 h-2.5 w-full rounded-full" />
              </div>
            ))}
          </div>
        </div>

        <div className={`${card} lg:col-span-7`}>
          <Skeleton className="h-5 w-44 max-w-full" />
          <Skeleton className="mt-2 h-3 w-64 max-w-full" />
          <div className="mt-4 space-y-2.5">
            {[0, 1, 2, 3].map((row) => (
              <div
                key={row}
                className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 rounded-[14px] border border-border px-3.5 py-3"
              >
                <Skeleton className="h-9 w-9" />
                <div className="min-w-0 space-y-1.5">
                  <Skeleton className="h-4 w-2/3" />
                  <Skeleton className="h-3 w-1/3" />
                </div>
                <Skeleton className="h-6 w-16 rounded-full" />
              </div>
            ))}
          </div>
        </div>

        <div className={`${card} lg:col-span-12`}>
          <Skeleton className="h-6 w-32 rounded-full" />
          <div className="mt-4 grid grid-cols-[auto_minmax(0,1fr)] items-center gap-4">
            <Skeleton className="h-20 w-20 rounded-[16px]" />
            <div className="min-w-0 space-y-2">
              <Skeleton className="h-5 w-1/2" />
              <Skeleton className="h-3 w-20" />
            </div>
          </div>
          <Skeleton className="mt-3 h-4 w-full" />
        </div>
      </div>
    </div>
  );
}

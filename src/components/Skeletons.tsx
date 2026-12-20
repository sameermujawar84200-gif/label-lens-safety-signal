import { Skeleton } from './ui/Skeleton';

export function ResultSkeleton() {
  return (
    <div className="mx-auto max-w-[1200px] space-y-6 px-4 py-12 sm:px-6" aria-busy="true">
      <div className="flex flex-col gap-6 rounded-[24px] border border-border bg-card p-6 card-soft-shadow md:flex-row md:items-center md:p-8">
        <Skeleton className="h-28 w-28 shrink-0 rounded-[20px]" />
        <div className="flex-1 space-y-3">
          <Skeleton className="h-4 w-28 rounded-full" />
          <Skeleton className="h-8 w-2/3" />
          <Skeleton className="h-4 w-full max-w-xl" />
        </div>
        <Skeleton className="h-32 w-32 shrink-0 rounded-full" />
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="space-y-4 lg:col-span-7">
          <Skeleton className="h-56 w-full rounded-[24px]" />
          <Skeleton className="h-44 w-full rounded-[24px]" />
        </div>
        <div className="space-y-4 lg:col-span-5">
          <Skeleton className="h-64 w-full rounded-[24px]" />
          <Skeleton className="h-36 w-full rounded-[24px]" />
        </div>
      </div>
    </div>
  );
}

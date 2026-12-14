import { Skeleton } from "@/components/skeleton";

/** Shaped like the dashboard (hero, queue beside next patient, then cards), so nothing jumps when it loads. */
export default function Loading() {
  return (
    <div className="space-y-4" aria-busy="true" aria-label="Loading the dashboard">
      <div className="h-[118px] animate-pulse rounded-2xl bg-primary-700/80 dark:bg-primary-900/60" />
      <div className="flex flex-wrap gap-4">
        <div className="card flex-[2_1_600px] space-y-3">
          <Skeleton className="h-5 w-36" />
          {Array.from({ length: 4 }, (_, i) => (
            <Skeleton key={i} className="h-9 w-full" />
          ))}
        </div>
        <div className="card flex-[1_1_340px] space-y-3">
          <Skeleton className="h-5 w-28" />
          <Skeleton className="h-14 w-full" />
          <Skeleton className="h-10 w-full" />
        </div>
      </div>
      <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,300px),1fr))] gap-4">
        {Array.from({ length: 3 }, (_, i) => (
          <div key={i} className="card space-y-3">
            <Skeleton className="h-5 w-32" />
            <Skeleton className="h-10 w-full" />
          </div>
        ))}
      </div>
    </div>
  );
}

import { Skeleton } from "@/components/ui/skeleton";

const COLUMN_CARDS = [3, 2, 2, 3];

export default function BoardLoading() {
  return (
    <div className="flex flex-1 flex-col gap-4" role="status" aria-label="Loading board">
      <div className="space-y-2">
        <Skeleton className="h-4 w-20" />
        <Skeleton className="h-8 w-64" />
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-2">
          <Skeleton className="h-9 w-64" />
          <Skeleton className="h-9 w-36" />
          <Skeleton className="h-9 w-40" />
        </div>
        <Skeleton className="h-9 w-28" />
      </div>
      <div className="flex gap-3 overflow-hidden">
        {COLUMN_CARDS.map((cards, column) => (
          <div key={column} className="w-72 shrink-0 space-y-2 rounded-xl border bg-muted/30 p-2 lg:w-auto lg:flex-1">
            <Skeleton className="mx-1.5 mt-1 mb-3 h-5 w-28" />
            {Array.from({ length: cards }, (_, i) => (
              <Skeleton key={i} className="h-[84px] w-full rounded-lg" />
            ))}
          </div>
        ))}
      </div>
      <span className="sr-only">Loading…</span>
    </div>
  );
}

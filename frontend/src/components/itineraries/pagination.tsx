import Link from "next/link";
import { CaretLeftIcon, CaretRightIcon } from "@/components/ui/icons";
import { btnIcon } from "./itinerary-ui";

/** Server-rendered pager that keeps the other query parameters. */
export function Pagination({
  basePath,
  params,
  page,
  total,
  limit,
}: {
  basePath: string;
  params: Record<string, string | undefined>;
  page: number;
  total: number;
  limit: number;
}) {
  const pages = Math.max(1, Math.ceil(total / limit));
  if (pages <= 1) return null;
  const href = (p: number) => {
    const query = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) if (v) query.set(k, v);
    query.set("page", String(p));
    return `${basePath}?${query}`;
  };
  return (
    <nav aria-label="Pagination" className="mt-10 flex items-center justify-between border-t border-[var(--rule)] pt-6 text-sm tabular-nums">
      <span className="text-[var(--muted)]">
        Page {page} of {pages}
      </span>
      <div className="flex gap-2">
        {page > 1 ? (
          <Link href={href(page - 1)} className={btnIcon} aria-label="Previous page"><CaretLeftIcon className="h-4 w-4" /></Link>
        ) : (
          <span className={`${btnIcon} opacity-40`} aria-hidden="true"><CaretLeftIcon className="h-4 w-4" /></span>
        )}
        {page < pages ? (
          <Link href={href(page + 1)} className={btnIcon} aria-label="Next page"><CaretRightIcon className="h-4 w-4" /></Link>
        ) : (
          <span className={`${btnIcon} opacity-40`} aria-hidden="true"><CaretRightIcon className="h-4 w-4" /></span>
        )}
      </div>
    </nav>
  );
}

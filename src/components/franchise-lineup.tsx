import { Fragment } from "react";

import type { FranchiseEntry } from "@/server/queries";

/**
 * horizontal franchise lineup row, hidden when the work has no cluster
 *
 * @param entries - the cluster members in release order
 * @param onOpen - click handler receiving the clicked entry id
 */
export function FranchiseLineup({
  entries,
  onOpen,
}: {
  entries: FranchiseEntry[];

  onOpen: (internalId: number) => void;
}) {
  if (entries.length <= 1) {
    return null;
  }

  return (
    <section className="space-y-2">
      <h2 className="text-sm font-medium text-muted-foreground">franchise</h2>

      <div className="flex gap-3 overflow-x-auto pb-2">
        {entries.map((entry) => (
          <Fragment key={entry.internal_id}>
            <button
              type="button"
              onClick={() => onOpen(entry.internal_id)}
              className={`w-28 shrink-0 rounded-md border p-1.5 text-left transition-colors hover:bg-muted/60 ${
                entry.current ? "border-primary" : "border-border"
              }`}
            >
              <img
                src={entry.cover_url ?? ""}
                alt=""
                loading="lazy"
                className="aspect-[2/3] w-full rounded object-cover"
              />

              <span className="mt-1 block truncate text-xs font-medium">
                {entry.title ?? "untitled"}
              </span>

              <span className="block truncate text-xs text-muted-foreground">
                {entry.format ?? ""}
              </span>
            </button>
          </Fragment>
        ))}
      </div>
    </section>
  );
}

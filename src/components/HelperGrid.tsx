"use client";
/**
 * Helper grid with filter chips (Fast / Smart / Reads Images / Coding) and a
 * search box, grouped into classrooms. Used on the home page and inside the
 * Helper picker.
 */
import { Search } from "lucide-react";
import { FILTER_ICONS } from "./icons";
import { useMemo, useState } from "react";
import type { ClassroomDTO, HelperDTO, HelperTag } from "@/lib/shared/types";
import { HelperCard } from "./HelperCard";

const FILTERS: Array<{ id: HelperTag | "all"; label: string }> = [
  { id: "all", label: "Everyone" },
  { id: "fast", label: "Fast" },
  { id: "smart", label: "Smart" },
  { id: "vision", label: "Reads Images" },
  { id: "coding", label: "Coding" },
];

/** How many cards a big classroom shows before "Show all". */
const PREVIEW_COUNT = 8;

interface Props {
  helpers: HelperDTO[];
  classrooms: ClassroomDTO[];
  /** Picker mode: called with the chosen Helper. */
  onPick?: (h: HelperDTO) => void;
  /** Home mode: link for each card. */
  hrefFor?: (h: HelperDTO) => string;
  actionLabel?: string;
  selectedIds?: string[];
  /** Disable cards that can't be picked (e.g. compare mode is full). */
  isDisabled?: (h: HelperDTO) => boolean;
  initialFilter?: HelperTag | "all";
  /** Heading level offset for accessibility inside dialogs. */
  compact?: boolean;
}

export function HelperGrid({
  helpers, classrooms, onPick, hrefFor, actionLabel, selectedIds = [], isDisabled, initialFilter = "all", compact,
}: Props) {
  const [filter, setFilter] = useState<HelperTag | "all">(initialFilter);
  const [query, setQuery] = useState("");
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return helpers.filter(
      (h) =>
        (filter === "all" || h.tags.includes(filter)) &&
        (!q || `${h.nickname} ${h.realName} ${h.specialty}`.toLowerCase().includes(q)),
    );
  }, [helpers, filter, query]);

  const groups = classrooms
    .map((room) => ({ room, list: visible.filter((h) => h.classroom === room.id) }))
    .filter((g) => g.list.length > 0);

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div role="group" aria-label="Filter Helpers" className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
          {FILTERS.map((f) => {
            const Icon = FILTER_ICONS[f.id];
            return (
              <button key={f.id} type="button" className="chip shrink-0" aria-pressed={filter === f.id} onClick={() => setFilter(f.id)}>
                <Icon aria-hidden size={15} strokeWidth={1.75} /> {f.label}
              </button>
            );
          })}
        </div>
        <label className="relative md:w-72">
          <span className="sr-only">Search Helpers</span>
          <Search aria-hidden size={16} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-ink-soft" />
          <input
            type="search"
            className="field min-h-11 pl-9"
            placeholder="Search Helpers…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
      </div>

      <p className="sr-only" aria-live="polite">
        {visible.length} Helpers shown
      </p>

      {groups.length === 0 && (
        <p className="rounded-2xl border border-dashed border-ink/20 bg-panel/60 p-6 text-center text-ink-soft">
          No Helpers match that. Try another filter.
        </p>
      )}

      {groups.map(({ room, list }) => {
        const open = expanded[room.id] || list.length <= PREVIEW_COUNT + 1;
        const shown = open ? list : list.slice(0, PREVIEW_COUNT);
        return (
          <section key={room.id} aria-labelledby={`room-${room.id}`} className="flex flex-col gap-3">
            <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
              <h2 id={`room-${room.id}`} className={`${compact ? "text-base" : "text-lg"} font-semibold text-white`}>
                {room.name}
              </h2>
              <span className="text-sm text-ink-soft">{list.length} Helpers</span>
            </div>
            {room.blurb && !compact && <p className="-mt-2 text-sm text-ink-soft">{room.blurb}</p>}
            <ul className={`grid gap-4 pt-2 ${compact ? "sm:grid-cols-2 lg:grid-cols-3" : "sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4"}`}>
              {shown.map((h) => (
                <li key={h.id}>
                  <HelperCard
                    helper={h}
                    onPick={onPick}
                    href={hrefFor?.(h)}
                    actionLabel={actionLabel}
                    selected={selectedIds.includes(h.id)}
                    disabled={isDisabled?.(h)}
                  />
                </li>
              ))}
            </ul>
            {!open && (
              <button
                type="button"
                className="btn btn-ghost self-start"
                onClick={() => setExpanded((e) => ({ ...e, [room.id]: true }))}
              >
                Show all {list.length} in {room.name}
              </button>
            )}
          </section>
        );
      })}
    </div>
  );
}

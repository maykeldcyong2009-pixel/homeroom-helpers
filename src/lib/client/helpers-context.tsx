"use client";
/**
 * Loads the Helper list once for the whole app and refreshes it every
 * 30 seconds so Free / Busy badges stay current.
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import type { HelperDTO, HelpersResponse } from "@/lib/shared/types";

interface HelpersState {
  data: HelpersResponse | null;
  loading: boolean;
  error: string | null;
  byId: (id: string | null | undefined) => HelperDTO | undefined;
  refresh: () => void;
  /** Mark a Helper busy right away (before the next refresh). */
  markBusyLocally: (id: string) => void;
}

const Ctx = createContext<HelpersState | null>(null);
const REFRESH_MS = 30_000;

export function HelpersProvider({ children }: { children: React.ReactNode }) {
  const [data, setData] = useState<HelpersResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      try {
        const res = await fetch("/api/helpers", { cache: "no-store" });
        if (!res.ok) throw new Error(String(res.status));
        const json = (await res.json()) as HelpersResponse;
        if (!cancelled) {
          setData(json);
          setError(null);
        }
      } catch {
        if (!cancelled) setError("Couldn't load the Helpers. Check your connection.");
      }
    };
    void load();
    const timer = setInterval(load, REFRESH_MS);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [tick]);

  const byId = useCallback((id: string | null | undefined) => data?.helpers.find((h) => h.id === id), [data]);
  const refresh = useCallback(() => setTick((t) => t + 1), []);
  const markBusyLocally = useCallback((id: string) => {
    setData((d) => d && { ...d, helpers: d.helpers.map((h) => (h.id === id ? { ...h, status: "busy" } : h)) });
  }, []);

  const value = useMemo(
    () => ({ data, loading: !data && !error, error, byId, refresh, markBusyLocally }),
    [data, error, byId, refresh, markBusyLocally],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useHelpers(): HelpersState {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useHelpers must be used inside <HelpersProvider>");
  return ctx;
}

/** A good default Helper: first featured one that's free (optionally able to see pictures). */
export function pickDefaultHelper(helpers: HelperDTO[], opts: { vision?: boolean; tags?: string[] } = {}) {
  const pool = helpers.filter((h) => h.status === "free" && (!opts.vision || h.vision));
  const tagged = opts.tags?.length ? pool.filter((h) => h.tags.some((t) => opts.tags!.includes(t))) : [];
  return (
    tagged.find((h) => h.featured) ?? pool.find((h) => h.featured) ?? tagged[0] ?? pool[0] ?? helpers[0]
  );
}

"use client";
/** The home page's Helper grid (needs live data, so it's a client component). */
import { RotateCcw } from "lucide-react";
import { useHelpers } from "@/lib/client/helpers-context";
import { HelperGrid } from "./HelperGrid";
import { ScribbleLoader } from "./ScribbleLoader";

export function HomeHelpers() {
  const { data, error, refresh } = useHelpers();

  if (!data) {
    return error ? (
      <div role="alert" className="rounded-2xl border border-amber-300/25 bg-amber-300/5 p-5">
        <p className="text-base font-medium text-amber-200">{error}</p>
        <button type="button" className="btn btn-ghost mt-3" onClick={refresh}><RotateCcw aria-hidden size={16} /> Try again</button>
      </div>
    ) : (
      <ScribbleLoader label="Loading Helpers…" />
    );
  }

  const free = data.helpers.filter((h) => h.status === "free").length;
  const missing = data.providers.filter((p) => !p.ready);

  return (
    <div className="flex flex-col gap-6">
      {data.helpers.length > 0 ? (
        <p className="flex items-center gap-2 text-sm text-ink-soft">
          <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
          <span><strong className="font-semibold text-white">{data.helpers.length} Helpers</strong> · {free} available right now</span>
        </p>
      ) : (
        <div className="rounded-2xl border border-dashed border-ink/25 bg-panel/60 p-6">
          <p className="text-lg font-semibold text-white">No Helpers available yet.</p>
          <p className="mt-1 text-ink-soft">Whoever runs this site still needs to add the keys. See the setup notes below.</p>
        </div>
      )}

      <HelperGrid helpers={data.helpers} classrooms={data.classrooms} hrefFor={(h) => `/chat?helper=${encodeURIComponent(h.id)}`} />

      {missing.length > 0 && (
        <details className="rounded-2xl border border-ink/10 bg-panel/60 p-4 text-sm">
          <summary className="cursor-pointer font-medium text-white">Setup notes</summary>
          <ul className="mt-2 list-disc pl-5 text-ink-soft">
            {missing.map((p) => (
              <li key={p.id}>
                <strong className="font-semibold text-ink">{p.name}:</strong> {p.note ?? "Not ready yet."}
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}

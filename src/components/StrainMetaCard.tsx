"use client";
import type { Strain } from "@/types/strain";
import { sourceBadgeTone, sourceLabel } from "@/lib/strain-display";

interface Props {
  strain: Strain | null;
  accent: "A" | "B";
}

export function StrainMetaCard({ strain, accent }: Props) {
  const accentRing = accent === "A" ? "ring-rose-500/40" : "ring-sky-500/40";
  if (!strain) {
    return (
      <div className={`rounded-md bg-zinc-900/50 p-3 ring-1 ${accentRing} text-xs text-zinc-500`}>
        Select a strain to see metadata.
      </div>
    );
  }
  const positivePeptones = Object.entries(strain.peptoneResults)
    .filter(([, v]) => v)
    .map(([k]) => k);

  return (
    <div className={`rounded-md bg-zinc-900/50 p-3 ring-1 ${accentRing} text-xs space-y-1.5`}>
      <div className="font-mono text-zinc-300">{strain.gcf}</div>
      <div className="text-zinc-400">
        <span className="text-zinc-500">Strain ID: </span>
        {strain.strainId ?? "—"}
      </div>
      <div className="text-zinc-400">
        <span className="text-zinc-500">Medium / Temp: </span>
        {strain.medium ?? "—"} / {strain.temperature ?? "—"}°C
      </div>
      {strain.vendor ? (
        <div className="text-zinc-400">
          <span className="text-zinc-500">Vendor: </span>
          {strain.vendor}
        </div>
      ) : null}
      <div className="flex items-center gap-2 pt-1">
        <span
          className={`inline-flex items-center rounded px-1.5 py-0.5 text-[10px] font-medium ${sourceBadgeTone(
            strain.koSource,
          )}`}
        >
          {sourceLabel(strain.koSource)}
        </span>
        <span className="text-zinc-500">
          {strain.kos.length > 0
            ? `${strain.kos.length} KOs`
            : strain.koAnnotationStatus === "pending"
              ? "annotation pending"
              : "no KOs"}
        </span>
      </div>
      {positivePeptones.length > 0 ? (
        <div className="pt-1 text-zinc-400">
          <span className="text-zinc-500">Peptone positives: </span>
          {positivePeptones.join(", ")}
        </div>
      ) : null}
    </div>
  );
}

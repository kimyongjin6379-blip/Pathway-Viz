"use client";
import { useMemo, useState } from "react";
import type { Strain, StrainsData } from "@/types/strain";
import type { PathwayIndexEntry } from "@/types/pathway";
import { StrainSelect } from "./StrainSelect";
import { StrainMetaCard } from "./StrainMetaCard";
import { PathwayCanvas } from "./PathwayCanvas";

interface Props {
  data: StrainsData;
  pathwayIndex: PathwayIndexEntry[];
}

export function PathwayApp({ data, pathwayIndex }: Props) {
  const [aGcf, setAGcf] = useState<string | null>(null);
  const [bGcf, setBGcf] = useState<string | null>(null);

  // Sort strains by taxonomy for the dropdown.
  const sorted = useMemo(
    () =>
      [...data.strains].sort((x, y) => {
        const xt = `${x.genus ?? ""} ${x.species ?? ""} ${x.strainId ?? ""}`;
        const yt = `${y.genus ?? ""} ${y.species ?? ""} ${y.strainId ?? ""}`;
        return xt.localeCompare(yt);
      }),
    [data.strains],
  );

  const byGcf = useMemo(
    () => new Map(data.strains.map((s) => [s.gcf, s])),
    [data.strains],
  );

  const strainA = aGcf ? byGcf.get(aGcf) ?? null : null;
  const strainB = bGcf ? byGcf.get(bGcf) ?? null : null;

  const sourceCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const s of data.strains) {
      const k = s.koSource ?? "pending";
      counts[k] = (counts[k] ?? 0) + 1;
    }
    return counts;
  }, [data.strains]);

  return (
    <div className="flex flex-1 min-h-0">
      <aside className="flex w-80 shrink-0 flex-col gap-4 border-r border-zinc-800 bg-zinc-950 p-5 overflow-y-auto">
        <header>
          <h1 className="text-lg font-semibold text-zinc-100">Pathway Viz</h1>
          <p className="mt-1 text-xs text-zinc-500">
            KEGG-based metabolic pathway viewer for our 46 in-house strains.
          </p>
        </header>

        <div className="space-y-4">
          <div className="space-y-2">
            <StrainSelect
              label="Strain A"
              accent="A"
              strains={sorted}
              value={aGcf}
              onChange={setAGcf}
            />
            <StrainMetaCard strain={strainA} accent="A" />
          </div>
          <div className="space-y-2">
            <StrainSelect
              label="Strain B"
              accent="B"
              strains={sorted}
              value={bGcf}
              onChange={setBGcf}
            />
            <StrainMetaCard strain={strainB} accent="B" />
          </div>
        </div>

        <DatasetSummary
          total={data.strains.length}
          generatedAt={data.generatedAt}
          sourceCounts={sourceCounts}
        />
      </aside>

      <main className="flex-1 min-w-0 bg-zinc-950/40">
        <PathwayCanvas
          strainA={strainA}
          strainB={strainB}
          pathwayIndex={pathwayIndex}
        />
      </main>
    </div>
  );
}

function DatasetSummary({
  total,
  generatedAt,
  sourceCounts,
}: {
  total: number;
  generatedAt: string;
  sourceCounts: Record<string, number>;
}) {
  const order = [
    ["kegg-assembly", "Assembly", "text-emerald-300"],
    ["kegg-strain", "Strain", "text-emerald-300"],
    ["kegg-species", "Species", "text-amber-300"],
    ["kofamscan", "KofamScan", "text-sky-300"],
    ["pending", "Pending", "text-zinc-400"],
  ] as const;

  return (
    <div className="mt-auto rounded-md border border-zinc-800 bg-zinc-900/40 p-3 text-[11px]">
      <div className="text-zinc-500">
        {total} strains · updated {new Date(generatedAt).toLocaleString()}
      </div>
      <ul className="mt-2 space-y-0.5">
        {order.map(([key, label, tone]) => {
          const n = sourceCounts[key] ?? 0;
          if (n === 0) return null;
          return (
            <li key={key} className="flex justify-between">
              <span className={tone}>{label}</span>
              <span className="text-zinc-400">{n}</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

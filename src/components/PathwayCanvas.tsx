"use client";
import { useEffect, useMemo, useState } from "react";
import type { Strain } from "@/types/strain";
import type { Pathway, PathwayIndexEntry, PathwayNode } from "@/types/pathway";
import { CytoscapeGraph } from "./CytoscapeGraph";
import { PathwaySelect } from "./PathwaySelect";
import { NodeDetailPanel } from "./NodeDetailPanel";

interface Props {
  strainA: Strain | null;
  strainB: Strain | null;
  pathwayIndex: PathwayIndexEntry[];
}

export function PathwayCanvas({ strainA, strainB, pathwayIndex }: Props) {
  const [pathwayId, setPathwayId] = useState<string | null>(
    pathwayIndex?.[0]?.id ?? null,
  );
  const [pathway, setPathway] = useState<Pathway | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedNode, setSelectedNode] = useState<PathwayNode | null>(null);

  useEffect(() => {
    if (!pathwayId) {
      setPathway(null);
      return;
    }
    let cancelled = false;
    setLoading(true);
    setError(null);
    setSelectedNode(null);
    fetch(`/pathways/${pathwayId}.json`)
      .then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json();
      })
      .then((data: Pathway) => {
        if (!cancelled) setPathway(data);
      })
      .catch((err) => {
        if (!cancelled) setError(String(err));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [pathwayId]);

  const aKos = useMemo(() => new Set(strainA?.kos ?? []), [strainA]);
  const bKos = useMemo(() => new Set(strainB?.kos ?? []), [strainB]);

  const counts = useMemo(() => {
    if (!pathway) return null;
    let shared = 0;
    let onlyA = 0;
    let onlyB = 0;
    let absent = 0;
    let total = 0;
    for (const n of pathway.nodes) {
      if (n.type !== "ortholog" || !n.kos) continue;
      total += 1;
      const inA = n.kos.some((k) => aKos.has(k));
      const inB = n.kos.some((k) => bKos.has(k));
      if (inA && inB) shared += 1;
      else if (inA) onlyA += 1;
      else if (inB) onlyB += 1;
      else absent += 1;
    }
    return { shared, onlyA, onlyB, absent, total };
  }, [pathway, aKos, bKos]);

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex items-center gap-4 border-b border-zinc-800 bg-zinc-950/80 px-5 py-3">
        <div className="min-w-0 flex-1 max-w-md">
          <PathwaySelect
            pathways={pathwayIndex}
            value={pathwayId}
            onChange={setPathwayId}
          />
        </div>
        {counts ? <CoverageStats counts={counts} strainA={strainA} strainB={strainB} /> : null}
      </div>

      <div className="relative flex-1 min-h-0">
        {error ? (
          <div className="flex h-full items-center justify-center text-rose-400 text-sm">
            Failed to load pathway: {error}
          </div>
        ) : loading || !pathway ? (
          <div className="flex h-full items-center justify-center text-zinc-500 text-sm">
            Loading…
          </div>
        ) : (
          <>
            <CytoscapeGraph
              pathway={pathway}
              aKos={aKos}
              bKos={bKos}
              onNodeClick={setSelectedNode}
            />
            {!strainA && !strainB ? (
              <div className="pointer-events-none absolute inset-x-0 top-3 flex justify-center">
                <div className="rounded-md bg-zinc-900/90 px-3 py-1.5 text-[11px] text-zinc-400 ring-1 ring-zinc-700">
                  Select Strain A and/or B to color KOs · click a node for details
                </div>
              </div>
            ) : null}
            <NodeDetailPanel
              node={selectedNode}
              strainA={strainA}
              strainB={strainB}
              onClose={() => setSelectedNode(null)}
            />
          </>
        )}
      </div>
    </div>
  );
}

interface Counts { shared: number; onlyA: number; onlyB: number; absent: number; total: number }
function CoverageStats({
  counts,
  strainA,
  strainB,
}: {
  counts: Counts;
  strainA: Strain | null;
  strainB: Strain | null;
}) {
  const Pill = ({ label, n, dot }: { label: string; n: number; dot: string }) => (
    <div className="flex items-center gap-1.5 whitespace-nowrap text-[11px]">
      <span className={`h-2 w-2 rounded-full ${dot}`} />
      <span className="text-zinc-400">{label}</span>
      <span className="font-mono text-zinc-200">{n}</span>
    </div>
  );
  const hasA = !!strainA;
  const hasB = !!strainB;
  return (
    <div className="flex shrink-0 items-center gap-3">
      {hasA && hasB ? <Pill label="shared" n={counts.shared} dot="bg-violet-400" /> : null}
      {hasA ? <Pill label={hasB ? "only A" : "in A"} n={counts.onlyA + (hasB ? 0 : counts.shared)} dot="bg-rose-400" /> : null}
      {hasB ? <Pill label={hasA ? "only B" : "in B"} n={counts.onlyB + (hasA ? 0 : counts.shared)} dot="bg-sky-400" /> : null}
      <Pill label="absent" n={counts.absent + (hasA && hasB ? 0 : counts.onlyA + counts.onlyB + (hasA || hasB ? 0 : counts.shared))} dot="bg-zinc-600" />
      <span className="whitespace-nowrap text-[11px] text-zinc-500">/ {counts.total} total</span>
    </div>
  );
}

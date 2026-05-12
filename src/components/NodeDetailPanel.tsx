"use client";
import { useEffect, useState } from "react";
import type { PathwayNode } from "@/types/pathway";
import type { Strain } from "@/types/strain";
import type { KoMeta, CompoundMeta } from "@/types/kegg-meta";
import { loadKoMeta, loadCompoundMeta } from "@/lib/kegg-meta-client";

interface Props {
  node: PathwayNode | null;
  strainA: Strain | null;
  strainB: Strain | null;
  onClose: () => void;
}

export function NodeDetailPanel({ node, strainA, strainB, onClose }: Props) {
  const [koMeta, setKoMeta] = useState<Record<string, KoMeta>>({});
  const [cpdMeta, setCpdMeta] = useState<Record<string, CompoundMeta>>({});
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    if (!node) return;
    let cancelled = false;
    if (node.type === "ortholog") {
      loadKoMeta().then((m) => { if (!cancelled) { setKoMeta(m); setLoaded(true); }});
    } else if (node.type === "compound") {
      loadCompoundMeta().then((m) => { if (!cancelled) { setCpdMeta(m); setLoaded(true); }});
    } else {
      setLoaded(true);
    }
    return () => { cancelled = true; };
  }, [node]);

  if (!node) return null;

  return (
    <div className="absolute inset-y-0 right-0 z-10 flex w-96 flex-col border-l border-zinc-800 bg-zinc-950/95 backdrop-blur">
      <header className="flex items-center justify-between border-b border-zinc-800 px-4 py-3">
        <div className="text-xs uppercase tracking-wider text-zinc-500">
          {node.type === "ortholog" ? "Enzyme · KO group"
            : node.type === "compound" ? "Compound · metabolite"
            : "Pathway link"}
        </div>
        <button
          type="button"
          onClick={onClose}
          className="rounded p-1 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"
          aria-label="Close detail panel"
        >
          <svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.5">
            <path d="M2 2l10 10M12 2L2 12" />
          </svg>
        </button>
      </header>

      <div className="flex-1 overflow-y-auto p-4 text-sm">
        {node.type === "ortholog"
          ? <OrthologDetail node={node} koMeta={koMeta} loaded={loaded} strainA={strainA} strainB={strainB} />
          : node.type === "compound"
          ? <CompoundDetail node={node} cpdMeta={cpdMeta} loaded={loaded} />
          : <MapDetail node={node} />}
      </div>
    </div>
  );
}

function OrthologDetail({
  node,
  koMeta,
  loaded,
  strainA,
  strainB,
}: {
  node: PathwayNode;
  koMeta: Record<string, KoMeta>;
  loaded: boolean;
  strainA: Strain | null;
  strainB: Strain | null;
}) {
  const kos = node.kos ?? [];
  const aSet = new Set(strainA?.kos ?? []);
  const bSet = new Set(strainB?.kos ?? []);

  return (
    <div className="space-y-4">
      <div>
        <div className="text-zinc-300 font-medium">
          {kos.length === 1 ? "1 KO in this enzyme group" : `${kos.length} KOs in this enzyme group`}
        </div>
        <div className="mt-0.5 text-[11px] text-zinc-500">
          Any one of these KOs being present in a strain marks this node as &quot;present&quot;.
        </div>
      </div>

      {!loaded ? (
        <div className="text-xs text-zinc-500">Loading enzyme metadata…</div>
      ) : (
        <ul className="space-y-3">
          {kos.map((ko) => {
            const meta = koMeta[ko];
            const inA = aSet.has(ko);
            const inB = bSet.has(ko);
            return (
              <li
                key={ko}
                className="rounded-md border border-zinc-800 bg-zinc-900/50 p-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex-1 min-w-0">
                    <a
                      href={`https://www.kegg.jp/entry/${ko}`}
                      target="_blank"
                      rel="noreferrer"
                      className="font-mono text-xs text-emerald-300 hover:underline"
                    >
                      {ko}
                    </a>
                    {meta?.symbol ? (
                      <span className="ml-2 font-mono text-[11px] text-zinc-400">{meta.symbol}</span>
                    ) : null}
                    {meta?.ec ? (
                      <span className="ml-2 inline-flex items-center rounded bg-zinc-800 px-1.5 py-0.5 text-[10px] text-zinc-300 ring-1 ring-zinc-700">
                        EC {meta.ec.join(" ")}
                      </span>
                    ) : null}
                  </div>
                  <div className="flex shrink-0 gap-1">
                    {strainA ? (
                      <span
                        className={`inline-flex items-center rounded px-1.5 py-0.5 text-[10px] font-medium ${
                          inA ? "bg-rose-500/20 text-rose-200 ring-1 ring-rose-500/40"
                              : "bg-zinc-800 text-zinc-500 ring-1 ring-zinc-700"
                        }`}
                        title={`Strain A — ${inA ? "present" : "absent"}`}
                      >
                        A {inA ? "✓" : "·"}
                      </span>
                    ) : null}
                    {strainB ? (
                      <span
                        className={`inline-flex items-center rounded px-1.5 py-0.5 text-[10px] font-medium ${
                          inB ? "bg-sky-500/20 text-sky-200 ring-1 ring-sky-500/40"
                              : "bg-zinc-800 text-zinc-500 ring-1 ring-zinc-700"
                        }`}
                        title={`Strain B — ${inB ? "present" : "absent"}`}
                      >
                        B {inB ? "✓" : "·"}
                      </span>
                    ) : null}
                  </div>
                </div>
                {meta?.name ? (
                  <div className="mt-1.5 text-[13px] leading-snug text-zinc-200">{meta.name}</div>
                ) : (
                  <div className="mt-1.5 text-[12px] text-zinc-500">(no metadata cached)</div>
                )}
                {meta?.reactions && meta.reactions.length > 0 ? (
                  <details className="mt-2 group">
                    <summary className="cursor-pointer text-[11px] text-zinc-400 hover:text-zinc-200">
                      Catalyzed reactions ({meta.reactions.length})
                    </summary>
                    <ul className="mt-1.5 space-y-1 pl-3 text-[11px] text-zinc-400">
                      {meta.reactions.slice(0, 6).map((r) => (
                        <li key={r.id}>
                          <span className="font-mono text-zinc-300">{r.id}</span>{" "}
                          <span className="text-zinc-500">— {r.desc}</span>
                        </li>
                      ))}
                      {meta.reactions.length > 6 ? (
                        <li className="text-zinc-500">… (+{meta.reactions.length - 6} more)</li>
                      ) : null}
                    </ul>
                  </details>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

function CompoundDetail({
  node,
  cpdMeta,
  loaded,
}: {
  node: PathwayNode;
  cpdMeta: Record<string, CompoundMeta>;
  loaded: boolean;
}) {
  const id = node.compound;
  const meta = id ? cpdMeta[id] : undefined;
  return (
    <div className="space-y-3">
      <div>
        <a
          href={`https://www.kegg.jp/entry/${id}`}
          target="_blank"
          rel="noreferrer"
          className="font-mono text-xs text-emerald-300 hover:underline"
        >
          {id}
        </a>
      </div>
      {!loaded ? (
        <div className="text-xs text-zinc-500">Loading compound metadata…</div>
      ) : meta ? (
        <>
          <div className="text-base font-medium text-zinc-100">{meta.name}</div>
          {meta.aliases && meta.aliases.length > 0 ? (
            <div className="text-[11px] text-zinc-500">also: {meta.aliases.join(", ")}</div>
          ) : null}
          {meta.formula || meta.mw ? (
            <div className="rounded-md border border-zinc-800 bg-zinc-900/50 p-2.5 text-[12px] text-zinc-300 space-y-0.5">
              {meta.formula ? <div><span className="text-zinc-500">Formula:</span> <span className="font-mono">{meta.formula}</span></div> : null}
              {meta.mw ? <div><span className="text-zinc-500">Mol. weight:</span> {meta.mw}</div> : null}
            </div>
          ) : null}
        </>
      ) : (
        <div className="text-[12px] text-zinc-500">(no metadata cached for {id})</div>
      )}
    </div>
  );
}

function MapDetail({ node }: { node: PathwayNode }) {
  return (
    <div className="text-[12px] text-zinc-400">
      Link to another pathway map: <span className="font-mono text-zinc-200">{node.label}</span>
    </div>
  );
}

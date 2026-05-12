"use client";
import { useMemo } from "react";
import type { PathwayIndexEntry } from "@/types/pathway";

interface Props {
  pathways: PathwayIndexEntry[];
  value: string | null;
  onChange: (id: string | null) => void;
}

export function PathwaySelect({ pathways, value, onChange }: Props) {
  const groups = useMemo(() => {
    const m = new Map<string, PathwayIndexEntry[]>();
    for (const p of pathways) {
      const arr = m.get(p.category) ?? [];
      arr.push(p);
      m.set(p.category, arr);
    }
    return [...m.entries()];
  }, [pathways]);

  return (
    <label className="block">
      <span className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-zinc-400">
        Pathway
      </span>
      <select
        className="w-full rounded-md border border-zinc-700 bg-zinc-900 px-3 py-2 text-sm text-zinc-100 focus:border-zinc-500 focus:outline-none"
        value={value ?? ""}
        onChange={(e) => onChange(e.target.value || null)}
      >
        <option value="">— Select pathway —</option>
        {groups.map(([cat, ps]) => (
          <optgroup key={cat} label={cat}>
            {ps.map((p) => (
              <option key={p.id} value={p.id}>
                {p.title}  ({p.koCount} KOs)
              </option>
            ))}
          </optgroup>
        ))}
      </select>
    </label>
  );
}

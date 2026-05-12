"use client";
import type { Strain } from "@/types/strain";
import { strainDisplayName } from "@/lib/strain-display";

interface Props {
  label: string;
  accent: "A" | "B";
  strains: Strain[];
  value: string | null;
  onChange: (gcf: string | null) => void;
}

export function StrainSelect({ label, accent, strains, value, onChange }: Props) {
  const swatch = accent === "A" ? "bg-rose-500" : "bg-sky-500";

  return (
    <label className="block">
      <span className="mb-1.5 flex items-center gap-2 text-xs font-medium uppercase tracking-wider text-zinc-400">
        <span className={`inline-block h-2 w-2 rounded-full ${swatch}`} />
        {label}
      </span>
      <select
        className="w-full rounded-md border border-zinc-700 bg-zinc-900 px-3 py-2 text-sm text-zinc-100 focus:border-zinc-500 focus:outline-none"
        value={value ?? ""}
        onChange={(e) => onChange(e.target.value || null)}
      >
        <option value="">— Select strain —</option>
        {strains.map((s) => (
          <option key={s.gcf} value={s.gcf}>
            {strainDisplayName(s)}
          </option>
        ))}
      </select>
    </label>
  );
}

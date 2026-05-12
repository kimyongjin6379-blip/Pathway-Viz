import type { Strain } from "@/types/strain";

export function strainDisplayName(s: Strain): string {
  const tax = [s.genus, s.species].filter(Boolean).join(" ");
  return `${tax} — ${s.strainId ?? s.gcf}`;
}

export function strainShortTax(s: Strain): string {
  return [s.genus, s.species].filter(Boolean).join(" ");
}

export function sourceLabel(source: Strain["koSource"]): string {
  switch (source) {
    case "kegg-assembly": return "KEGG (assembly match)";
    case "kegg-strain":   return "KEGG (strain match)";
    case "kegg-species":  return "KEGG (species reference)";
    case "kegg-genus":    return "KEGG (genus fallback)";
    case "kofamscan":     return "KofamScan (local)";
    case null:            return "Not annotated yet";
  }
}

export function sourceBadgeTone(source: Strain["koSource"]): string {
  switch (source) {
    case "kegg-assembly":
    case "kegg-strain":
      return "bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-500/30";
    case "kegg-species":
    case "kegg-genus":
      return "bg-amber-500/15 text-amber-300 ring-1 ring-amber-500/30";
    case "kofamscan":
      return "bg-sky-500/15 text-sky-300 ring-1 ring-sky-500/30";
    case null:
      return "bg-zinc-500/15 text-zinc-400 ring-1 ring-zinc-500/30";
  }
}

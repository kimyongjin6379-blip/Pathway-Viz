/**
 * Reconnaissance: how many of our 46 strains can be matched to a KEGG
 * organism entry? Outputs data/kegg_matches.json with mapping + match tier:
 *   - assembly : exact GCF/GCA numeric-stem match against KEGG entry's Assembly
 *   - strain   : KEGG entry's strain id text matches our strain id
 *   - species  : matched on genus+species only (need to pick a representative)
 *   - genus    : only matched on genus (multiple species candidates)
 *   - none     : no match
 *
 * Two-pass:
 *   1. Pull /list/genome and string-match by genus+species to gather candidates.
 *   2. Batch /get/genome:Txxx (10 per call, throttled) for every candidate and
 *      extract the Assembly: GCA_... line. Upgrade matches to "assembly" tier
 *      when the numeric part matches our GCF.
 *
 *   npm run match-kegg
 */
import * as fs from "node:fs";
import * as path from "node:path";

import type { Strain, StrainsData } from "../src/types/strain";

const JSON_PATH = path.resolve(__dirname, "..", "public", "strains_data.json");
const OUT_PATH = path.resolve(__dirname, "..", "data", "kegg_matches.json");
const KEGG_LIST_URL = "https://rest.kegg.jp/list/genome";

interface KeggEntry {
  tnumber: string;       // e.g. "T00115"
  code: string;          // e.g. "lpl"
  full: string;          // raw name field
  normalized: string;    // lowercased, alnum-only
}

type Tier = "assembly" | "strain" | "species" | "genus" | "none";

interface Match {
  gcf: string;
  strainKey: string;     // "Genus species strainId"
  genus: string | null;
  species: string | null;
  strainId: string | null;
  tier: Tier;
  bestKeggCode: string | null;
  bestKeggName: string | null;
  bestKeggAssembly: string | null;
  candidates: { code: string; name: string; tnumber: string; assembly: string | null }[];
}

function normalize(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9]/g, "");
}

function strainIdVariants(strainId: string | null): string[] {
  if (!strainId) return [];
  const trimmed = strainId.trim();
  const noSpace = trimmed.replace(/\s+/g, "");
  const noPunct = trimmed.replace(/[\s_\-]+/g, "");
  return Array.from(new Set([trimmed, noSpace, noPunct].map((x) => x.toLowerCase())));
}

async function fetchKeggGenomeList(): Promise<KeggEntry[]> {
  const res = await fetch(KEGG_LIST_URL);
  if (!res.ok) throw new Error(`KEGG list/genome HTTP ${res.status}`);
  const text = await res.text();
  const out: KeggEntry[] = [];
  for (const line of text.split(/\r?\n/)) {
    if (!line.trim()) continue;
    // Format: "T00115\tlpl; Lactiplantibacillus plantarum WCFS1 (Lactobacillus plantarum WCFS1)"
    const tabIdx = line.indexOf("\t");
    if (tabIdx < 0) continue;
    const tnumber = line.slice(0, tabIdx).trim();
    const rest = line.slice(tabIdx + 1);
    const semi = rest.indexOf(";");
    if (semi < 0) continue;
    const code = rest.slice(0, semi).trim();
    const full = rest.slice(semi + 1).trim();
    out.push({ tnumber, code, full, normalized: normalize(full) });
  }
  return out;
}

function matchStrain(strain: Strain, kegg: KeggEntry[]): Match {
  const genus = strain.genus ?? "";
  const species = strain.species?.replace(/[*\s]+$/g, "") ?? "";
  const strainId = strain.strainId;
  const strainKey = `${genus} ${species} ${strainId ?? ""}`.trim();

  const genusN = normalize(genus);
  const speciesN = normalize(species);
  const strainVars = strainIdVariants(strainId).map(normalize).filter((v) => v.length >= 4);

  const speciesCandidates = kegg.filter(
    (e) => genusN.length > 3 && speciesN.length > 2 && e.normalized.includes(genusN + speciesN),
  );

  // Some species are renamed across taxonomy — also try species name alone if no genus+species hit
  const speciesAloneCandidates =
    speciesCandidates.length === 0 && speciesN.length > 4
      ? kegg.filter((e) => e.normalized.includes(speciesN))
      : [];

  const speciesPool = speciesCandidates.length > 0 ? speciesCandidates : speciesAloneCandidates;

  const candEntries = (pool: KeggEntry[]) =>
    pool.map((e) => ({ code: e.code, name: e.full, tnumber: e.tnumber, assembly: null }));

  // strain-level: any candidate containing one of our strain id variants
  if (strainVars.length > 0 && speciesPool.length > 0) {
    const strainHit = speciesPool.find((e) =>
      strainVars.some((v) => e.normalized.includes(v)),
    );
    if (strainHit) {
      return {
        gcf: strain.gcf,
        strainKey,
        genus,
        species,
        strainId,
        tier: "strain",
        bestKeggCode: strainHit.code,
        bestKeggName: strainHit.full,
        bestKeggAssembly: null,
        candidates: candEntries(speciesPool),
      };
    }
  }

  if (speciesPool.length > 0) {
    return {
      gcf: strain.gcf,
      strainKey,
      genus,
      species,
      strainId,
      tier: "species",
      bestKeggCode: speciesPool[0].code,
      bestKeggName: speciesPool[0].full,
      bestKeggAssembly: null,
      candidates: candEntries(speciesPool),
    };
  }

  // last resort: genus-only match
  if (genusN.length > 3) {
    const genusCandidates = kegg.filter((e) => e.normalized.startsWith(genusN));
    if (genusCandidates.length > 0) {
      return {
        gcf: strain.gcf,
        strainKey,
        genus,
        species,
        strainId,
        tier: "genus",
        bestKeggCode: null,
        bestKeggName: null,
        bestKeggAssembly: null,
        candidates: candEntries(genusCandidates.slice(0, 20)),
      };
    }
  }

  return {
    gcf: strain.gcf,
    strainKey,
    genus,
    species,
    strainId,
    tier: "none",
    bestKeggCode: null,
    bestKeggName: null,
    bestKeggAssembly: null,
    candidates: [],
  };
}

function gcfStem(acc: string | null): string | null {
  // GCF_000203855.3 / GCA_000203855.3 → "000203855.3"  (also tolerate w/o version)
  if (!acc) return null;
  const m = acc.match(/GC[AF]_(\d+\.\d+)/);
  return m ? m[1] : null;
}

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/** Batch fetch genome details (10 per /get call, throttled to ~3 req/s). */
async function fetchAssemblies(
  tnumbers: string[],
): Promise<Map<string, string | null>> {
  const result = new Map<string, string | null>();
  for (let i = 0; i < tnumbers.length; i += 10) {
    const chunk = tnumbers.slice(i, i + 10);
    const url = `https://rest.kegg.jp/get/${chunk.map((t) => `genome:${t}`).join("+")}`;
    const res = await fetch(url);
    if (!res.ok) {
      console.warn(`KEGG /get returned ${res.status} for chunk starting ${chunk[0]}`);
      for (const t of chunk) result.set(t, null);
      await sleep(400);
      continue;
    }
    const text = await res.text();
    // KEGG separates entries with "///" lines; split into per-entry blocks.
    const blocks = text.split(/\n\/\/\/\n?/).filter((b) => b.trim());
    for (const block of blocks) {
      const entryMatch = block.match(/^ENTRY\s+(T\d+)/m);
      if (!entryMatch) continue;
      const t = entryMatch[1];
      // "DATA_SOURCE GenBank (Assembly: GCA_000203855.3 ..."
      const asmMatch = block.match(/Assembly:\s*(GC[AF]_\d+\.\d+)/);
      result.set(t, asmMatch ? asmMatch[1] : null);
    }
    for (const t of chunk) if (!result.has(t)) result.set(t, null);
    await sleep(400);
  }
  return result;
}

async function main() {
  const data = JSON.parse(fs.readFileSync(JSON_PATH, "utf-8")) as StrainsData;
  console.log(`Loading KEGG genome list…`);
  const kegg = await fetchKeggGenomeList();
  console.log(`KEGG entries: ${kegg.length}`);

  const matches: Match[] = data.strains.map((s) => matchStrain(s, kegg));

  // === Pass 2: fetch assembly accession for every candidate, upgrade matches ===
  const uniqueTnums = Array.from(
    new Set(matches.flatMap((m) => m.candidates.map((c) => c.tnumber))),
  );
  console.log(`Fetching assembly accessions for ${uniqueTnums.length} candidate KEGG entries…`);
  const asmMap = await fetchAssemblies(uniqueTnums);
  console.log(`Done. ${[...asmMap.values()].filter(Boolean).length} have an Assembly accession.`);

  for (const m of matches) {
    for (const c of m.candidates) c.assembly = asmMap.get(c.tnumber) ?? null;

    const ourStem = gcfStem(m.gcf);
    if (!ourStem) continue;
    const asmHit = m.candidates.find((c) => gcfStem(c.assembly) === ourStem);
    if (asmHit) {
      m.tier = "assembly";
      m.bestKeggCode = asmHit.code;
      m.bestKeggName = asmHit.name;
      m.bestKeggAssembly = asmHit.assembly;
    }
  }

  // Group same-species duplicates within our 46 set
  const speciesGroups = new Map<string, Match[]>();
  for (const m of matches) {
    const key = `${m.genus ?? ""}__${m.species ?? ""}`.toLowerCase();
    const arr = speciesGroups.get(key) ?? [];
    arr.push(m);
    speciesGroups.set(key, arr);
  }

  const tierCount: Record<Tier, number> = { assembly: 0, strain: 0, species: 0, genus: 0, none: 0 };
  for (const m of matches) tierCount[m.tier] += 1;

  const intraSpeciesDuplicates = [...speciesGroups.values()].filter((g) => g.length > 1);
  const duplicateCount = intraSpeciesDuplicates.reduce((a, g) => a + g.length, 0);

  fs.mkdirSync(path.dirname(OUT_PATH), { recursive: true });
  fs.writeFileSync(
    OUT_PATH,
    JSON.stringify(
      {
        generatedAt: new Date().toISOString(),
        keggEntryCount: kegg.length,
        tierCount,
        intraSpeciesDuplicateGroups: intraSpeciesDuplicates.length,
        strainsInDuplicateGroups: duplicateCount,
        matches,
      },
      null,
      2,
    ),
    "utf-8",
  );

  console.log(`\n=== Match tier summary (${matches.length} strains) ===`);
  console.log(`assembly-level (GCF) : ${tierCount.assembly}`);
  console.log(`strain-name match    : ${tierCount.strain}`);
  console.log(`species-only         : ${tierCount.species}`);
  console.log(`genus-only           : ${tierCount.genus}`);
  console.log(`no match             : ${tierCount.none}`);

  console.log(`\n=== Same-species duplicates within our 46 ===`);
  console.log(`Groups       : ${intraSpeciesDuplicates.length}`);
  console.log(`Strains involved: ${duplicateCount}`);
  for (const g of intraSpeciesDuplicates) {
    const sp = `${g[0].genus} ${g[0].species}`;
    console.log(`  ${sp}: ${g.map((m) => m.strainId).join(", ")}`);
  }

  console.log(`\n=== Examples ===`);
  console.log(`-- assembly-level (exact GCF) --`);
  matches.filter((m) => m.tier === "assembly").forEach(printMatch);
  console.log(`-- strain-name match --`);
  matches.filter((m) => m.tier === "strain").forEach(printMatch);
  console.log(`-- species-only (first 5) --`);
  matches.filter((m) => m.tier === "species").slice(0, 5).forEach(printMatch);
  console.log(`-- no match --`);
  matches.filter((m) => m.tier === "none").forEach(printMatch);

  console.log(`\nWrote: ${OUT_PATH}`);
}

function printMatch(m: Match) {
  const cand = m.bestKeggCode
    ? `${m.bestKeggCode} (${m.bestKeggName})${m.bestKeggAssembly ? ` [${m.bestKeggAssembly}]` : ""}`
    : `${m.candidates.length} candidate(s)`;
  console.log(`  ${m.gcf}  ${m.strainKey}  →  ${cand}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

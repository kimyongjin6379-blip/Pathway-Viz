/**
 * Decide annotation source per strain and fetch KO lists from KEGG REST for the
 * strains that qualify. Strains left for KofamScan get no .kos.txt — annotate-all.sh
 * will pick them up via its existing idempotency check.
 *
 * Decision (option C):
 *   - tier=assembly  → KEGG (source: kegg-assembly)
 *   - tier=strain    → KEGG (source: kegg-strain)
 *   - tier=species, strain is alone in its species in our 46 → KEGG (source: kegg-species)
 *   - tier=species, strain is in a same-species duplicate group → SKIP (KofamScan)
 *   - tier=genus     → SKIP (KofamScan; not expected after typo fixes)
 *   - tier=none      → SKIP (KofamScan)
 *
 *   npm run fetch-kegg-ko
 */
import * as fs from "node:fs";
import * as path from "node:path";

import type { KoSource, Strain, StrainsData } from "../src/types/strain";

const PROJECT = path.resolve(__dirname, "..");
const STRAINS_JSON = path.join(PROJECT, "public", "strains_data.json");
const MATCHES_JSON = path.join(PROJECT, "data", "kegg_matches.json");
const KO_DIR = path.join(PROJECT, "data", "ko");

interface MatchRow {
  gcf: string;
  genus: string | null;
  species: string | null;
  strainId: string | null;
  tier: "assembly" | "strain" | "species" | "genus" | "none";
  bestKeggCode: string | null;
  bestKeggName: string | null;
  bestKeggAssembly: string | null;
}

interface MatchesFile {
  matches: MatchRow[];
}

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

function tierToSource(tier: MatchRow["tier"]): KoSource | null {
  switch (tier) {
    case "assembly": return "kegg-assembly";
    case "strain":   return "kegg-strain";
    case "species":  return "kegg-species";
    case "genus":    return "kegg-genus";
    default:         return null;
  }
}

async function fetchKoList(orgCode: string): Promise<string[]> {
  const url = `https://rest.kegg.jp/link/ko/${orgCode}`;
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`KEGG /link/ko/${orgCode} HTTP ${res.status}`);
  }
  const text = await res.text();
  const kos = new Set<string>();
  for (const line of text.split(/\r?\n/)) {
    const m = line.match(/\bko:(K\d+)\b/);
    if (m) kos.add(m[1]);
  }
  return [...kos].sort();
}

async function main() {
  const data = JSON.parse(fs.readFileSync(STRAINS_JSON, "utf-8")) as StrainsData;
  const matches = (JSON.parse(fs.readFileSync(MATCHES_JSON, "utf-8")) as MatchesFile).matches;
  fs.mkdirSync(KO_DIR, { recursive: true });

  // Index strains in our set by (genus, species) to detect duplicate groups.
  const speciesGroupSize = new Map<string, number>();
  for (const m of matches) {
    const key = `${(m.genus ?? "").toLowerCase()}|${(m.species ?? "").toLowerCase()}`;
    speciesGroupSize.set(key, (speciesGroupSize.get(key) ?? 0) + 1);
  }

  const matchByGcf = new Map(matches.map((m) => [m.gcf, m]));

  // Compute the *intended* annotation source for every strain based on match tier
  // and duplicate-group membership. This is the source of truth regardless of
  // whether a .kos.txt already exists on disk.
  const intendedByGcf = new Map<string, { source: KoSource; org: string | null }>();
  for (const s of data.strains) {
    const m = matchByGcf.get(s.gcf);
    if (!m) {
      intendedByGcf.set(s.gcf, { source: "kofamscan", org: null });
      continue;
    }
    const speciesKey = `${(m.genus ?? "").toLowerCase()}|${(m.species ?? "").toLowerCase()}`;
    const inDuplicateGroup = (speciesGroupSize.get(speciesKey) ?? 0) > 1;

    if (m.tier === "assembly" || m.tier === "strain") {
      intendedByGcf.set(s.gcf, { source: tierToSource(m.tier)!, org: m.bestKeggCode });
    } else if (m.tier === "species" && !inDuplicateGroup) {
      intendedByGcf.set(s.gcf, { source: "kegg-species", org: m.bestKeggCode });
    } else {
      intendedByGcf.set(s.gcf, { source: "kofamscan", org: null });
    }
  }

  // Decide which strains need a KEGG fetch *now*:
  //   intended source = KEGG-* AND no fresh .kos.txt yet (or empty file).
  const needFetch: Strain[] = [];
  const alreadyKegg: Strain[] = [];
  const kofamPending: Strain[] = [];
  const kofamDone: Strain[] = [];
  for (const s of data.strains) {
    const intended = intendedByGcf.get(s.gcf)!;
    const file = path.join(KO_DIR, `${s.gcf}.kos.txt`);
    const haveFile = fs.existsSync(file) && fs.statSync(file).size > 0;

    if (intended.source === "kofamscan") {
      (haveFile ? kofamDone : kofamPending).push(s);
    } else {
      (haveFile ? alreadyKegg : needFetch).push(s);
    }
  }

  console.log(`=== Plan ===`);
  console.log(`KEGG fetch (new)     : ${needFetch.length}`);
  console.log(`KEGG already on disk : ${alreadyKegg.length}`);
  console.log(`KofamScan already done: ${kofamDone.length}`);
  console.log(`KofamScan pending     : ${kofamPending.length}`);
  if (kofamDone.length > 0) {
    console.log(`\nKofamScan-done strains (reused from prior run):`);
    for (const s of kofamDone) console.log(`  ${s.gcf}  ${s.genus} ${s.species} ${s.strainId}`);
  }
  if (kofamPending.length > 0) {
    console.log(`\nKofamScan-pending strains:`);
    for (const s of kofamPending) console.log(`  ${s.gcf}  ${s.genus} ${s.species} ${s.strainId}`);
  }
  console.log();

  // Fetch from KEGG (throttled ~3 req/s)
  let ok = 0;
  let fail = 0;
  for (let i = 0; i < needFetch.length; i++) {
    const s = needFetch[i];
    const intended = intendedByGcf.get(s.gcf)!;
    const orgCode = intended.org!;
    const progress = `[${i + 1}/${needFetch.length}]`;
    try {
      const kos = await fetchKoList(orgCode);
      const out = path.join(KO_DIR, `${s.gcf}.kos.txt`);
      fs.writeFileSync(out, kos.join("\n") + "\n", "utf-8");
      console.log(`${progress} ${s.gcf}  ${orgCode}  →  ${kos.length} KOs`);
      ok += 1;
    } catch (err) {
      console.error(`${progress} ${s.gcf}  ${orgCode}  →  FAIL: ${err}`);
      fail += 1;
    }
    await sleep(400);
  }

  // Update strains_data.json with annotation source + status.
  for (const s of data.strains as Strain[]) {
    const intended = intendedByGcf.get(s.gcf)!;
    const file = path.join(KO_DIR, `${s.gcf}.kos.txt`);
    const haveFile = fs.existsSync(file) && fs.statSync(file).size > 0;

    if (haveFile) {
      const kos = fs
        .readFileSync(file, "utf-8")
        .split(/\r?\n/)
        .map((x) => x.trim())
        .filter((x) => /^K\d+$/.test(x));
      s.kos = [...new Set(kos)].sort();
      s.koAnnotationStatus = "done";
      s.koSource = intended.source;
      s.keggOrganismCode = intended.org;
    } else {
      s.kos = [];
      s.koAnnotationStatus = "pending";
      s.koSource = null;
      s.keggOrganismCode = null;
    }
  }
  data.generatedAt = new Date().toISOString();
  fs.writeFileSync(STRAINS_JSON, JSON.stringify(data, null, 2), "utf-8");

  console.log(`\n=== Summary ===`);
  console.log(`KEGG fetches OK   : ${ok}`);
  console.log(`KEGG fetches FAIL : ${fail}`);
  console.log(`KofamScan pending : ${kofamPending.length}`);
  console.log(`KofamScan reused  : ${kofamDone.length}`);
}

main().catch((err) => { console.error(err); process.exit(1); });

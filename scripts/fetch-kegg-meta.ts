/**
 * Collect every KO and compound that appears in our cached pathways and fetch
 * its human-readable metadata from KEGG REST (`/get/<db>:<id>` flat format,
 * batched 10 entries per call). Writes:
 *   public/kegg-meta/ko.json        { [koId]: { symbol, name, ec[], reactions[] } }
 *   public/kegg-meta/compound.json  { [cpdId]: { name, formula, mw } }
 *
 *   npm run fetch-kegg-meta
 */
import * as fs from "node:fs";
import * as path from "node:path";

import type { Pathway } from "../src/types/pathway";

const PATHWAYS_DIR = path.resolve(__dirname, "..", "public", "pathways");
const OUT_DIR = path.resolve(__dirname, "..", "public", "kegg-meta");
const KO_OUT = path.join(OUT_DIR, "ko.json");
const CPD_OUT = path.join(OUT_DIR, "compound.json");

interface KoMeta {
  symbol?: string;
  name: string;
  ec?: string[];
  reactions?: { id: string; desc: string }[];
}

interface CompoundMeta {
  name: string;        // first/primary name
  aliases?: string[];  // additional names
  formula?: string;
  mw?: number;         // molecular weight
}

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

function collectIds(): { kos: string[]; cpds: string[] } {
  const koSet = new Set<string>();
  const cpdSet = new Set<string>();
  const files = fs.readdirSync(PATHWAYS_DIR).filter((f) => f.endsWith(".json") && !f.startsWith("_"));
  for (const f of files) {
    const pw = JSON.parse(fs.readFileSync(path.join(PATHWAYS_DIR, f), "utf-8")) as Pathway;
    for (const n of pw.nodes) {
      if (n.type === "ortholog") n.kos?.forEach((k) => koSet.add(k));
      else if (n.type === "compound" && n.compound) cpdSet.add(n.compound);
    }
  }
  return { kos: [...koSet].sort(), cpds: [...cpdSet].sort() };
}

/**
 * Split a batched /get response into per-entry blocks. KEGG separates them with
 * a line containing only `///`.
 */
function splitEntries(text: string): string[] {
  return text.split(/\n\/\/\/\n?/).map((b) => b.trim()).filter((b) => b.length > 0);
}

/**
 * Parse one entry from the KEGG flat format into a section map.
 * Section names start in column 0; continuation lines are indented.
 */
function parseSections(block: string): Record<string, string[]> {
  const sections: Record<string, string[]> = {};
  let currentKey = "";
  for (const line of block.split(/\r?\n/)) {
    if (line.length === 0) continue;
    if (!line.startsWith(" ")) {
      const m = line.match(/^([A-Z_]+)\s*(.*)$/);
      if (!m) continue;
      currentKey = m[1];
      const value = m[2];
      (sections[currentKey] ??= []).push(value);
    } else if (currentKey) {
      sections[currentKey].push(line.trim());
    }
  }
  return sections;
}

function parseKo(block: string): { id: string; meta: KoMeta } | null {
  const sections = parseSections(block);
  const entry = sections.ENTRY?.[0]?.split(/\s+/)[0];
  if (!entry || !/^K\d+$/.test(entry)) return null;

  const symbol = sections.SYMBOL?.[0];
  // NAME line: "fructose-bisphosphate aldolase, class II [EC:4.1.2.13]"
  const nameLine = sections.NAME?.join(" ") ?? "";
  const ecMatch = nameLine.match(/\[EC:([^\]]+)\]/);
  const ec = ecMatch ? ecMatch[1].split(/\s+/) : undefined;
  const name = nameLine.replace(/\s*\[EC:[^\]]+\]\s*/g, "").trim();

  // REACTION section: each line is "Rxxxxx description"
  const reactions: { id: string; desc: string }[] = [];
  for (const line of sections.REACTION ?? []) {
    const m = line.match(/^(R\d+)\s+(.*)$/);
    if (m) reactions.push({ id: m[1], desc: m[2] });
  }

  return {
    id: entry,
    meta: {
      symbol,
      name,
      ...(ec && ec.length > 0 ? { ec } : {}),
      ...(reactions.length > 0 ? { reactions } : {}),
    },
  };
}

function parseCompound(block: string): { id: string; meta: CompoundMeta } | null {
  const sections = parseSections(block);
  const entry = sections.ENTRY?.[0]?.split(/\s+/)[0];
  if (!entry || !/^C\d+$/.test(entry)) return null;

  // NAME lines are semicolon-terminated synonyms.
  const allNames: string[] = [];
  for (const line of sections.NAME ?? []) {
    for (const part of line.split(";")) {
      const t = part.trim();
      if (t) allNames.push(t);
    }
  }
  const name = allNames[0] ?? entry;
  const aliases = allNames.slice(1);
  const formula = sections.FORMULA?.[0];
  const mwStr = sections.MOL_WEIGHT?.[0];
  const mw = mwStr ? Number(mwStr) : undefined;

  return {
    id: entry,
    meta: {
      name,
      ...(aliases.length > 0 ? { aliases } : {}),
      ...(formula ? { formula } : {}),
      ...(Number.isFinite(mw) ? { mw } : {}),
    },
  };
}

async function fetchBatch(db: "ko" | "cpd", ids: string[]): Promise<string> {
  const url = `https://rest.kegg.jp/get/${ids.map((id) => `${db}:${id}`).join("+")}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
  return res.text();
}

async function fetchAll<T>(db: "ko" | "cpd", ids: string[], parse: (block: string) => { id: string; meta: T } | null, label: string): Promise<Record<string, T>> {
  const out: Record<string, T> = {};
  const chunkSize = 10;
  const totalChunks = Math.ceil(ids.length / chunkSize);
  for (let i = 0; i < ids.length; i += chunkSize) {
    const chunk = ids.slice(i, i + chunkSize);
    const chunkN = Math.floor(i / chunkSize) + 1;
    try {
      const text = await fetchBatch(db, chunk);
      const blocks = splitEntries(text);
      for (const b of blocks) {
        const parsed = parse(b);
        if (parsed) out[parsed.id] = parsed.meta;
      }
      if (chunkN % 25 === 0 || chunkN === totalChunks) {
        console.log(`  ${label}  chunk ${chunkN}/${totalChunks}  parsed=${Object.keys(out).length}/${ids.length}`);
      }
    } catch (err) {
      console.warn(`  ${label}  chunk ${chunkN} failed: ${err}`);
    }
    await sleep(400);
  }
  return out;
}

async function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const { kos, cpds } = collectIds();
  console.log(`Unique KOs: ${kos.length}`);
  console.log(`Unique compounds: ${cpds.length}`);
  console.log();

  console.log(`Fetching KO entries…`);
  const koOut = await fetchAll<KoMeta>("ko", kos, parseKo, "ko");
  fs.writeFileSync(KO_OUT, JSON.stringify(koOut, null, 0), "utf-8");
  console.log(`Wrote ${Object.keys(koOut).length} KO entries → ${KO_OUT}`);

  console.log(`\nFetching compound entries…`);
  const cpdOut = await fetchAll<CompoundMeta>("cpd", cpds, parseCompound, "cpd");
  fs.writeFileSync(CPD_OUT, JSON.stringify(cpdOut, null, 0), "utf-8");
  console.log(`Wrote ${Object.keys(cpdOut).length} compound entries → ${CPD_OUT}`);
}

main().catch((err) => { console.error(err); process.exit(1); });

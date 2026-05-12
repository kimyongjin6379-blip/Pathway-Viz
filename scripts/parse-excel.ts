/**
 * Parse "신사업1팀 균주 리스트 (2024 ver.).xlsx" into strains_data.json.
 *
 * Output schema (see src/types/strain.ts):
 *   { generatedAt, sourceFile, totalRows, strainsWithGcf, strains: Strain[] }
 *
 * Phase 1: KO list field is initialized empty — populated later by the
 * KofamScan pipeline (Phase 1.5).
 *
 * Run from repo root:
 *   npm run parse
 */
import * as XLSX from "xlsx";
import * as fs from "node:fs";
import * as path from "node:path";

import type { Strain, StrainsData } from "../src/types/strain";

const SOURCE_FILE = path.resolve(
  __dirname,
  "..",
  "..",
  "신사업1팀 균주 리스트 (2024 ver.).xlsx",
);
const OUT_FILE = path.resolve(__dirname, "..", "public", "strains_data.json");

// Header is split across rows 5-7 of the sheet; real data starts at row 8 (0-indexed).
const DATA_START_ROW = 8;

const PEPTONE_COLUMNS = [
  { idx: 7, key: "SOY-1" },
  { idx: 8, key: "SOY-N+" },
  { idx: 9, key: "SOY-L_a" },
  { idx: 10, key: "SOY-P" },
  { idx: 11, key: "RICE-1" },
  { idx: 12, key: "WHEAT-1" },
  { idx: 13, key: "PEA-1" },
  { idx: 14, key: "SOY-L_b" },
  { idx: 15, key: "SOY-B" },
] as const;

const GCF_RE = /GCF_\d+\.\d+/;

// Taxonomy typos in the source Excel that block downstream KEGG/NCBI matching.
// Keyed by `<genus>|<species>` (lowercased, trimmed of trailing punctuation).
const TAXONOMY_FIXES: Record<string, { genus: string; species: string }> = {
  "streptomycers|clauverigerus": { genus: "Streptomyces", species: "clavuligerus" },
  "lactobacillus|heleveticus": { genus: "Lactobacillus", species: "helveticus" },
};

function cell(row: unknown[], idx: number): string | null {
  const v = row[idx];
  if (v === undefined || v === null) return null;
  const s = String(v).trim();
  return s.length === 0 ? null : s;
}

function num(row: unknown[], idx: number): number | null {
  const v = row[idx];
  if (v === undefined || v === null || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

function abbrevFromStrainId(id: string | null): string | null {
  if (!id) return null;
  // strip non-alphanumeric, keep digits suffix: "KCTC 3108" -> "KCTC3108"
  return id.replace(/\s+/g, "").replace(/[^\w]/g, "");
}

function main() {
  if (!fs.existsSync(SOURCE_FILE)) {
    console.error(`Excel not found: ${SOURCE_FILE}`);
    process.exit(1);
  }

  const wb = XLSX.readFile(SOURCE_FILE);
  const sheetName = wb.SheetNames[0];
  const sheet = wb.Sheets[sheetName];
  // blankrows: true preserves absolute row indices so DATA_START_ROW stays aligned with the sheet.
  const rows = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
    header: 1,
    blankrows: true,
    defval: null,
  });

  // Genus carries over down the column in the Excel — fill it forward.
  let lastGenus: string | null = null;

  const strains: Strain[] = [];
  let totalRows = 0;
  let skippedNoGcf = 0;

  for (let i = DATA_START_ROW; i < rows.length; i++) {
    const row = rows[i];
    if (!row || row.every((v) => v === null || v === "")) continue;

    const no = num(row, 0);
    const domain = cell(row, 1);
    let genus = cell(row, 2);
    const species = cell(row, 3);
    const strainId = cell(row, 4);

    if (genus) lastGenus = genus;
    else genus = lastGenus;

    // Skip rows that are clearly not data (no strain id and no species)
    if (!strainId && !species) continue;
    totalRows += 1;

    const gcfRaw = cell(row, 18);
    const gcfMatch = gcfRaw ? GCF_RE.exec(gcfRaw) : null;
    const gcf = gcfMatch ? gcfMatch[0] : null;

    if (!gcf) {
      skippedNoGcf += 1;
      continue;
    }

    const peptoneResults: Record<string, boolean> = {};
    for (const { idx, key } of PEPTONE_COLUMNS) {
      const v = cell(row, idx);
      peptoneResults[key] = v !== null && v.includes("●");
    }

    let finalGenus = genus;
    let finalSpecies = species;
    if (genus && species) {
      const fixKey = `${genus.toLowerCase()}|${species.replace(/[*\s]+$/g, "").toLowerCase()}`;
      const fix = TAXONOMY_FIXES[fixKey];
      if (fix) {
        finalGenus = fix.genus;
        finalSpecies = fix.species;
      }
    }

    strains.push({
      no,
      domain,
      genus: finalGenus,
      species: finalSpecies,
      strainId,
      abbrev: abbrevFromStrainId(strainId),
      gcf,
      temperature: cell(row, 5),
      medium: cell(row, 6),
      vendor: cell(row, 16),
      peptoneResults,
      kos: [],
      koAnnotationStatus: "pending",
      koSource: null,
      keggOrganismCode: null,
    });
  }

  const out: StrainsData = {
    generatedAt: new Date().toISOString(),
    sourceFile: path.basename(SOURCE_FILE),
    totalRows,
    strainsWithGcf: strains.length,
    skippedNoGcf,
    strains,
  };

  fs.mkdirSync(path.dirname(OUT_FILE), { recursive: true });
  fs.writeFileSync(OUT_FILE, JSON.stringify(out, null, 2), "utf-8");

  console.log(`Sheet: ${sheetName}`);
  console.log(`Total data rows scanned: ${totalRows}`);
  console.log(`Strains with GCF: ${strains.length}`);
  console.log(`Skipped (no GCF): ${skippedNoGcf}`);
  console.log(`Wrote: ${OUT_FILE}`);
}

main();

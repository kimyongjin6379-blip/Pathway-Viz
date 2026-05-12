/**
 * Merge KofamScan results into public/strains_data.json.
 *   reads:  data/ko/{GCF}.kos.txt        (one KO per line)
 *   writes: public/strains_data.json     (in place; updates `kos` and `koAnnotationStatus`)
 */
import * as fs from "node:fs";
import * as path from "node:path";

import type { Strain, StrainsData } from "../src/types/strain";

const JSON_PATH = path.resolve(__dirname, "..", "public", "strains_data.json");
const KO_DIR = path.resolve(__dirname, "..", "data", "ko");

function main() {
  const data = JSON.parse(fs.readFileSync(JSON_PATH, "utf-8")) as StrainsData;

  let updated = 0;
  let missing = 0;
  for (const s of data.strains as Strain[]) {
    const f = path.join(KO_DIR, `${s.gcf}.kos.txt`);
    if (!fs.existsSync(f)) {
      s.koAnnotationStatus = "pending";
      s.kos = [];
      missing += 1;
      continue;
    }
    const kos = fs
      .readFileSync(f, "utf-8")
      .split(/\r?\n/)
      .map((x) => x.trim())
      .filter((x) => /^K\d+$/.test(x));
    s.kos = Array.from(new Set(kos)).sort();
    s.koAnnotationStatus = s.kos.length > 0 ? "done" : "failed";
    updated += 1;
  }

  data.generatedAt = new Date().toISOString();
  fs.writeFileSync(JSON_PATH, JSON.stringify(data, null, 2), "utf-8");

  const koCounts = data.strains.map((s) => s.kos.length).filter((n) => n > 0);
  const avg = koCounts.length
    ? Math.round(koCounts.reduce((a, b) => a + b, 0) / koCounts.length)
    : 0;
  console.log(`Strains updated:    ${updated}`);
  console.log(`Strains missing KO: ${missing}`);
  console.log(`KO counts: min=${Math.min(...koCounts, 0)}  max=${Math.max(...koCounts, 0)}  avg=${avg}`);
}

main();

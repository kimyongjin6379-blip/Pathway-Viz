/**
 * Fetch KGML for a curated set of KEGG pathways, parse to a Cytoscape-friendly
 * JSON, and cache under public/pathways/. Also writes public/pathways/_index.json
 * listing all available pathways.
 *
 * KGML is small (~30-60KB per pathway) so the cache is tiny. KEGG REST is free
 * for non-commercial use; we throttle to <3 req/s.
 *
 *   npm run fetch-pathways
 */
import * as fs from "node:fs";
import * as path from "node:path";

const OUT_DIR = path.resolve(__dirname, "..", "public", "pathways");
const INDEX_PATH = path.join(OUT_DIR, "_index.json");

/** Curated pathway list. Pruned to ones meaningful for our LAB/Bacillus/Strep set. */
const PATHWAYS: { id: string; title: string; category: string }[] = [
  // Central carbon metabolism
  { id: "ko00010", title: "Glycolysis / Gluconeogenesis", category: "Central carbon" },
  { id: "ko00020", title: "Citrate cycle (TCA cycle)", category: "Central carbon" },
  { id: "ko00030", title: "Pentose phosphate pathway", category: "Central carbon" },
  { id: "ko00040", title: "Pentose and glucuronate interconversions", category: "Central carbon" },
  { id: "ko00051", title: "Fructose and mannose metabolism", category: "Central carbon" },
  { id: "ko00052", title: "Galactose metabolism", category: "Central carbon" },
  { id: "ko00500", title: "Starch and sucrose metabolism", category: "Central carbon" },
  { id: "ko00520", title: "Amino sugar and nucleotide sugar metabolism", category: "Central carbon" },
  { id: "ko00620", title: "Pyruvate metabolism", category: "Central carbon" },
  { id: "ko00630", title: "Glyoxylate and dicarboxylate metabolism", category: "Central carbon" },
  { id: "ko00640", title: "Propanoate metabolism", category: "Central carbon" },
  { id: "ko00650", title: "Butanoate metabolism", category: "Central carbon" },

  // Energy
  { id: "ko00190", title: "Oxidative phosphorylation", category: "Energy" },
  { id: "ko00910", title: "Nitrogen metabolism", category: "Energy" },
  { id: "ko00920", title: "Sulfur metabolism", category: "Energy" },

  // Amino acid metabolism
  { id: "ko00250", title: "Alanine, aspartate and glutamate metabolism", category: "Amino acid" },
  { id: "ko00260", title: "Glycine, serine and threonine metabolism", category: "Amino acid" },
  { id: "ko00270", title: "Cysteine and methionine metabolism", category: "Amino acid" },
  { id: "ko00280", title: "Valine, leucine and isoleucine degradation", category: "Amino acid" },
  { id: "ko00290", title: "Valine, leucine and isoleucine biosynthesis", category: "Amino acid" },
  { id: "ko00300", title: "Lysine biosynthesis", category: "Amino acid" },
  { id: "ko00310", title: "Lysine degradation", category: "Amino acid" },
  { id: "ko00220", title: "Arginine biosynthesis", category: "Amino acid" },
  { id: "ko00330", title: "Arginine and proline metabolism", category: "Amino acid" },
  { id: "ko00340", title: "Histidine metabolism", category: "Amino acid" },
  { id: "ko00350", title: "Tyrosine metabolism", category: "Amino acid" },
  { id: "ko00360", title: "Phenylalanine metabolism", category: "Amino acid" },
  { id: "ko00380", title: "Tryptophan metabolism", category: "Amino acid" },
  { id: "ko00400", title: "Phenylalanine, tyrosine and tryptophan biosynthesis", category: "Amino acid" },
  { id: "ko00410", title: "beta-Alanine metabolism", category: "Amino acid" },
  { id: "ko00473", title: "D-Amino acid metabolism", category: "Amino acid" },

  // Nucleotide
  { id: "ko00230", title: "Purine metabolism", category: "Nucleotide" },
  { id: "ko00240", title: "Pyrimidine metabolism", category: "Nucleotide" },

  // Lipid
  { id: "ko00061", title: "Fatty acid biosynthesis", category: "Lipid" },
  { id: "ko00071", title: "Fatty acid degradation", category: "Lipid" },
  { id: "ko00564", title: "Glycerophospholipid metabolism", category: "Lipid" },

  // Cofactors and vitamins
  { id: "ko00730", title: "Thiamine metabolism", category: "Cofactor / Vitamin" },
  { id: "ko00740", title: "Riboflavin metabolism", category: "Cofactor / Vitamin" },
  { id: "ko00750", title: "Vitamin B6 metabolism", category: "Cofactor / Vitamin" },
  { id: "ko00760", title: "Nicotinate and nicotinamide metabolism", category: "Cofactor / Vitamin" },
  { id: "ko00770", title: "Pantothenate and CoA biosynthesis", category: "Cofactor / Vitamin" },
  { id: "ko00780", title: "Biotin metabolism", category: "Cofactor / Vitamin" },
  { id: "ko00790", title: "Folate biosynthesis", category: "Cofactor / Vitamin" },
  { id: "ko00860", title: "Porphyrin metabolism", category: "Cofactor / Vitamin" },
  { id: "ko00130", title: "Ubiquinone and other terpenoid-quinone biosynthesis", category: "Cofactor / Vitamin" },

  // Glycan biosynthesis (cell wall)
  { id: "ko00550", title: "Peptidoglycan biosynthesis", category: "Glycan / Cell wall" },
  { id: "ko00540", title: "Lipopolysaccharide biosynthesis", category: "Glycan / Cell wall" },

  // Secondary metabolites — interesting for Streptomyces/Bacillus
  { id: "ko00521", title: "Streptomycin biosynthesis", category: "Secondary metabolite" },
  { id: "ko00524", title: "Neomycin, kanamycin and gentamicin biosynthesis", category: "Secondary metabolite" },
  { id: "ko00525", title: "Acarbose and validamycin biosynthesis", category: "Secondary metabolite" },
  { id: "ko01051", title: "Biosynthesis of ansamycins", category: "Secondary metabolite" },
  { id: "ko01053", title: "Biosynthesis of siderophore group nonribosomal peptides", category: "Secondary metabolite" },
  { id: "ko01055", title: "Biosynthesis of vancomycin group antibiotics", category: "Secondary metabolite" },
];

interface ParsedPathway {
  id: string;
  title: string;
  category: string;
  image?: string;
  // Cytoscape elements
  nodes: PathwayNode[];
  edges: PathwayEdge[];
  // Bounding box from KGML coordinates
  bbox: { minX: number; minY: number; maxX: number; maxY: number };
  // Indexing for quick lookup
  koToEntries: Record<string, string[]>; // KO id → entry node ids that contain it
}

interface PathwayNode {
  id: string;
  type: "ortholog" | "compound" | "map";
  label: string;
  kos?: string[];        // for ortholog nodes: list of KO ids
  compound?: string;     // for compound nodes: C-id
  x: number;
  y: number;
  w: number;
  h: number;
  bgcolor?: string;
  shape?: string;
}

interface PathwayEdge {
  id: string;
  source: string;
  target: string;
  reactionId?: string;
  reactionType?: "reversible" | "irreversible";
}

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

// Lightweight KGML parser. KGML is well-structured and tiny — regex is fine.
function parseKgml(xml: string, id: string, title: string, category: string): ParsedPathway {
  const imageMatch = xml.match(/image="([^"]+)"/);

  // Extract entries with their graphics block.
  const entryRe = /<entry\s+([^>]*)>([\s\S]*?)<\/entry>/g;
  const attrRe = /(\w+)="([^"]*)"/g;
  const graphicsRe = /<graphics\s+([^/]*?)\/>/;

  const nodes: PathwayNode[] = [];
  const entryIdToNodeId = new Map<string, string>();
  const entryReactions = new Map<string, string[]>(); // entry id → reaction id list
  const koToEntries: Record<string, string[]> = {};

  let m: RegExpExecArray | null;
  while ((m = entryRe.exec(xml))) {
    const attrs: Record<string, string> = {};
    let a: RegExpExecArray | null;
    while ((a = attrRe.exec(m[1]))) attrs[a[1]] = a[2];

    const entryId = attrs.id;
    const type = attrs.type;
    if (type !== "ortholog" && type !== "compound" && type !== "map") continue;

    const g = graphicsRe.exec(m[2]);
    if (!g) continue;
    const gAttrs: Record<string, string> = {};
    let ga: RegExpExecArray | null;
    const gAttrRe = /(\w+)="([^"]*)"/g;
    while ((ga = gAttrRe.exec(g[1]))) gAttrs[ga[1]] = ga[2];

    const x = Number(gAttrs.x);
    const y = Number(gAttrs.y);
    const w = Number(gAttrs.width);
    const h = Number(gAttrs.height);
    if (!Number.isFinite(x) || !Number.isFinite(y)) continue;

    const nodeId = `n${entryId}`;
    entryIdToNodeId.set(entryId, nodeId);

    if (attrs.reaction) {
      entryReactions.set(
        entryId,
        attrs.reaction.split(/\s+/).map((r) => r.replace(/^rn:/, "")),
      );
    }

    if (type === "ortholog") {
      const kos = attrs.name
        .split(/\s+/)
        .filter((n) => n.startsWith("ko:"))
        .map((n) => n.slice(3));
      for (const k of kos) (koToEntries[k] ??= []).push(nodeId);
      nodes.push({
        id: nodeId,
        type: "ortholog",
        label: gAttrs.name ?? kos[0] ?? "",
        kos,
        x,
        y,
        w,
        h,
        bgcolor: gAttrs.bgcolor,
        shape: gAttrs.type,
      });
    } else if (type === "compound") {
      const cpd = attrs.name.replace(/^cpd:/, "").split(/\s+/)[0];
      nodes.push({
        id: nodeId,
        type: "compound",
        label: gAttrs.name ?? cpd,
        compound: cpd,
        x,
        y,
        w,
        h,
        bgcolor: gAttrs.bgcolor,
        shape: gAttrs.type,
      });
    } else {
      // map link — keep as light reference node
      nodes.push({
        id: nodeId,
        type: "map",
        label: gAttrs.name ?? attrs.name,
        x,
        y,
        w,
        h,
        bgcolor: gAttrs.bgcolor,
        shape: gAttrs.type,
      });
    }
  }

  // Build edges from <reaction> blocks: substrate → enzyme, enzyme → product.
  const reactionRe = /<reaction\s+([^>]*)>([\s\S]*?)<\/reaction>/g;
  const edges: PathwayEdge[] = [];
  let eIdx = 0;
  while ((m = reactionRe.exec(xml))) {
    const rAttrs: Record<string, string> = {};
    let ra: RegExpExecArray | null;
    const rAttrRe = /(\w+)="([^"]*)"/g;
    while ((ra = rAttrRe.exec(m[1]))) rAttrs[ra[1]] = ra[2];

    const enzymeNodeId = entryIdToNodeId.get(rAttrs.id);
    if (!enzymeNodeId) continue;
    const rxnType = rAttrs.type === "irreversible" ? "irreversible" : "reversible";

    const partRe = /<(substrate|product)\s+id="([^"]+)"\s+name="([^"]+)"\s*\/>/g;
    let p: RegExpExecArray | null;
    while ((p = partRe.exec(m[2]))) {
      const kind = p[1] as "substrate" | "product";
      const cpdNodeId = entryIdToNodeId.get(p[2]);
      if (!cpdNodeId) continue;
      const [src, tgt] = kind === "substrate" ? [cpdNodeId, enzymeNodeId] : [enzymeNodeId, cpdNodeId];
      edges.push({
        id: `e${eIdx++}`,
        source: src,
        target: tgt,
        reactionId: rAttrs.name,
        reactionType: rxnType,
      });
    }
  }

  // Bounding box for the scene
  const minX = Math.min(...nodes.map((n) => n.x - n.w / 2), 0);
  const minY = Math.min(...nodes.map((n) => n.y - n.h / 2), 0);
  const maxX = Math.max(...nodes.map((n) => n.x + n.w / 2), 0);
  const maxY = Math.max(...nodes.map((n) => n.y + n.h / 2), 0);

  return {
    id,
    title,
    category,
    image: imageMatch?.[1],
    nodes,
    edges,
    bbox: { minX, minY, maxX, maxY },
    koToEntries,
  };
}

async function fetchOne(p: typeof PATHWAYS[number]): Promise<{ ok: boolean; pathway?: ParsedPathway; bytes?: number; err?: string }> {
  const url = `https://rest.kegg.jp/get/${p.id}/kgml`;
  try {
    const res = await fetch(url);
    if (!res.ok) return { ok: false, err: `HTTP ${res.status}` };
    const xml = await res.text();
    const pathway = parseKgml(xml, p.id, p.title, p.category);
    return { ok: true, pathway, bytes: xml.length };
  } catch (err) {
    return { ok: false, err: String(err) };
  }
}

async function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const index: { id: string; title: string; category: string; nodeCount: number; edgeCount: number; koCount: number }[] = [];

  for (let i = 0; i < PATHWAYS.length; i++) {
    const p = PATHWAYS[i];
    const outFile = path.join(OUT_DIR, `${p.id}.json`);
    const progress = `[${i + 1}/${PATHWAYS.length}]`;
    const r = await fetchOne(p);
    if (!r.ok || !r.pathway) {
      console.error(`${progress} ${p.id}  FAIL: ${r.err}`);
    } else {
      const pw = r.pathway;
      fs.writeFileSync(outFile, JSON.stringify(pw, null, 2), "utf-8");
      const koCount = Object.keys(pw.koToEntries).length;
      console.log(
        `${progress} ${p.id}  ${p.title}  →  ${pw.nodes.length} nodes, ${pw.edges.length} edges, ${koCount} KOs`,
      );
      index.push({
        id: pw.id,
        title: pw.title,
        category: pw.category,
        nodeCount: pw.nodes.length,
        edgeCount: pw.edges.length,
        koCount,
      });
    }
    await sleep(400);
  }

  fs.writeFileSync(INDEX_PATH, JSON.stringify({ generatedAt: new Date().toISOString(), pathways: index }, null, 2), "utf-8");
  console.log(`\nWrote index → ${INDEX_PATH}  (${index.length} pathways)`);
}

main().catch((err) => { console.error(err); process.exit(1); });

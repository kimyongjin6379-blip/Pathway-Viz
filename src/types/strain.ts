export type KoAnnotationStatus = "pending" | "running" | "done" | "failed";

// Where the KO list came from. KEGG sources note the match tier; KofamScan is
// our local annotation pipeline.
export type KoSource =
  | "kegg-assembly"   // KEGG entry's Assembly accession matched our GCF
  | "kegg-strain"     // KEGG entry's strain id text matched our strain id
  | "kegg-species"    // KEGG species reference (different strain of same species)
  | "kegg-genus"      // last-resort genus-only fallback
  | "kofamscan"
  | null;

export interface Strain {
  no: number | null;
  domain: string | null;
  genus: string | null;
  species: string | null;
  strainId: string | null;
  abbrev: string | null;
  gcf: string;
  temperature: string | null;
  medium: string | null;
  vendor: string | null;
  peptoneResults: Record<string, boolean>;
  kos: string[];
  koAnnotationStatus: KoAnnotationStatus;
  koSource: KoSource;
  keggOrganismCode: string | null;
}

export interface StrainsData {
  generatedAt: string;
  sourceFile: string;
  totalRows: number;
  strainsWithGcf: number;
  skippedNoGcf: number;
  strains: Strain[];
}

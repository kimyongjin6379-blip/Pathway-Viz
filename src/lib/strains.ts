import "server-only";

import strainsJson from "../../public/strains_data.json";
import type { StrainsData } from "@/types/strain";

// Importing the JSON at build time avoids depending on process.cwd(), which can
// drift when npm is invoked from a parent workspace via `--prefix`.
export function loadStrainsData(): StrainsData {
  return strainsJson as StrainsData;
}

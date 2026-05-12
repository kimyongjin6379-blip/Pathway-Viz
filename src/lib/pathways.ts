import "server-only";

import pathwayIndex from "../../public/pathways/_index.json";
import type { PathwayIndex } from "@/types/pathway";

export function loadPathwayIndex(): PathwayIndex {
  return pathwayIndex as PathwayIndex;
}

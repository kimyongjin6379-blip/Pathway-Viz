import { loadStrainsData } from "@/lib/strains";
import { loadPathwayIndex } from "@/lib/pathways";
import { PathwayApp } from "@/components/PathwayApp";

export default function Page() {
  const data = loadStrainsData();
  const pathwayIdx = loadPathwayIndex();
  return <PathwayApp data={data} pathwayIndex={pathwayIdx.pathways} />;
}

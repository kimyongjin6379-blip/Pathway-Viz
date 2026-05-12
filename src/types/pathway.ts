export interface PathwayNode {
  id: string;
  type: "ortholog" | "compound" | "map";
  label: string;
  kos?: string[];
  compound?: string;
  x: number;
  y: number;
  w: number;
  h: number;
  bgcolor?: string;
  shape?: string;
}

export interface PathwayEdge {
  id: string;
  source: string;
  target: string;
  reactionId?: string;
  reactionType?: "reversible" | "irreversible";
}

export interface Pathway {
  id: string;
  title: string;
  category: string;
  image?: string;
  nodes: PathwayNode[];
  edges: PathwayEdge[];
  bbox: { minX: number; minY: number; maxX: number; maxY: number };
  koToEntries: Record<string, string[]>;
}

export interface PathwayIndexEntry {
  id: string;
  title: string;
  category: string;
  nodeCount: number;
  edgeCount: number;
  koCount: number;
}

export interface PathwayIndex {
  generatedAt: string;
  pathways: PathwayIndexEntry[];
}

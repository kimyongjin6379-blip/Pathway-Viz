export interface KoMeta {
  symbol?: string;
  name: string;
  ec?: string[];
  reactions?: { id: string; desc: string }[];
}

export interface CompoundMeta {
  name: string;
  aliases?: string[];
  formula?: string;
  mw?: number;
}

export interface KeggMeta {
  ko: Record<string, KoMeta>;
  compound: Record<string, CompoundMeta>;
}

"use client";
import type { KoMeta, CompoundMeta } from "@/types/kegg-meta";

// Cached lazy loaders. Each meta JSON is fetched at most once per session.
let koPromise: Promise<Record<string, KoMeta>> | null = null;
let cpdPromise: Promise<Record<string, CompoundMeta>> | null = null;

export function loadKoMeta(): Promise<Record<string, KoMeta>> {
  if (!koPromise) {
    koPromise = fetch("/kegg-meta/ko.json").then((r) => r.json());
  }
  return koPromise;
}

export function loadCompoundMeta(): Promise<Record<string, CompoundMeta>> {
  if (!cpdPromise) {
    cpdPromise = fetch("/kegg-meta/compound.json").then((r) => r.json());
  }
  return cpdPromise;
}

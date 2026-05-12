"use client";
import { useEffect, useRef } from "react";
import cytoscape, { type Core, type ElementDefinition } from "cytoscape";
import type { Pathway, PathwayNode } from "@/types/pathway";

interface Props {
  pathway: Pathway;
  aKos: Set<string>;
  bKos: Set<string>;
  onNodeClick?: (node: PathwayNode | null) => void;
}

type Membership = "shared" | "onlyA" | "onlyB" | "absent" | "neither";

function classify(node: PathwayNode, aKos: Set<string>, bKos: Set<string>): Membership {
  if (node.type !== "ortholog") return "neither";
  if (!node.kos || node.kos.length === 0) return "absent";
  // A node is "present" in a strain if ANY of its candidate KOs is annotated.
  const inA = node.kos.some((k) => aKos.has(k));
  const inB = node.kos.some((k) => bKos.has(k));
  if (inA && inB) return "shared";
  if (inA) return "onlyA";
  if (inB) return "onlyB";
  return "absent";
}

const MEMBERSHIP_STYLE: Record<Membership, { bg: string; border: string; text: string }> = {
  shared:  { bg: "#a78bfa", border: "#7c3aed", text: "#1e1b4b" }, // violet
  onlyA:   { bg: "#fb7185", border: "#e11d48", text: "#4c0519" }, // rose
  onlyB:   { bg: "#38bdf8", border: "#0284c7", text: "#082f49" }, // sky
  absent:  { bg: "#52525b", border: "#71717a", text: "#d4d4d8" }, // visible zinc
  neither: { bg: "#3f3f46", border: "#52525b", text: "#a1a1aa" },
};

export function CytoscapeGraph({ pathway, aKos, bKos, onNodeClick }: Props) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const cyRef = useRef<Core | null>(null);
  const onNodeClickRef = useRef(onNodeClick);
  onNodeClickRef.current = onNodeClick;

  // Build / rebuild graph when pathway changes.
  useEffect(() => {
    if (!containerRef.current) return;

    const elements: ElementDefinition[] = [];

    for (const n of pathway.nodes) {
      const membership = classify(n, aKos, bKos);
      const style = MEMBERSHIP_STYLE[membership];
      elements.push({
        group: "nodes",
        data: {
          id: n.id,
          label: n.type === "compound" ? "" : n.label,
          type: n.type,
          membership,
          bg: style.bg,
          border: style.border,
          text: style.text,
          kos: n.kos ?? [],
        },
        position: { x: n.x, y: n.y },
      });
    }
    for (const e of pathway.edges) {
      elements.push({
        group: "edges",
        data: {
          id: e.id,
          source: e.source,
          target: e.target,
          reversible: e.reactionType === "reversible",
        },
      });
    }

    if (cyRef.current) {
      cyRef.current.destroy();
      cyRef.current = null;
    }

    const cy = cytoscape({
      container: containerRef.current,
      elements,
      layout: { name: "preset" },
      wheelSensitivity: 0.2,
      style: [
        {
          selector: 'node[type = "ortholog"]',
          style: {
            "background-color": "data(bg)",
            "border-color": "data(border)",
            "border-width": 1.5,
            shape: "round-rectangle",
            label: "data(label)",
            color: "data(text)",
            "font-size": 9,
            "font-family": "ui-sans-serif, system-ui, sans-serif",
            "text-valign": "center",
            "text-halign": "center",
            "text-max-width": "60",
            "text-wrap": "ellipsis",
            width: 48,
            height: 18,
          },
        },
        {
          selector: 'node[type = "compound"]',
          style: {
            "background-color": "#52525b",
            "border-color": "#71717a",
            "border-width": 1,
            shape: "ellipse",
            width: 8,
            height: 8,
            label: "",
          },
        },
        {
          selector: 'node[type = "map"]',
          style: {
            "background-color": "#1f2937",
            "border-color": "#374151",
            "border-width": 1,
            shape: "round-rectangle",
            label: "data(label)",
            color: "#9ca3af",
            "font-size": 8,
            "text-valign": "center",
            "text-halign": "center",
            width: 48,
            height: 18,
            "background-opacity": 0.4,
          },
        },
        {
          selector: 'node[membership = "shared"]',
          style: { "z-index": 3, "border-width": 2 },
        },
        {
          selector: 'node[membership = "onlyA"], node[membership = "onlyB"]',
          style: { "z-index": 4, "border-width": 2.5 },
        },
        {
          selector: 'node[membership = "absent"]',
          style: { opacity: 0.55 },
        },
        {
          selector: "edge",
          style: {
            "line-color": "#3f3f46",
            "target-arrow-color": "#3f3f46",
            "target-arrow-shape": "triangle",
            "arrow-scale": 0.6,
            width: 1,
            "curve-style": "bezier",
            opacity: 0.65,
          },
        },
        {
          selector: "edge[reversible]",
          style: {
            "source-arrow-color": "#3f3f46",
            "source-arrow-shape": "triangle",
          },
        },
        {
          selector: "node:selected",
          style: {
            "border-color": "#fde047",
            "border-width": 3,
          },
        },
      ],
    });

    // Tooltip via title attribute mirroring KO info
    cy.nodes('[type = "ortholog"]').forEach((n) => {
      const kos: string[] = n.data("kos") ?? [];
      n.data("title", `${n.data("label")}\n${kos.join(" ")}`);
    });

    cyRef.current = cy;
    // Dev-only: expose for browser-console debugging / preview-driven verification.
    if (process.env.NODE_ENV !== "production") {
      (window as unknown as { __cy?: Core }).__cy = cy;
    }

    // Click handler: emit selected node up; clicking on background clears.
    cy.on("tap", "node", (evt) => {
      const id = evt.target.id();
      const node = pathway.nodes.find((n) => n.id === id);
      if (node && (node.type === "ortholog" || node.type === "compound" || node.type === "map")) {
        onNodeClickRef.current?.(node);
      }
    });
    cy.on("tap", (evt) => {
      if (evt.target === cy) onNodeClickRef.current?.(null);
    });

    // Run fit after layout settles + container has measured.
    let destroyed = false;
    const fit = () => {
      if (destroyed || cy.destroyed()) return;
      cy.resize();
      cy.fit(undefined, 30);
    };
    const rafId = requestAnimationFrame(fit);

    // Keep graph fitted when the container size changes (sidebar collapse, window resize, etc.).
    const ro = new ResizeObserver(fit);
    ro.observe(containerRef.current);

    return () => {
      destroyed = true;
      cancelAnimationFrame(rafId);
      ro.disconnect();
      cy.destroy();
      cyRef.current = null;
    };
  }, [pathway]);

  // Recolor in place when strain selection changes (no full rebuild).
  useEffect(() => {
    const cy = cyRef.current;
    if (!cy) return;
    cy.batch(() => {
      cy.nodes('[type = "ortholog"]').forEach((n) => {
        const node = pathway.nodes.find((x) => x.id === n.id());
        if (!node) return;
        const membership = classify(node, aKos, bKos);
        const style = MEMBERSHIP_STYLE[membership];
        n.data("membership", membership);
        n.data("bg", style.bg);
        n.data("border", style.border);
        n.data("text", style.text);
      });
    });
  }, [aKos, bKos, pathway]);

  return (
    <div
      ref={containerRef}
      className="h-full w-full"
      style={{ background: "#09090b" }}
    />
  );
}

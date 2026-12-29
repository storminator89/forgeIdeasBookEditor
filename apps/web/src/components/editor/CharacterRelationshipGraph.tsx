"use client";

import { useRef, useCallback, useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import { useI18n } from "@/components/locale-provider";
import { getRelationTypeInfo, RELATION_TYPES } from "./CharacterRelationModal";

// Dynamic import to avoid SSR issues with canvas
const ForceGraph2D = dynamic(() => import("react-force-graph-2d"), {
  ssr: false,
  loading: () => (
    <div className="flex items-center justify-center h-full">
      <div className="text-muted-foreground">…</div>
    </div>
  ),
});

type Character = {
  id: string;
  name: string;
  role: string;
  imageUrl: string | null;
};

type RelationFrom = {
  id: string;
  relationType: string;
  description: string | null;
  relatedCharacter: Character;
};

type CharacterWithRelations = Character & {
  relationsFrom?: RelationFrom[];
};

type GraphNode = {
  id: string;
  name: string;
  role: string;
  imageUrl: string | null;
  val: number;
  color: string;
};

type GraphLink = {
  source: string;
  target: string;
  relationType: string;
  description: string | null;
  color: string;
};

type GraphData = {
  nodes: GraphNode[];
  links: GraphLink[];
};

type Props = {
  characters: CharacterWithRelations[];
  onNodeClick: (characterId: string) => void;
  className?: string;
};

const ROLE_COLORS: Record<string, string> = {
  protagonist: "#22c55e", // green
  antagonist: "#ef4444", // red
  supporting: "#3b82f6", // blue
  minor: "#9ca3af", // gray
};

const RELATION_COLORS: Record<string, string> = {
  family: "#22c55e", // green
  friend: "#3b82f6", // blue
  enemy: "#ef4444", // red
  romantic: "#ec4899", // pink
  colleague: "#6b7280", // gray
  rival: "#f97316", // orange
  mentor: "#eab308", // yellow
};

function tooltip(text: string) {
  const span = document.createElement("span");
  span.textContent = text;
  return span.innerHTML;
}

export default function CharacterRelationshipGraph({ characters, onNodeClick, className = "" }: Props) {
  const { t } = useI18n();
  const tr = (de: string, en: string) => t({ de, en });
  const roles: Record<string, string> = {
    protagonist: "Protagonist",
    antagonist: "Antagonist",
    supporting: tr("Nebenrolle", "Supporting"),
    minor: tr("Kleine Rolle", "Minor"),
  };
  const containerRef = useRef<HTMLDivElement>(null);
  const fgRef = useRef<any>(null);
  const tunedGraph = useRef<unknown>(null);
  const [portraits, setPortraits] = useState<Map<string, HTMLImageElement>>(new Map());
  useEffect(() => {
    let cancelled = false;
    const loaded = new Map<string, HTMLImageElement>();
    Promise.all(
      characters.map(async (character) => {
        if (!character.imageUrl || !/^\/(?:atelier|api\/uploads)\//.test(character.imageUrl)) return;
        const image = new Image();
        image.src = character.imageUrl;
        try {
          await image.decode();
          loaded.set(character.id, image);
        } catch {}
      }),
    ).then(() => {
      if (!cancelled) setPortraits(loaded);
    });
    return () => {
      cancelled = true;
    };
  }, [characters]);
  const [dimensions, setDimensions] = useState({ width: 800, height: 500 });

  // Update dimensions on resize
  useEffect(() => {
    const updateDimensions = () => {
      if (containerRef.current) {
        setDimensions({
          width: containerRef.current.clientWidth,
          height: containerRef.current.clientHeight,
        });
      }
    };

    updateDimensions();
    const observer = new ResizeObserver(updateDimensions);
    if (containerRef.current) observer.observe(containerRef.current);
    return () => observer.disconnect();
  }, []);

  // Transform characters into graph data
  const graphData: GraphData = useMemo(
    () => ({
      nodes: characters.map((char) => ({
        id: char.id,
        name: char.name,
        role: char.role,
        imageUrl: char.imageUrl,
        val:
          char.role === "protagonist"
            ? 3
            : char.role === "antagonist"
              ? 2.5
              : char.role === "supporting"
                ? 2
                : 1.5,
        color: ROLE_COLORS[char.role] || ROLE_COLORS.minor,
      })),
      links: (characters || []).flatMap((char) =>
        (char.relationsFrom || [])
          .map((rel) => ({
            source: char.id,
            target: rel.relatedCharacter?.id,
            relationType: rel.relationType,
            description: rel.description,
            color: RELATION_COLORS[rel.relationType] || RELATION_COLORS.colleague,
          }))
          .filter((link) => link.source && link.target),
      ),
    }),
    [characters],
  );

  // Custom node rendering
  const nodeCanvasObject = useCallback(
    (node: any, ctx: CanvasRenderingContext2D, globalScale: number) => {
      const label = node.name || "";
      const fontSize = 14 / globalScale;
      const val = node.val || 1;
      const nodeRadius = Math.sqrt(val) * 8;
      const x = node.x || 0;
      const y = node.y || 0;

      // Draw node circle
      ctx.beginPath();
      ctx.arc(x, y, nodeRadius, 0, 2 * Math.PI, false);
      ctx.fillStyle = node.color || "#9ca3af";
      ctx.fill();

      const image = portraits.get(node.id);
      if (image) {
        ctx.save();
        ctx.clip();
        const side = Math.min(image.naturalWidth, image.naturalHeight);
        ctx.drawImage(
          image,
          (image.naturalWidth - side) / 2,
          (image.naturalHeight - side) * 0.12,
          side,
          side,
          x - nodeRadius,
          y - nodeRadius,
          nodeRadius * 2,
          nodeRadius * 2,
        );
        ctx.restore();
      }
      // Draw border
      ctx.strokeStyle = image ? node.color : "#ffffff";
      ctx.lineWidth = 2 / globalScale;
      ctx.stroke();

      // Draw initial letter
      ctx.font = `bold ${fontSize * 1.5}px Sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = "#ffffff";
      if (!image) ctx.fillText(label.charAt(0).toUpperCase(), x, y);

      // Draw label below
      ctx.font = `600 ${fontSize}px "DM Sans", sans-serif`;
      ctx.fillStyle = getComputedStyle(ctx.canvas).color;
      ctx.fillText(label, x, y + nodeRadius + fontSize);
    },
    [portraits],
  );

  // Custom link rendering
  const linkCanvasObject = useCallback(
    (link: any, ctx: CanvasRenderingContext2D, globalScale: number) => {
      const start = link.source;
      const end = link.target;

      if (typeof start !== "object" || typeof end !== "object") return;
      if (!("x" in start) || !("y" in start) || !("x" in end) || !("y" in end)) return;

      const sx = start.x as number;
      const sy = start.y as number;
      const ex = end.x as number;
      const ey = end.y as number;

      // Draw link line
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(ex, ey);
      ctx.strokeStyle = link.color || "#6b7280";
      ctx.lineWidth = 2 / globalScale;
      ctx.stroke();

      // Draw arrow
      const angle = Math.atan2(ey - sy, ex - sx);
      const endVal = (end as any).val || 1;
      const endRadius = Math.sqrt(endVal) * 8;
      const arrowLength = 8 / globalScale;
      const arrowX = ex - Math.cos(angle) * (endRadius + 5);
      const arrowY = ey - Math.sin(angle) * (endRadius + 5);

      ctx.beginPath();
      ctx.moveTo(arrowX, arrowY);
      ctx.lineTo(
        arrowX - arrowLength * Math.cos(angle - Math.PI / 6),
        arrowY - arrowLength * Math.sin(angle - Math.PI / 6),
      );
      ctx.lineTo(
        arrowX - arrowLength * Math.cos(angle + Math.PI / 6),
        arrowY - arrowLength * Math.sin(angle + Math.PI / 6),
      );
      ctx.closePath();
      ctx.fillStyle = link.color || "#6b7280";
      ctx.fill();
    },
    [],
  );

  const handleNodeClick = useCallback(
    (node: any) => {
      if (node && node.id) {
        onNodeClick(node.id);
      }
    },
    [onNodeClick],
  );

  const fit = useCallback(() => {
    const graph = fgRef.current;
    if (!graph) return;
    graph.zoomToFit(360, Math.min(100, dimensions.width * 0.22));
  }, [dimensions.width]);
  const isPositioned = useRef(false);
  useEffect(() => {
    isPositioned.current = false;
  }, [characters, dimensions]);

  if (characters.length === 0) {
    return (
      <div className={`flex items-center justify-center ${className}`}>
        <div className="text-center text-muted-foreground">
          <p>{tr("Keine Charaktere vorhanden.", "No characters yet.")}</p>
        </div>
      </div>
    );
  }

  return (
    <div ref={containerRef} className={`character-web relative ${className}`}>
      <ForceGraph2D
        ref={fgRef}
        graphData={graphData}
        onEngineStop={() => {
          const graph = fgRef.current;
          if (graph && tunedGraph.current !== graph) {
            tunedGraph.current = graph;
            graph.d3Force("link")?.distance(65);
            graph.d3Force("charge")?.strength(-180);
            graph.d3ReheatSimulation();
            return;
          }
          if (!isPositioned.current) {
            isPositioned.current = true;
            fit();
          }
        }}
        maxZoom={4}
        minZoom={0.25}
        warmupTicks={55}
        width={dimensions.width}
        height={dimensions.height}
        nodeCanvasObject={nodeCanvasObject}
        nodePointerAreaPaint={(node: any, color, ctx) => {
          const nodeRadius = Math.sqrt(node.val) * 8;
          ctx.beginPath();
          ctx.arc(node.x, node.y, nodeRadius + 5, 0, 2 * Math.PI, false);
          ctx.fillStyle = color;
          ctx.fill();
        }}
        linkCanvasObject={linkCanvasObject}
        onNodeClick={handleNodeClick}
        nodeLabel={(node: any) => tooltip(`${node.name} (${roles[node.role] || node.role})`)}
        linkLabel={(link: any) => {
          const info = getRelationTypeInfo(link.relationType);
          return tooltip(`${tr(info.label, info.en)}${link.description ? `: ${link.description}` : ""}`);
        }}
        backgroundColor="transparent"
        cooldownTicks={25}
        d3AlphaDecay={0.02}
        d3VelocityDecay={0.3}
        enableNodeDrag={true}
        enableZoomInteraction={true}
        enablePanInteraction={true}
      />

      {/* Legend */}
      <div className="absolute bottom-4 left-4 bg-card/90 backdrop-blur-sm border rounded-lg p-3 shadow-lg">
        <details>
          <summary className="text-xs font-medium cursor-pointer">{tr("Legende", "Legend")}</summary>
          <div className="space-y-1.5 mt-3">
            {Object.entries(roles).map(([role, label]) => (
              <div key={role} className="flex items-center gap-2 text-xs">
                <span className="w-3 h-3 rounded-full" style={{ background: ROLE_COLORS[role] }} />
                {label}
              </div>
            ))}
          </div>
          <div className="border-t mt-2 pt-2 space-y-1">
            <p className="text-xs font-medium">{tr("Beziehungen", "Relationships")}</p>
            <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-xs">
              {RELATION_TYPES.map((type) => (
                <div key={type.value} className="flex items-center gap-1">
                  <span className="w-4 h-0.5" style={{ background: RELATION_COLORS[type.value] }} />
                  {tr(type.label, type.en)}
                </div>
              ))}
            </div>
          </div>
        </details>
      </div>

      <button type="button" className="graph-recenter" onClick={fit}>
        {tr("Zentrieren", "Recenter")}
      </button>
    </div>
  );
}

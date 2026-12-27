import prisma from "@bucherstellung/db";
import { z } from "zod";
import { readBody, respond } from "@/lib/server/api";
import { manuscriptText } from "@/lib/text-statistics";

type SearchResult = {
  type: "chapter" | "character" | "plotpoint" | "worldelement";
  id: string;
  title: string;
  matchField: string;
  context: string;
  orderIndex?: number;
};

export async function POST(
  request: Request,
  { params }: { params: Promise<{ bookId: string }> },
) {
  return respond(async () => {
    const { bookId } = await params;
    const { query } = await readBody(
      request,
      z.object({ query: z.string().trim().toLowerCase() }),
    );
    const results: SearchResult[] = [];
    let total = 0;
    if (query.length < 2) return { query, results, total };

    function match(
      item: Omit<SearchResult, "matchField" | "context">,
      fields: Record<string, string | null>,
    ) {
      for (const [matchField, value] of Object.entries(fields)) {
        if (!value) continue;
        const text = value.replace(/\s+/g, " ").trim();
        const index = text.toLowerCase().indexOf(query);
        if (index < 0) continue;
        total++;
        if (results.length < 50) {
          const start = Math.max(0, index - 40);
          const end = index + query.length + 60;
          const context =
            (start ? "…" : "") +
            text.slice(start, end) +
            (end < text.length ? "…" : "");
          results.push({ ...item, matchField, context });
        }
        return;
      }
    }

    const where = { bookId };
    const [chapters, characters, plots, world] = await Promise.all([
      prisma.chapter.findMany({
        where,
        orderBy: { orderIndex: "asc" },
        select: {
          id: true,
          title: true,
          content: true,
          notes: true,
          summary: true,
          orderIndex: true,
        },
      }),
      prisma.character.findMany({
        where,
        orderBy: { name: "asc" },
        select: { id: true, name: true, description: true, backstory: true },
      }),
      prisma.plotPoint.findMany({
        where,
        orderBy: { orderIndex: "asc" },
        select: { id: true, title: true, description: true, orderIndex: true },
      }),
      prisma.worldElement.findMany({
        where,
        orderBy: { name: "asc" },
        select: { id: true, name: true, description: true },
      }),
    ]);
    for (const { id, title, content, summary, notes, orderIndex } of chapters) {
      match(
        { type: "chapter", id, title, orderIndex },
        {
          Titel: title,
          Inhalt: manuscriptText(content),
          Zusammenfassung: summary,
          Notizen: notes,
        },
      );
    }
    for (const { id, name, description, backstory } of characters) {
      match(
        { type: "character", id, title: name },
        { Name: name, Beschreibung: description, Hintergrund: backstory },
      );
    }
    for (const { id, title, description, orderIndex } of plots) {
      match(
        { type: "plotpoint", id, title, orderIndex },
        { Titel: title, Beschreibung: description },
      );
    }
    for (const { id, name, description } of world) {
      match(
        { type: "worldelement", id, title: name },
        { Name: name, Beschreibung: description },
      );
    }
    return { query, results, total };
  });
}

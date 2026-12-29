import { z } from "zod";

// Use the same schema for the API contract and for local validation. Only
// OpenAI models known to support strict output receive response_format.
export function outputFormat(endpoint: string, model: string, name: string, schema: z.ZodObject) {
  if (
    new URL(endpoint).hostname !== "api.openai.com" ||
    !/^(?:gpt-4o(?:-mini)?(?:$|-20)|gpt-4\.1(?:$|-)|gpt-[56](?:$|[.-])|o3(?:$|-)|o4-mini(?:$|-))/i.test(
      model,
    ) ||
    model === "gpt-4o-2024-05-13" ||
    /-chat(?:-|$)/i.test(model)
  )
    return {};
  const definition = z.toJSONSchema(schema, { target: "draft-7" });
  delete definition.$schema;
  return {
    response_format: { type: "json_schema", json_schema: { name, strict: true, schema: definition } },
  };
}

export const profileSchema = z.object({
  name: z.string(),
  role: z.enum(["protagonist", "antagonist", "supporting", "minor"]),
  description: z.string(),
  personality: z.string(),
  backstory: z.string(),
  appearance: z.string(),
  motivation: z.string(),
  arc: z.string(),
});
export const plotSchema = z.object({
  title: z.string(),
  type: z.enum(["hook", "rising_action", "climax", "falling_action", "resolution", "subplot", "event"]),
  description: z.string(),
});
export const worldSchema = z.object({
  name: z.string(),
  type: z.enum(["location", "item", "concept", "organization", "magic_system", "technology"]),
  description: z.string(),
});
export const conceptSchema = z.object({
  book: z.object({
    title: z.string(),
    description: z.string(),
    genre: z.string(),
    targetAudience: z.string(),
    writingStyle: z.string(),
  }),
  characters: z.array(profileSchema),
  plotPoints: z.array(plotSchema),
  worldElements: z.array(worldSchema),
  chapterOutline: z.array(z.object({ title: z.string(), summary: z.string() })),
});
export const questionsSchema = z.object({
  questions: z.array(
    z.object({
      id: z.string(),
      question: z.string(),
      type: z.enum(["text", "select"]),
      options: z.array(z.string()),
    }),
  ),
});

export const continuitySchema = z.object({
  summary: z.string(),
  issues: z.array(
    z.object({
      type: z.enum(["character", "timeline", "object", "location", "plot", "other"]),
      severity: z.enum(["warning", "error"]),
      title: z.string(),
      description: z.string(),
      suggestion: z.string(),
      chapters: z.array(z.number()),
      evidence: z.array(z.object({ chapter: z.number(), quote: z.string() })),
    }),
  ),
});

export const workshopSchemas = {
  "scene-planning": z.object({
    chapterArc: z.string(),
    tensionCurve: z.enum(["rising", "falling", "wave", "constant"]),
    scenes: z.array(
      z.object({
        title: z.string(),
        type: z.enum(["opening", "rising", "confrontation", "resolution", "transition", "cliffhanger"]),
        description: z.string(),
        characters: z.array(z.string()),
        emotion: z.string(),
        goal: z.string(),
        estimatedLength: z.enum(["short", "medium", "long"]),
      }),
    ),
  }),
  "alternative-scenes": z.object({
    variants: z.array(
      z.object({
        title: z.string(),
        approach: z.string(),
        content: z.string(),
        tone: z.string(),
        consequences: z.string(),
        pros: z.array(z.string()),
        cons: z.array(z.string()),
      }),
    ),
  }),
  cliffhanger: z.object({
    cliffhangers: z.array(
      z.object({
        title: z.string(),
        style: z.enum(["suspense", "emotional", "mystery", "action", "revelation"]),
        text: z.string(),
        setup: z.string(),
        hook: z.string(),
        intensity: z.enum(["low", "medium", "high"]),
      }),
    ),
  }),
  "what-if": z.object({
    scenario: z.string(),
    immediateEffects: z.array(z.string()),
    characterImpact: z.array(z.object({ character: z.string(), impact: z.string() })),
    plotConsequences: z.array(
      z.object({ event: z.string(), probability: z.enum(["high", "medium", "low"]) }),
    ),
    newConflicts: z.array(z.string()),
    storyDirection: z.string(),
    scenarioText: z.string(),
    recommendation: z.string(),
  }),
};
export type WorkshopOutput<K extends keyof typeof workshopSchemas> = z.infer<
  (typeof workshopSchemas)[K]
>;

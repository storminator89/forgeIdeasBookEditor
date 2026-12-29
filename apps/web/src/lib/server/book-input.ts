import { z } from "zod";
import { speechVoices } from "../ai/model-catalog";

const name = z.string().trim().min(1);
const text = z.string().nullish();
export const ids = z.array(name).refine((values) => new Set(values).size === values.length);

export const bookInput = z.object({
  title: name,
  author: text,
  description: text,
  genre: text,
  targetAudience: text,
  writingStyle: text,
  language: name.optional(),
  coverUrl: text,
  hideCoverText: z.boolean().optional(),
});

export const characterInput = z.object({
  name,
  role: name.optional(),
  description: text,
  personality: text,
  backstory: text,
  appearance: text,
  motivation: text,
  arc: text,
  notes: text,
  imageUrl: text,
  voiceProfile: z
    .object({
      voice: z.string().refine((voice) => speechVoices("").includes(voice)),
      speed: z.number().min(0.5).max(2),
      instructions: z.string().max(900),
    })
    .strict()
    .nullish(),
  relations: z
    .array(
      z.object({
        relatedCharacterId: name,
        relationType: name,
        description: text,
      }),
    )
    .optional(),
});

export const worldInput = z.object({
  name,
  type: name.optional(),
  description: text,
  imageUrl: text,
});

export const plotInput = z.object({
  title: name,
  type: name.optional(),
  description: text,
  characterIds: ids.optional(),
});

export const chapterInput = z.object({
  title: z.string().optional(),
  content: z.string().optional(),
  summary: text,
  notes: text,
  status: z.enum(["draft", "in_progress", "review", "completed"]).optional(),
  characterIds: ids.optional(),
  plotPointIds: ids.optional(),
});

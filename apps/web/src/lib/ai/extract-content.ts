// Only user-visible answer fields belong in a manuscript.
export function extractAIContent(data: unknown): string | null {
  if (!data || typeof data !== "object") return null;
  let answer: unknown;
  if ("output" in data && Array.isArray(data.output)) {
    if (!("status" in data) || data.status !== "completed" || ("error" in data && data.error))
      return null;
    const parts: string[] = [];
    for (const item of data.output) {
      // Responses may contain reasoning items, intermediate progress messages,
      // tools and refusals. None of those should become part of a chapter.
      if (
        item?.type !== "message" ||
        item.role !== "assistant" ||
        (item.phase && item.phase !== "final_answer") ||
        !Array.isArray(item.content)
      )
        continue;
      if (item.status && item.status !== "completed") return null;
      for (const part of item.content) {
        if (part?.type === "refusal") return null;
        if (part?.type === "output_text" && typeof part.text === "string") parts.push(part.text);
      }
    }
    answer = parts.join("");
  } else if ("choices" in data && Array.isArray(data.choices)) {
    const choice = data.choices[0];
    const content = typeof choice?.message === "string" ? choice.message : choice?.message?.content;
    answer = typeof content === "string" && content.trim() ? content : choice?.text;
  }
  if (typeof answer !== "string") return null;
  return answer.replace(/<think(?:ing)?>[\s\S]*?(?:<\/think(?:ing)?>|$)/gi, "").trim() || null;
}

/**
 * Extract JSON from an AI response that may contain markdown code fences or extra text.
 */
export function extractJSON<T>(content: string): T | null {
  // Try direct parse first
  try {
    return JSON.parse(content) as T;
  } catch {
    // Ignore
  }

  // Try extracting from markdown code fences
  const codeBlockMatch = content.match(/```(?:json)?\s*([\s\S]*?)```/);
  if (codeBlockMatch) {
    try {
      return JSON.parse(codeBlockMatch[1].trim()) as T;
    } catch {
      // Ignore
    }
  }

  // Try finding the first { ... } block
  const jsonMatch = content.match(/\{[\s\S]*\}/);
  if (jsonMatch) {
    try {
      return JSON.parse(jsonMatch[0]) as T;
    } catch {
      // Ignore
    }
  }

  return null;
}

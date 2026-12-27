// Only user-visible answer fields belong in a manuscript.
export function extractAIContent(data: unknown): string | null {
  if (!data || typeof data !== "object" || !("choices" in data) || !Array.isArray(data.choices)) return null;
  const choice = data.choices[0];
  const content = typeof choice?.message === "string" ? choice.message : choice?.message?.content;
  const answer = typeof content === "string" && content.trim() ? content : choice?.text;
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

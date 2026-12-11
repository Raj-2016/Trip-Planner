/** Pull the first JSON object out of a model reply (handles ```json fences and stray text). */
export function extractJson<T>(text: string): T {
  const cleaned = text.replace(/```(?:json)?/gi, "").trim();
  const start = cleaned.indexOf("{");
  const end = cleaned.lastIndexOf("}");
  if (start === -1 || end === -1 || end < start) {
    throw new Error("The AI reply did not contain JSON.");
  }
  return JSON.parse(cleaned.slice(start, end + 1)) as T;
}

import { extractJson } from "./json";

/**
 * Swappable AI layer. Set LLM_PROVIDER to "anthropic" or "openai".
 * Uses plain fetch so there are no SDK dependencies to keep updated.
 */

export function llmConfigError(): string | null {
  const provider = (process.env.LLM_PROVIDER || "anthropic").toLowerCase();
  if (provider === "openai") {
    if (!process.env.OPENAI_API_KEY) return "OPENAI_API_KEY is not set.";
    if (!process.env.OPENAI_MODEL) return "OPENAI_MODEL is not set.";
    return null;
  }
  if (provider === "anthropic") {
    if (!process.env.ANTHROPIC_API_KEY) return "ANTHROPIC_API_KEY is not set.";
    return null;
  }
  return `LLM_PROVIDER "${provider}" is not supported. Use "anthropic" or "openai".`;
}

/**
 * Ask for JSON and parse it. If the reply can't be read, ask once more and say what was wrong.
 */
export async function completeJson<T>(system: string, user: string, maxTokens = 4000): Promise<T> {
  let lastError = "";
  for (let attempt = 0; attempt < 2; attempt++) {
    const prompt =
      attempt === 0
        ? user
        : `${user}\n\nYour previous reply could not be used (${lastError}). Reply again with ONLY valid JSON in the exact shape requested, keeping text fields short.`;
    try {
      const reply = await complete(system, prompt, attempt === 0 ? maxTokens : Math.round(maxTokens * 1.5));
      return extractJson<T>(reply);
    } catch (e) {
      lastError = e instanceof Error ? e.message : String(e);
      // API/auth errors won't fix themselves on a retry
      if (/API error (400|401|403|404)/.test(lastError)) throw e;
    }
  }
  throw new Error(`The AI's reply couldn't be read after a retry: ${lastError}`);
}

export async function complete(system: string, user: string, maxTokens = 4000): Promise<string> {
  const provider = (process.env.LLM_PROVIDER || "anthropic").toLowerCase();
  return provider === "openai" ? openai(system, user) : anthropic(system, user, maxTokens);
}

async function anthropic(system: string, user: string, maxTokens: number): Promise<string> {
  // Claude answers through a "respond" tool, so the reply arrives as a parsed JSON object
  // instead of free text that might contain a stray comma or quote.
  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-api-key": process.env.ANTHROPIC_API_KEY as string,
      "anthropic-version": "2023-06-01",
    },
    body: JSON.stringify({
      model: process.env.ANTHROPIC_MODEL || "claude-sonnet-5-5",
      max_tokens: maxTokens,
      system: `${system}\nAlways give your answer by calling the "respond" tool with the JSON object as its input.`,
      messages: [{ role: "user", content: user }],
      tools: [
        {
          name: "respond",
          description: "Return your answer as the JSON object described in the instructions.",
          input_schema: { type: "object", additionalProperties: true },
        },
      ],
      // Some models refuse a forced tool, so let Claude choose and tell it to use "respond".
      tool_choice: { type: "auto" },
    }),
  });
  if (!res.ok) throw new Error(`Anthropic API error ${res.status}: ${(await res.text()).slice(0, 300)}`);
  const data = (await res.json()) as {
    content?: { type: string; text?: string; input?: unknown }[];
    stop_reason?: string;
  };
  if (data.stop_reason === "max_tokens") throw new Error("The AI's answer was cut off (too long).");
  const tool = (data.content || []).find((c) => c.type === "tool_use");
  if (tool && tool.input && typeof tool.input === "object") {
    // Claude sometimes wraps the answer in one field, e.g. {"json": "{...}"} or {"answer": {...}}: unwrap it.
    const input = tool.input as Record<string, unknown>;
    const keys = Object.keys(input);
    if (keys.length === 1) {
      const inner = input[keys[0]];
      if (typeof inner === "string" && inner.trim().startsWith("{")) return inner;
      if (inner && typeof inner === "object" && !Array.isArray(inner)) return JSON.stringify(inner);
    }
    return JSON.stringify(input);
  }
  return (data.content || []).filter((c) => c.type === "text").map((c) => c.text || "").join("");
}

async function openai(system: string, user: string): Promise<string> {
  const res = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      authorization: `Bearer ${process.env.OPENAI_API_KEY}`,
    },
    body: JSON.stringify({
      model: process.env.OPENAI_MODEL,
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: system },
        { role: "user", content: user },
      ],
    }),
  });
  if (!res.ok) throw new Error(`OpenAI API error ${res.status}: ${(await res.text()).slice(0, 300)}`);
  const data = (await res.json()) as { choices?: { message?: { content?: string } }[] };
  return data.choices?.[0]?.message?.content || "";
}

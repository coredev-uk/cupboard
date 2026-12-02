import { z } from "zod";
import type { Config } from "../env.ts";

export class AiError extends Error {
  constructor(
    message: string,
    readonly status = 502,
  ) {
    super(message);
  }
}

export interface Citation {
  url: string;
  title: string;
  content: string;
}

export interface WebSearch {
  /** Exa's per-request price is fixed and low; native provider search costs more. */
  engine: "exa";
  maxResults: number;
  includeDomains?: string[];
  excludeDomains?: string[];
}

export interface AskOptions<T extends z.ZodType> {
  /** Names the response format; letters, digits, underscores. */
  name: string;
  schema: T;
  system: string;
  user: string;
  web?: WebSearch;
  /** Pictures sent with the user message (a receipt photo). */
  images?: { mime: string; data: Uint8Array }[];
  /**
   * Writing that is followed rather than read once (a recipe): the recipe model, thinking it over
   * before answering. Everything else is extraction and planning, quick and reasoning-free.
   */
  thorough?: boolean;
  /** Answer tokens, plus the reasoning for thorough calls. */
  maxTokens?: number;
}

export interface AskResult<T> {
  value: T;
  citations: Citation[];
}

export interface Ai {
  model: string;
  ask<T extends z.ZodType>(options: AskOptions<T>): Promise<AskResult<z.infer<T>>>;
  /**
   * Speech to text. `format` is the container (m4a, webm, ogg, wav, mp3, aac); `prompt` names
   * words the recording is likely to hold, so they're spelt right.
   */
  transcribe(audio: Uint8Array, format: string, prompt: string): Promise<string>;
}

/**
 * OpenRouter's structured outputs want a strict JSON Schema: every object closed and every
 * property required (optional values are expressed as nullable). Anthropic models reject numeric
 * and length constraints, so those are dropped here and enforced by the Zod parse instead.
 */
const UNSUPPORTED = [
  "minimum",
  "maximum",
  "exclusiveMinimum",
  "exclusiveMaximum",
  "multipleOf",
  "minLength",
  "maxLength",
  "minItems",
  "maxItems",
  "pattern",
];

export function strictJsonSchema(schema: z.ZodType): Record<string, unknown> {
  const json = z.toJSONSchema(schema, { target: "draft-7", io: "output" }) as Record<
    string,
    unknown
  >;
  delete json.$schema;
  const visit = (node: unknown): void => {
    if (Array.isArray(node)) {
      node.forEach(visit);
      return;
    }
    if (!node || typeof node !== "object") return;
    const record = node as Record<string, unknown>;
    for (const key of UNSUPPORTED) delete record[key];
    if (record.type === "object" && record.properties) {
      record.additionalProperties = false;
      record.required = Object.keys(record.properties as object);
    }
    Object.values(record).forEach(visit);
  };
  visit(json);
  return json;
}

interface ChatResponse {
  choices?: {
    message?: {
      content?: string | null;
      annotations?: {
        type: string;
        url_citation?: { url: string; title?: string; content?: string };
      }[];
    };
    finish_reason?: string;
  }[];
  error?: { message?: string };
}

export function createOpenRouter(config: Config["openRouter"]): Ai {
  return {
    model: config.model,
    async ask({ name, schema, system, user, web, images, thorough = false, maxTokens = 4000 }) {
      if (!config.apiKey) {
        throw new AiError("OPENROUTER_API_KEY is not set, so Cupboard can't reach the AI.", 503);
      }
      const userContent = images?.length
        ? [
            { type: "text", text: user },
            ...images.map(({ mime, data }) => ({
              type: "image_url",
              image_url: { url: `data:${mime};base64,${Buffer.from(data).toString("base64")}` },
            })),
          ]
        : user;
      const body: Record<string, unknown> = {
        model: thorough ? config.recipeModel : config.model,
        messages: [
          { role: "system", content: system },
          { role: "user", content: userContent },
        ],
        max_tokens: maxTokens,
        response_format: {
          type: "json_schema",
          json_schema: { name, strict: true, schema: strictJsonSchema(schema) },
        },
        // Only route to providers that honour the schema.
        provider: { require_parameters: true },
        // Haiku 5.5 reasons by default, and its reasoning tokens count against max_tokens: a short
        // structured answer would be cut off. Extraction and planning calls don't gain from it;
        // a recipe does, as a check that quantities, timings and steps agree.
        reasoning: thorough ? { effort: "low" } : { enabled: false },
      };
      if (web) {
        body.plugins = [
          {
            id: "web",
            engine: web.engine,
            max_results: web.maxResults,
            ...(web.includeDomains ? { include_domains: web.includeDomains } : {}),
            ...(web.excludeDomains ? { exclude_domains: web.excludeDomains } : {}),
          },
        ];
      }

      let response: Response;
      try {
        response = await fetch(`${config.baseUrl}/chat/completions`, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${config.apiKey}`,
            "Content-Type": "application/json",
            "X-Title": "Cupboard",
          },
          body: JSON.stringify(body),
          signal: AbortSignal.timeout(90_000),
        });
      } catch (error) {
        throw new AiError(`Couldn't reach OpenRouter: ${(error as Error).message}`);
      }
      const data = (await response.json().catch(() => ({}))) as ChatResponse;
      if (!response.ok) {
        const reason = data.error?.message ?? response.statusText;
        throw new AiError(`OpenRouter refused the request (${response.status}): ${reason}`);
      }
      const message = data.choices?.[0]?.message;
      const content = message?.content;
      if (!content) throw new AiError("The AI returned an empty answer.");

      let parsed: unknown;
      try {
        // Some providers wrap the JSON in a code fence despite the schema.
        parsed = JSON.parse(content.replace(/^```(?:json)?\s*|\s*```$/g, ""));
      } catch {
        throw new AiError("The AI's answer wasn't valid JSON.");
      }
      const result = schema.safeParse(parsed);
      if (!result.success) {
        throw new AiError(`The AI's answer didn't fit the expected shape: ${result.error.message}`);
      }
      const citations = (message?.annotations ?? [])
        .filter((annotation) => annotation.type === "url_citation" && annotation.url_citation)
        .map((annotation) => ({
          url: annotation.url_citation!.url,
          title: annotation.url_citation!.title ?? "",
          content: annotation.url_citation!.content ?? "",
        }));
      if (web && citations.length === 0) {
        // Web answers are only trusted for cited URLs, so this one will be discarded.
        console.warn(`${name}: the web search returned no citations`);
      }
      return { value: result.data, citations };
    },

    async transcribe(audio, format, prompt) {
      if (!config.apiKey) {
        throw new AiError("OPENROUTER_API_KEY is not set, so Cupboard can't transcribe.", 503);
      }
      let response: Response;
      try {
        response = await fetch(`${config.baseUrl}/audio/transcriptions`, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${config.apiKey}`,
            "Content-Type": "application/json",
            "X-Title": "Cupboard",
          },
          body: JSON.stringify({
            model: config.transcribeModel,
            input_audio: { data: Buffer.from(audio).toString("base64"), format },
            language: "en",
            prompt,
          }),
          signal: AbortSignal.timeout(60_000),
        });
      } catch (error) {
        throw new AiError(`Couldn't reach OpenRouter: ${(error as Error).message}`);
      }
      const data = (await response.json().catch(() => ({}))) as {
        text?: string;
        error?: { message?: string };
      };
      if (!response.ok) {
        const reason = data.error?.message ?? response.statusText;
        throw new AiError(`OpenRouter couldn't transcribe that (${response.status}): ${reason}`);
      }
      return (data.text ?? "").trim();
    },
  };
}

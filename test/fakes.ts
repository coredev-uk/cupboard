// In-process stand-ins for OpenRouter and Mealie: the tests use them directly, and
// test/dev-server.ts runs the real app on them for working on the web app without credentials.
import type { z } from "zod";
import type { Ai, AskOptions, AskResult, Citation } from "../server/ai/openrouter.ts";
import type { Mealie, RecipeSummary, SchemaRecipe } from "../server/mealie.ts";

export type Handler = (options: AskOptions<z.ZodType>) => { value: unknown; citations?: Citation[] };

/**
 * Answers each structured call by its response-format name and every recording with
 * `transcript`; records every call.
 */
export function fakeAi(
  handlers: Record<string, Handler>,
  transcript = "",
): Ai & { calls: AskOptions<z.ZodType>[]; transcribed: { format: string; prompt: string }[] } {
  const calls: AskOptions<z.ZodType>[] = [];
  const transcribed: { format: string; prompt: string }[] = [];
  return {
    model: "fake/model",
    calls,
    transcribed,
    async ask<T extends z.ZodType>(options: AskOptions<T>): Promise<AskResult<z.infer<T>>> {
      calls.push(options);
      const handler = handlers[options.name];
      if (!handler) throw new Error(`fakeAi: no handler for ${options.name}`);
      const { value, citations = [] } = handler(options);
      // The real client validates the same way.
      return { value: options.schema.parse(value), citations };
    },
    async transcribe(_audio, format, prompt) {
      transcribed.push({ format, prompt });
      return transcript;
    },
  };
}

export function fakeMealie(recipes: RecipeSummary[] = []): Mealie & {
  created: SchemaRecipe[];
  imported: string[];
  failImport: boolean;
} {
  const fake = {
    created: [] as SchemaRecipe[],
    imported: [] as string[],
    failImport: false,
    async listRecipes() {
      return recipes;
    },
    async getRecipe(slug: string) {
      const recipe = recipes.find((candidate) => candidate.slug === slug);
      if (!recipe) throw new Error(`no recipe ${slug}`);
      return { name: recipe.name, slug, ingredients: ["400g chicken thighs", "200g basmati rice"] };
    },
    async importUrl(url: string) {
      if (fake.failImport) throw new Error("scrape failed");
      fake.imported.push(url);
      return `imported-${fake.imported.length}`;
    },
    async createRecipe(recipe: SchemaRecipe) {
      fake.created.push(recipe);
      return recipe.name.toLowerCase().replace(/\W+/g, "-");
    },
    async markMade() {},
    async recipeUrl(slug: string) {
      return `https://mealie.example/g/home/r/${slug}`;
    },
  };
  return fake;
}

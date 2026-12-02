// In-process stand-ins for OpenRouter and Mealie: the tests use them directly, and
// test/dev-server.ts runs the real app on them for working on the web app without credentials.
import type { z } from "zod";
import type { Ai, AskOptions, AskResult, Citation } from "../server/ai/openrouter.ts";
import type { Mealie, RecipeSummary, WrittenRecipe } from "../server/mealie.ts";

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
  created: WrittenRecipe[];
  imported: string[];
  failImport: boolean;
  /** The meal planner: plan entry id → recipe slug and day. */
  plan: Map<string, { slug: string; date: string }>;
  made: string[];
} {
  let nextPlanId = 1;
  const fake = {
    created: [] as WrittenRecipe[],
    imported: [] as string[],
    failImport: false,
    plan: new Map<string, { slug: string; date: string }>(),
    made: [] as string[],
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
    async createRecipe(recipe: WrittenRecipe) {
      fake.created.push(recipe);
      return recipe.name.toLowerCase().replace(/\W+/g, "-");
    },
    async planMeal(slug: string, date: string) {
      const id = String(nextPlanId++);
      fake.plan.set(id, { slug, date });
      return id;
    },
    async unplanMeal(planId: string) {
      fake.plan.delete(planId);
    },
    async markMade(slug: string) {
      fake.made.push(slug);
    },
    async recipeUrl(slug: string) {
      return `https://mealie.example/g/home/r/${slug}`;
    },
  };
  return fake;
}

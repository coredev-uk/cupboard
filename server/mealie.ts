import type { Config } from "./env.ts";

export class MealieError extends Error {
  constructor(
    message: string,
    readonly status = 502,
  ) {
    super(message);
  }
}

export interface RecipeSummary {
  name: string;
  slug: string;
  totalTime: string | null;
}

export interface RecipeDetail {
  name: string;
  slug: string;
  ingredients: string[];
}

/** A recipe Cupboard wrote, saved through Mealie's own recipe fields. */
export interface WrittenRecipe {
  name: string;
  description: string;
  servings: number;
  prepMinutes: number;
  cookMinutes: number;
  /** One per line, quantity first. */
  ingredients: string[];
  steps: string[];
  /** Swaps, making ahead, leftovers. */
  notes: { title: string; text: string }[];
}

export interface Mealie {
  listRecipes(): Promise<RecipeSummary[]>;
  getRecipe(slug: string): Promise<RecipeDetail>;
  importUrl(url: string): Promise<string>;
  createRecipe(recipe: WrittenRecipe): Promise<string>;
  /** Puts the recipe on the meal planner as that day's dinner; returns the plan entry's id. */
  planMeal(slug: string, date: string): Promise<string>;
  /** Takes an entry off the meal planner; one already gone is fine. */
  unplanMeal(planId: string): Promise<void>;
  /** What Mealie's "I made this" does: a timeline entry and the household's last-made date. */
  markMade(slug: string, at: Date): Promise<void>;
  recipeUrl(slug: string): Promise<string>;
}

interface Page<T> {
  items: T[];
  total_pages: number;
}

export function createMealie(config: Config["mealie"]): Mealie {
  let groupSlug: string | null = null;

  async function call<T>(path: string, init: RequestInit = {}): Promise<T> {
    if (!config.url || !config.token) {
      throw new MealieError("MEALIE_URL and MEALIE_API_TOKEN must be set to use Mealie.", 503);
    }
    let response: Response;
    try {
      response = await fetch(`${config.url}${path}`, {
        ...init,
        headers: {
          Authorization: `Bearer ${config.token}`,
          "Content-Type": "application/json",
          Accept: "application/json",
          ...init.headers,
        },
        // Imports scrape the page, which can take a while.
        signal: AbortSignal.timeout(60_000),
      });
    } catch (error) {
      throw new MealieError(`Couldn't reach Mealie: ${(error as Error).message}`);
    }
    if (!response.ok) {
      const detail = await response.text().catch(() => "");
      throw new MealieError(
        `Mealie answered ${response.status} for ${path}${detail ? `: ${detail.slice(0, 300)}` : ""}`,
        response.status === 404 ? 404 : 502,
      );
    }
    return (await response.json()) as T;
  }

  const recipeId = async (slug: string) =>
    (await call<{ id: string }>(`/api/recipes/${encodeURIComponent(slug)}`)).id;

  return {
    async listRecipes() {
      const recipes: RecipeSummary[] = [];
      for (let page = 1; ; page++) {
        const result = await call<Page<{ name: string; slug: string; totalTime: string | null }>>(
          `/api/recipes?page=${page}&perPage=200&orderBy=name&orderDirection=asc`,
        );
        recipes.push(
          ...result.items.map(({ name, slug, totalTime }) => ({ name, slug, totalTime })),
        );
        if (page >= result.total_pages) return recipes;
      }
    },

    async getRecipe(slug) {
      const recipe = await call<{
        name: string;
        slug: string;
        recipeIngredient?: { display?: string; note?: string; originalText?: string | null }[];
      }>(`/api/recipes/${encodeURIComponent(slug)}`);
      return {
        name: recipe.name,
        slug: recipe.slug,
        ingredients: (recipe.recipeIngredient ?? [])
          .map((line) => line.display || line.originalText || line.note || "")
          .filter(Boolean),
      };
    },

    importUrl(url) {
      return call<string>("/api/recipes/create/url", {
        method: "POST",
        body: JSON.stringify({ url, includeTags: false, includeCategories: false }),
      });
    },

    async createRecipe(recipe) {
      const slug = await call<string>("/api/recipes", {
        method: "POST",
        body: JSON.stringify({ name: recipe.name }),
      });
      const minutes = (value: number) => `${Math.max(0, Math.round(value))} minutes`;
      try {
        await call(`/api/recipes/${encodeURIComponent(slug)}`, {
          method: "PATCH",
          body: JSON.stringify({
            description: recipe.description,
            recipeServings: recipe.servings,
            recipeYield: `${recipe.servings} ${recipe.servings === 1 ? "serving" : "servings"}`,
            prepTime: minutes(recipe.prepMinutes),
            // Mealie calls the cooking time "performTime".
            performTime: minutes(recipe.cookMinutes),
            totalTime: minutes(recipe.prepMinutes + recipe.cookMinutes),
            recipeIngredient: recipe.ingredients.map((line) => ({
              note: line,
              display: line,
              originalText: line,
              quantity: 0,
              unit: null,
              food: null,
              referenceId: crypto.randomUUID(),
            })),
            recipeInstructions: recipe.steps.map((text) => ({
              title: "",
              summary: "",
              text,
              ingredientReferences: [],
            })),
            notes: recipe.notes,
          }),
        });
      } catch (error) {
        // Don't leave an empty recipe behind in the library.
        await call(`/api/recipes/${encodeURIComponent(slug)}`, { method: "DELETE" }).catch(() => {});
        throw error;
      }
      return slug;
    },

    async planMeal(slug, date) {
      const entry = await call<{ id: number }>("/api/households/mealplans", {
        method: "POST",
        body: JSON.stringify({
          date,
          entryType: "dinner",
          title: "",
          text: "",
          recipeId: await recipeId(slug),
        }),
      });
      return String(entry.id);
    },

    async unplanMeal(planId) {
      try {
        await call(`/api/households/mealplans/${encodeURIComponent(planId)}`, { method: "DELETE" });
      } catch (error) {
        if (!(error instanceof MealieError && error.status === 404)) throw error;
      }
    },

    async markMade(slug, at) {
      const timestamp = at.toISOString();
      await call("/api/recipes/timeline/events", {
        method: "POST",
        body: JSON.stringify({
          recipeId: await recipeId(slug),
          subject: "Made this",
          eventType: "info",
          eventMessage: "Marked cooked in Cupboard.",
          timestamp,
        }),
      });
      await call(`/api/recipes/${encodeURIComponent(slug)}/last-made`, {
        method: "PATCH",
        body: JSON.stringify({ timestamp }),
      });
    },

    async recipeUrl(slug) {
      groupSlug ??= (await call<{ slug: string }>("/api/groups/self")).slug;
      return `${config.publicUrl}/g/${groupSlug}/r/${slug}`;
    },
  };
}

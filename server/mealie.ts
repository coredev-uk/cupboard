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

/** A recipe in schema.org form, which Mealie imports through `create/html-or-json`. */
export interface SchemaRecipe {
  name: string;
  description: string;
  recipeYield: string;
  prepTime: string;
  cookTime: string;
  totalTime: string;
  recipeIngredient: string[];
  recipeInstructions: string[];
}

export interface Mealie {
  listRecipes(): Promise<RecipeSummary[]>;
  getRecipe(slug: string): Promise<RecipeDetail>;
  importUrl(url: string): Promise<string>;
  createRecipe(recipe: SchemaRecipe): Promise<string>;
  markMade(slug: string): Promise<void>;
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

    createRecipe(recipe) {
      const data = JSON.stringify({
        "@context": "https://schema.org",
        "@type": "Recipe",
        ...recipe,
        recipeInstructions: recipe.recipeInstructions.map((text) => ({
          "@type": "HowToStep",
          text,
        })),
      });
      return call<string>("/api/recipes/create/html-or-json", {
        method: "POST",
        body: JSON.stringify({ data, includeTags: false, includeCategories: false }),
      });
    },

    async markMade(slug) {
      await call(`/api/recipes/${encodeURIComponent(slug)}/last-made`, {
        method: "PATCH",
        body: JSON.stringify({ timestamp: new Date().toISOString() }),
      });
    },

    async recipeUrl(slug) {
      groupSlug ??= (await call<{ slug: string }>("/api/groups/self")).slug;
      return `${config.publicUrl}/g/${groupSlug}/r/${slug}`;
    },
  };
}

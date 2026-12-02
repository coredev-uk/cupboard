import { z } from "zod";
import { CATEGORIES, type Item, type Preference } from "../../shared/api.ts";
import type { RecipeSummary, SchemaRecipe } from "../mealie.ts";
import type { Ai } from "./openrouter.ts";

export const ideasSchema = z.object({
  ideas: z.array(
    z.object({
      title: z.string().min(1),
      source: z.enum(["mealie", "web", "ai"]),
      mealieSlug: z.string().nullable(),
      searchQuery: z.string().nullable(),
      summary: z.string(),
      minutes: z.number().int(),
      servings: z.number().int(),
      mainIngredients: z.array(z.string()),
      usesItemIds: z.array(z.number().int()),
      mightNeed: z.array(z.string()),
      toBuy: z.array(z.object({ name: z.string().min(1), category: z.enum(CATEGORIES) })),
    }),
  ),
});
export type RawIdea = z.infer<typeof ideasSchema>["ideas"][number];

export interface SuggestContext {
  today: string;
  weekday: string;
  dayType: "weeknight" | "weekend";
  maxMinutes: number | null;
  hint: string | null;
  items: Item[];
  useSoon: Item[];
  preferences: Preference[];
  recipes: RecipeSummary[];
  recentMeals: string[];
}

const SYSTEM = `You suggest dinners for a UK household from what is in their kitchen, for Cupboard,
their pantry app. British English, British ingredient names (courgette, coriander, mince).

Return exactly 3 ideas, different from each other in style. When the household's request names a
dish or a meal ("sausage, mash and beans"), the first idea is exactly that, made from what is in
stock (a Mealie recipe when one matches, else written by you); the other two stay close to it.
Prefer dishes whose main ingredients are all in stock. One whose main ingredient has to be bought
is a last resort, and then it says so (mightNeed, toBuy). For each idea:
- source "mealie": a recipe from their Mealie library; mealieSlug must be one of the listed slugs,
  copied exactly. Prefer these when one fits well.
- source "web": a well-known dish best taken from a reputable recipe site; give a short
  searchQuery for it (e.g. "BBC Good Food chicken thigh traybake"). mealieSlug null.
- source "ai": a recipe you will write yourself; searchQuery and mealieSlug null.
- mainIngredients: what the dish is made of, up to 10 short generic names as you'd buy them
  ("pork mince", "noodles", "potatoes" rather than "mash"), staples left out.
- usesItemIds: ids from the stock list that the dish uses as they are: pork sausages are not pork
  mince, chicken breasts are not chicken stock. Build each idea around what is in stock, and use
  near-date items first (listed under "use soon").
- Best-before dates are a guide, not a rule. An item past its best-before is still in stock and
  usually fine: use it first, never leave it out or warn about it.
- minutes: realistic total time. Respect the time limit when one is given.
- servings: how many it is for, from the request ("for 1", "for four"), else 2.
- toBuy: everyday ingredients the dish needs that are not in stock (or are gone) and are worth
  putting on the weekly shopping list. Never staples. Never unusual spices or one-off edge-case ingredients.
- mightNeed: every main ingredient that is not in stock, plus any unusual spice or edge-case
  ingredient (which only appear here). Never staples.
- summary: one or two plain sentences on what it is and why it suits tonight.
Never suggest anything containing a disliked food. Respect the household's notes. Avoid repeating
recent meals.`;

function line(item: Item): string {
  return `- id ${item.id}: ${item.name} (${item.location}, ${item.level}${item.useBy ? `, ${item.dateKind === "use-by" ? "use by" : "best before"} ${item.useBy}` : ""})`;
}

export async function suggestIdeas(ai: Ai, context: SuggestContext): Promise<RawIdea[]> {
  const byKind = (kind: Preference["kind"]) =>
    context.preferences.filter((p) => p.kind === kind).map((p) => p.text);
  const available = context.items.filter((item) => item.level !== "gone");
  const limit =
    context.maxMinutes === null
      ? `No time limit (${context.dayType}).`
      : `Time limit: ${context.maxMinutes} minutes in total (${context.dayType}).`;

  const user = `Today is ${context.weekday} ${context.today}. ${limit}
${context.hint ? `The household asked for: """${context.hint}"""` : "No particular request."}

Use soon:
${context.useSoon.map(line).join("\n") || "(nothing)"}

In stock:
${available.map(line).join("\n") || "(nothing tracked yet)"}

Staples, always in and never ordered: ${byKind("staple").join(", ") || "(none listed; assume salt, pepper and cooking oil)"}
Dislikes, never suggest: ${byKind("dislike").join(", ") || "(none)"}
Notes: ${byKind("note").join("; ") || "(none)"}

Mealie library:
${context.recipes.map((r) => `- ${r.slug}: ${r.name}${r.totalTime ? ` (${r.totalTime})` : ""}`).join("\n") || "(empty)"}

Recently picked: ${context.recentMeals.join(", ") || "(none)"}`;

  const { value } = await ai.ask({ name: "meal_ideas", schema: ideasSchema, system: SYSTEM, user });
  return value.ideas.slice(0, 3);
}

const webPickSchema = z.object({
  found: z.boolean(),
  url: z.string().nullable(),
  title: z.string().nullable(),
});

const RECIPE_SITE_BLOCKLIST = [
  "youtube.com",
  "pinterest.com",
  "pinterest.co.uk",
  "tiktok.com",
  "instagram.com",
  "facebook.com",
  "reddit.com",
];

/**
 * Finds a real recipe page for a "web" idea through OpenRouter's web search (Exa). The URL must be
 * one the search returned, so a made-up link never reaches Mealie's importer.
 */
export async function findRecipePage(
  ai: Ai,
  title: string,
  searchQuery: string,
): Promise<{ url: string; title: string } | null> {
  const { value, citations } = await ai.ask({
    name: "recipe_page",
    schema: webPickSchema,
    system:
      "You pick one recipe web page from search results. Only choose a URL that appears in the search results, and only a page that is a single recipe (not a roundup, video, collection or category page) from a reputable recipe publisher or food magazine. UK sites preferred. If none qualifies, answer found false.",
    user: `Find the recipe page for "${title}". Search: ${searchQuery} recipe`,
    web: { engine: "exa", maxResults: 5, excludeDomains: RECIPE_SITE_BLOCKLIST },
    maxTokens: 500,
  });
  if (!value.found || !value.url) return null;
  const strip = (url: string) => url.replace(/[?#].*$/, "").replace(/\/$/, "");
  const cited = citations.find((citation) => strip(citation.url) === strip(value.url!));
  // Without citations to check against, the answer can't be trusted.
  if (!cited) return null;
  return { url: cited.url, title: value.title ?? cited.title };
}

const recipeSchema = z.object({
  name: z.string().min(1),
  description: z.string(),
  servings: z.number().int(),
  prepMinutes: z.number().int(),
  cookMinutes: z.number().int(),
  ingredients: z.array(z.string().min(1)),
  steps: z.array(z.string().min(1)),
});

const isoMinutes = (minutes: number) => `PT${Math.max(0, Math.round(minutes))}M`;

/** Writes a full recipe for an "ai" idea, ready for Mealie. */
export async function writeRecipe(
  ai: Ai,
  idea: {
    title: string;
    summary: string;
    minutes: number;
    servings: number;
    uses: string[];
    mightNeed: string[];
  },
): Promise<SchemaRecipe> {
  const { value } = await ai.ask({
    name: "recipe",
    schema: recipeSchema,
    system:
      "You write clear home recipes in British English with metric quantities (g, ml, tbsp, tsp). Ingredients are one per line with quantity first. Steps are short, numbered by order, one action each.",
    user: `Write the recipe for "${idea.title}": ${idea.summary}
It should take about ${idea.minutes} minutes in total and serve ${idea.servings}.
Built around: ${idea.uses.join(", ") || "store-cupboard basics"}.
Missing ingredients the cook may buy: ${idea.mightNeed.join(", ") || "none"}.`,
  });
  return {
    name: value.name,
    description: value.description,
    recipeYield: `${value.servings} servings`,
    prepTime: isoMinutes(value.prepMinutes),
    cookTime: isoMinutes(value.cookMinutes),
    totalTime: isoMinutes(value.prepMinutes + value.cookMinutes),
    recipeIngredient: value.ingredients,
    recipeInstructions: value.steps,
  };
}

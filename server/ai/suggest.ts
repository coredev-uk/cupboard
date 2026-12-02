import { z } from "zod";
import { CATEGORIES, type Item, type Preference } from "../../shared/api.ts";
import type { RecipeSummary, WrittenRecipe } from "../mealie.ts";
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
  notes: z.array(z.object({ title: z.string().min(1), text: z.string().min(1) })),
});

const RECIPE_SYSTEM = `You are an experienced home cook writing a recipe for a UK household's recipe
library. They will cook from it step by step, so it must be correct, complete and easy to follow
without guessing.

- British English, UK ingredient names, metric quantities (g, ml, tbsp, tsp). Oven temperatures as
  "200°C (180°C fan, gas 6)".
- name: the dish's plain name. description: two or three sentences on what it is and what makes it good.
- ingredients: one per line, quantity first, then the ingredient and how it's prepared
  ("2 garlic cloves, finely chopped", "1 tbsp olive oil"). Quantities are for the servings asked for.
  List everything the steps use, oil, salt and pepper included, and nothing they don't. An
  ingredient used in two places says so ("20g butter (half for the mushrooms, half for the eggs)").
- steps: in the order they're done. Each is a short paragraph: what to do, in which pan or tray, at
  what heat, for how long, and how to tell it's ready ("until the onion is soft and golden, 8–10
  minutes"). Quantities in the steps match the ingredient list. Start slow jobs (oven, boiling water,
  potatoes, rice) early, so everything is ready together. Meat, poultry and fish are cooked safely,
  and the step says how to check (chicken: no pink and juices run clear, 75°C in the thickest part);
  eggs are cooked the way the dish is meant to be.
- prepMinutes and cookMinutes are realistic for a home cook and match the steps.
- notes: up to three short, useful ones (a swap, making ahead, keeping leftovers); none rather than filler.

Before answering, read it back as the cook would: every ingredient is used, quantities agree between
the list and the steps, the timings add up, and nothing contradicts anything else.`;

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
    dislikes: string[];
    notes: string[];
  },
): Promise<WrittenRecipe> {
  const { value } = await ai.ask({
    name: "recipe",
    schema: recipeSchema,
    system: RECIPE_SYSTEM,
    user: `Write the recipe for "${idea.title}": ${idea.summary}
It serves ${idea.servings} and should take about ${idea.minutes} minutes in total.
From their kitchen: ${idea.uses.join(", ") || "store-cupboard basics"}.
They may buy: ${idea.mightNeed.join(", ") || "nothing extra"}.
Never use: ${idea.dislikes.join(", ") || "no restrictions"}.
Household notes: ${idea.notes.join("; ") || "none"}.`,
    thorough: true,
    maxTokens: 8000,
  });
  return value;
}

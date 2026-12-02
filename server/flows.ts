import type {
  CookProposal,
  Draft,
  DraftApply,
  Idea,
  Item,
  LevelChange,
  Meal,
  PreferenceChange,
  StockChange,
  Suggestions,
} from "../shared/api.ts";
import { correctCooked, proposeCooked } from "./ai/cook.ts";
import type { Ai } from "./ai/openrouter.ts";
import { correctUpdate, parseReceipt, parseUpdate, type ParseResult } from "./ai/parse.ts";
import { findRecipePage, suggestIdeas, writeRecipe } from "./ai/suggest.ts";
import type { Db } from "./db.ts";
import type { Config } from "./env.ts";
import type { Mealie } from "./mealie.ts";
import { coveredByStaple, nameKey } from "./names.ts";
import {
  addMeal,
  addPreference,
  deleteDraft,
  deleteItem,
  deleteMeal,
  deletePreference,
  getDraft,
  getItem,
  getMeal,
  getSettings,
  getSuggestions,
  listItems,
  listPreferences,
  markMealCooked,
  recentMealTitles,
  saveDraft,
  saveSuggestions,
  setMealPlan,
  type StoredMeal,
  updateItem,
  upsertItem,
} from "./store.ts";
import { dayType, daysBetween, isIsoDate, today, weekday } from "./time.ts";

export class FlowError extends Error {
  constructor(
    message: string,
    readonly status: 400 | 404 | 409 = 400,
  ) {
    super(message);
  }
}

export interface Deps {
  db: Db;
  ai: Ai;
  mealie: Mealie;
  config: Config;
}

/** Items whose use-by is this close (or past) are "use soon". */
export const USE_SOON_DAYS = 2;

export function useSoon(items: Item[], todayDate: string): Item[] {
  return items.filter(
    (item) =>
      item.level !== "gone" && item.useBy !== null && daysBetween(todayDate, item.useBy) <= USE_SOON_DAYS,
  );
}

/** Past a use-by date (a safety date) an item isn't food any more, whatever its level says. */
export function pastUseBy(item: Item, todayDate: string): boolean {
  return item.dateKind === "use-by" && item.useBy !== null && daysBetween(todayDate, item.useBy) < 0;
}

/**
 * The main ingredients no stock item covers, staples aside. Covered works both ways round, word
 * by word: "sausages" is covered by "pork sausages", and "baked beans" by "beans"; "pork mince" is
 * not covered by "pork sausages".
 */
export function missingIngredients(ingredients: string[], items: Item[], staples: string[]): string[] {
  const have = items.filter((item) => item.level !== "gone").map((item) => ` ${nameKey(item.name)} `);
  return ingredients.filter((ingredient) => {
    const key = ` ${nameKey(ingredient)} `;
    if (key.trim() === "" || coveredByStaple(ingredient, staples)) return false;
    return !have.some((name) => name.includes(key) || key.includes(name));
  });
}

// ── Voice updates ────────────────────────────────────────────────────────────────────────────

function parseContext({ db, config }: Deps) {
  return {
    today: today(config.timeZone),
    weekday: weekday(config.timeZone),
    items: listItems(db),
    preferences: listPreferences(db),
  };
}

/**
 * Turns the AI's answer into checked changes: ids that don't exist are dropped (an "update" of an
 * unknown item becomes an "add"), an "add" that matches an existing item by name and place merges
 * into it, and dates that aren't real dates are cleared. An "update" that would change both an
 * item's name and its place is a different food mistaken for it, so it becomes an "add" and the
 * item is left alone: a real rename keeps the place, and a real move keeps the name.
 */
export function resolveChanges(
  db: Db,
  result: ParseResult,
): Omit<Draft, "id" | "source" | "transcript"> {
  const changes: StockChange[] = [];
  result.changes.forEach((raw, index) => {
    let before = raw.itemId === null ? null : getItem(db, raw.itemId);
    if (before && nameKey(before.name) !== nameKey(raw.name) && before.location !== raw.location) {
      before = null;
    }
    if (!before && raw.action === "remove") return;
    if (!before) {
      const sameName = listItems(db).find(
        (item) => nameKey(item.name) === nameKey(raw.name) && item.location === raw.location,
      );
      before = sameName ?? null;
    }
    const useBy = raw.location === "fridge" && raw.useBy && isIsoDate(raw.useBy) ? raw.useBy : null;
    changes.push({
      key: `c${index}`,
      action: before ? (raw.action === "remove" ? "remove" : "update") : "add",
      itemId: before?.id ?? null,
      before,
      name: raw.name.trim(),
      category: raw.category,
      location: raw.location,
      level: raw.level,
      useBy,
      dateKind: raw.dateKind,
      // A brand the item already has survives a mention that leaves it out.
      brand: raw.brand?.trim() || before?.brand || null,
    });
  });
  const preferences: PreferenceChange[] = result.preferences
    .filter((raw) => raw.action === "add" || raw.preferenceId !== null)
    .map((raw, index) => ({ key: `p${index}`, ...raw, text: raw.text.trim() }));
  return { changes, preferences, unclear: result.unclear };
}

export async function startDraft(deps: Deps, text: string): Promise<Draft> {
  const result = await parseUpdate(deps.ai, parseContext(deps), text);
  return saveDraft(deps.db, {
    source: "speech",
    transcript: [text],
    ...resolveChanges(deps.db, result),
  });
}

/** Shops that only sell their own products: there, the shop's name is the brand worth keeping. */
const OWN_BRAND_ONLY = ["M&S", "Marks & Spencer", "Aldi", "Lidl"].map(nameKey);

/**
 * A brand that is just the shop's own name ("Tesco" on a Tesco receipt) is the shop's plain own
 * brand, not a brand to hold the item to; named ranges ("Tesco Finest") and other makers stay.
 */
export function dropShopBrand(brand: string | null, shop: string): string | null {
  const shopKey = nameKey(shop);
  if (!brand || !shopKey || OWN_BRAND_ONLY.includes(shopKey)) return brand;
  const brandKey = nameKey(brand);
  return shopKey === brandKey || shopKey.startsWith(`${brandKey} `) ? null : brand;
}

/** A receipt photo becomes a draft like a spoken update, checked and applied the same way. */
export async function startReceiptDraft(
  deps: Deps,
  image: { mime: string; data: Uint8Array },
): Promise<Draft> {
  const result = await parseReceipt(deps.ai, parseContext(deps), image);
  if (result.changes.length === 0 && result.unclear.length === 0) {
    throw new FlowError("Cupboard couldn't find anything bought on that photo. Try a clearer one.");
  }
  const changes = result.changes.map((change) => ({ ...change, brand: dropShopBrand(change.brand, result.shop) }));
  return saveDraft(deps.db, {
    source: "receipt",
    transcript: [result.summary.trim() || "A receipt"],
    ...resolveChanges(deps.db, { ...result, changes }),
  });
}

/**
 * `current` is the draft as the user has edited it, so a correction keeps their hand edits; the
 * stored draft is used when it's absent.
 */
export async function correctDraft(
  deps: Deps,
  id: number,
  text: string,
  current?: { changes: Omit<StockChange, "before">[]; preferences: PreferenceChange[] },
): Promise<Draft> {
  const draft = getDraft(deps.db, id);
  if (!draft) throw new FlowError("That update has expired; say it again.", 404);
  const result = await correctUpdate(
    deps.ai,
    parseContext(deps),
    draft.transcript,
    current ?? draft,
    text,
  );
  return saveDraft(deps.db, {
    id,
    source: draft.source,
    transcript: [...draft.transcript, text],
    ...resolveChanges(deps.db, result),
  });
}

/** `before` is only for display, so the client's copy of it is never trusted or needed. */
export function applyDraft(
  deps: Deps,
  id: number,
  input: { changes: Omit<StockChange, "before">[]; preferences: DraftApply["preferences"] },
): Item[] {
  const { db } = deps;
  if (!getDraft(db, id)) throw new FlowError("That update has expired; say it again.", 404);
  db.transaction(() => {
    for (const change of input.changes) {
      const values = {
        name: change.name,
        category: change.category,
        location: change.location,
        level: change.level,
        useBy: change.useBy,
        dateKind: change.dateKind,
        brand: change.brand,
      };
      if (change.action === "remove") {
        if (change.itemId !== null) deleteItem(db, change.itemId);
      } else if (change.itemId !== null && getItem(db, change.itemId)) {
        updateItem(db, change.itemId, values);
      } else {
        upsertItem(db, values);
      }
    }
    for (const preference of input.preferences) {
      if (preference.action === "add") addPreference(db, preference.kind, preference.text);
      else if (preference.preferenceId !== null) deletePreference(db, preference.preferenceId);
    }
    deleteDraft(db, id);
  })();
  return listItems(db);
}

// ── Suggestions ──────────────────────────────────────────────────────────────────────────────

export async function suggest(deps: Deps, hint: string | null): Promise<Suggestions> {
  const { db, ai, mealie, config } = deps;
  const settings = getSettings(db);
  const type = dayType(config.timeZone);
  const maxMinutes = type === "weeknight" ? settings.weeknightMinutes : settings.weekendMinutes;
  const todayDate = today(config.timeZone);
  // Past a best-before is still food (use it first); past a use-by is left out of the ideas.
  const items = listItems(db).filter((item) => !pastUseBy(item, todayDate));
  const preferences = listPreferences(db);
  const staples = preferences.filter((p) => p.kind === "staple").map((p) => p.text);
  // Picking needs Mealie anyway, so an unreachable Mealie fails here rather than after a choice.
  const recipes = await mealie.listRecipes();

  const raw = await suggestIdeas(ai, {
    today: todayDate,
    weekday: weekday(config.timeZone),
    dayType: type,
    maxMinutes,
    hint,
    items,
    useSoon: useSoon(items, todayDate),
    preferences,
    recipes,
    recentMeals: recentMealTitles(db, 10),
  });

  const byId = new Map(items.map((item) => [item.id, item]));
  const slugs = new Set(recipes.map((recipe) => recipe.slug));
  const ideas = await Promise.all(
    raw.map(async (idea, index): Promise<Idea> => {
      let source = idea.source;
      let url: string | null = null;
      if (source === "mealie" && !(idea.mealieSlug && slugs.has(idea.mealieSlug))) source = "ai";
      if (source === "web") {
        const page = await findRecipePage(ai, idea.title, idea.searchQuery ?? idea.title).catch(
          (error: Error) => {
            console.error(`Recipe search for "${idea.title}" failed: ${error.message}`);
            return null;
          },
        );
        // No real page found: Cupboard writes the recipe itself instead.
        if (page) url = page.url;
        else source = "ai";
      }
      return {
        key: `i${index}`,
        title: idea.title,
        source,
        summary: idea.summary,
        minutes: idea.minutes,
        servings: Math.min(12, Math.max(1, idea.servings)),
        uses: idea.usesItemIds
          .map((id) => byId.get(id))
          .filter((item): item is Item => item !== undefined)
          .map((item) => ({ itemId: item.id, name: item.name })),
        // What the dish needs and stock doesn't have is always said, whether or not the AI did.
        mightNeed: [
          ...idea.mightNeed,
          ...missingIngredients(idea.mainIngredients, items, staples).filter(
            (missing) => !idea.mightNeed.some((noted) => nameKey(noted) === nameKey(missing)),
          ),
        ].filter((name) => !coveredByStaple(name, staples)),
        toBuy: idea.toBuy.filter((need) => !coveredByStaple(need.name, staples)),
        mealieSlug: source === "mealie" ? idea.mealieSlug : null,
        url,
      };
    }),
  );
  return saveSuggestions(db, { hint, dayType: type, maxMinutes, ideas });
}

async function withUrl(mealie: Mealie, meal: StoredMeal): Promise<Meal> {
  const { mealiePlanId: _planId, ...shown } = meal;
  return { ...shown, mealieUrl: await mealie.recipeUrl(meal.mealieSlug) };
}

/**
 * Puts the meal on Mealie's meal planner for `date`, in place of its old entry. The planner is a
 * mirror: when Mealie can't be reached the day still changes here, without an entry there.
 */
async function replan({ db, mealie }: Deps, meal: StoredMeal, date: string): Promise<StoredMeal> {
  if (meal.mealiePlanId) {
    await mealie.unplanMeal(meal.mealiePlanId).catch((error: Error) => {
      console.error(`Couldn't take ${meal.mealieSlug} off Mealie's meal planner: ${error.message}`);
    });
  }
  const planId = await mealie.planMeal(meal.mealieSlug, date).catch((error: Error) => {
    console.error(`Couldn't put ${meal.mealieSlug} on Mealie's meal planner: ${error.message}`);
    return null;
  });
  return setMealPlan(db, meal.id, date, planId)!;
}

export async function pick(deps: Deps, suggestionsId: number, key: string, plannedFor: string): Promise<Meal> {
  const { db, ai, mealie } = deps;
  const suggestions = getSuggestions(db, suggestionsId);
  const idea = suggestions?.ideas.find((candidate) => candidate.key === key);
  if (!idea) throw new FlowError("Those suggestions have expired; ask again.", 404);

  let source = idea.source;
  let slug: string;
  if (source === "mealie" && idea.mealieSlug) {
    slug = (await mealie.getRecipe(idea.mealieSlug)).slug;
  } else {
    slug = "";
    if (source === "web" && idea.url) {
      try {
        slug = await mealie.importUrl(idea.url);
      } catch (error) {
        // Mealie's scraper can't read every site; the idea is still good, so write it instead.
        console.error(`Mealie couldn't import ${idea.url}: ${(error as Error).message}`);
        source = "ai";
      }
    }
    if (!slug) {
      source = "ai";
      const preferences = listPreferences(db);
      const recipe = await writeRecipe(ai, {
        title: idea.title,
        summary: idea.summary,
        minutes: idea.minutes,
        // Suggestions saved before servings existed are for the old default of 2.
        servings: idea.servings ?? 2,
        uses: idea.uses.map((use) => use.name),
        mightNeed: idea.mightNeed,
        dislikes: preferences.filter((p) => p.kind === "dislike").map((p) => p.text),
        notes: preferences.filter((p) => p.kind === "note").map((p) => p.text),
      });
      slug = await mealie.createRecipe(recipe);
    }
  }

  const meal = addMeal(
    db,
    {
      title: idea.title,
      source,
      mealieSlug: slug,
      uses: idea.uses,
      mightNeed: idea.mightNeed,
      plannedFor,
      mealiePlanId: null,
    },
    idea.toBuy,
  );
  return withUrl(mealie, await replan(deps, meal, plannedFor));
}

export async function moveMeal(deps: Deps, mealId: number, plannedFor: string): Promise<Meal> {
  const meal = getMeal(deps.db, mealId);
  if (!meal) throw new FlowError("That meal isn't planned any more.", 404);
  if (meal.cookedAt) throw new FlowError("That meal is already marked cooked.", 409);
  return withUrl(deps.mealie, meal.plannedFor === plannedFor ? meal : await replan(deps, meal, plannedFor));
}

export async function removeMeal({ db, mealie }: Deps, mealId: number): Promise<void> {
  const meal = getMeal(db, mealId);
  if (!meal || !deleteMeal(db, mealId)) throw new FlowError("No such meal.", 404);
  if (meal.mealiePlanId && !meal.cookedAt) {
    await mealie.unplanMeal(meal.mealiePlanId).catch((error: Error) => {
      console.error(`Couldn't take ${meal.mealieSlug} off Mealie's meal planner: ${error.message}`);
    });
  }
}

/** A meal whose Mealie link can't be made (Mealie down or not set up) keeps an empty `mealieUrl`. */
export async function plannedMeals(deps: Deps, meals: StoredMeal[]): Promise<Meal[]> {
  return Promise.all(
    meals.map((meal) =>
      withUrl(deps.mealie, meal).catch((error: Error) => {
        console.error(`No Mealie link for ${meal.mealieSlug}: ${error.message}`);
        return { ...meal, mealieUrl: "" };
      }),
    ),
  );
}

// ── Cooking ──────────────────────────────────────────────────────────────────────────────────

async function cookContext(deps: Deps, mealId: number) {
  const meal = getMeal(deps.db, mealId);
  if (!meal) throw new FlowError("That meal isn't planned any more.", 404);
  if (meal.cookedAt) throw new FlowError("That meal is already marked cooked.", 409);
  const ingredients = await deps.mealie
    .getRecipe(meal.mealieSlug)
    .then((recipe) => recipe.ingredients)
    .catch((error: Error) => {
      // The recipe may have been deleted in Mealie; the planned items still say enough.
      console.error(`Couldn't read ${meal.mealieSlug} from Mealie: ${error.message}`);
      return [];
    });
  return {
    meal,
    context: {
      title: meal.title,
      described: false,
      ingredients,
      uses: meal.uses.map((use) => use.itemId),
      items: listItems(deps.db),
    },
  };
}

export async function proposeCook(deps: Deps, mealId: number): Promise<CookProposal> {
  const { meal, context } = await cookContext(deps, mealId);
  return { mealId, title: meal.title, changes: await proposeCooked(deps.ai, context) };
}

export async function correctCook(
  deps: Deps,
  mealId: number,
  current: LevelChange[],
  text: string,
): Promise<CookProposal> {
  const { meal, context } = await cookContext(deps, mealId);
  return {
    mealId,
    title: meal.title,
    changes: await correctCooked(deps.ai, context, current, text),
  };
}

export async function applyCook(deps: Deps, mealId: number, changes: LevelChange[]): Promise<Item[]> {
  const { db, mealie, config } = deps;
  const meal = getMeal(db, mealId);
  if (!meal) throw new FlowError("That meal isn't planned any more.", 404);
  db.transaction(() => {
    for (const change of changes) updateItem(db, change.itemId, { level: change.to });
    markMealCooked(db, mealId);
  })();
  await mealie.markMade(meal.mealieSlug, new Date()).catch((error: Error) => {
    console.error(`Couldn't mark ${meal.mealieSlug} as made in Mealie: ${error.message}`);
  });
  // Mealie's planner shows what was eaten when: cooked on another day, the entry moves there.
  const cookedOn = today(config.timeZone);
  if (meal.plannedFor !== cookedOn || !meal.mealiePlanId) await replan(deps, meal, cookedOn);
  return listItems(db);
}

/** Something cooked that wasn't planned: only what the user said they made, and the stock. */
function dishContext(deps: Deps, dish: string) {
  return { title: dish, described: true, ingredients: [], uses: [], items: listItems(deps.db) };
}

export async function proposeUnplanned(deps: Deps, dish: string): Promise<CookProposal> {
  return { mealId: null, title: dish, changes: await proposeCooked(deps.ai, dishContext(deps, dish)) };
}

export async function correctUnplanned(
  deps: Deps,
  dish: string,
  current: LevelChange[],
  text: string,
): Promise<CookProposal> {
  return { mealId: null, title: dish, changes: await correctCooked(deps.ai, dishContext(deps, dish), current, text) };
}

/** Only the levels change: an unplanned meal is neither kept nor sent to Mealie. */
export function applyUnplanned({ db }: Deps, changes: LevelChange[]): Item[] {
  db.transaction(() => {
    for (const change of changes) updateItem(db, change.itemId, { level: change.to });
  })();
  return listItems(db);
}

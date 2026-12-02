import {
  defaultDateKind,
  type Category,
  type DateKind,
  type Draft,
  type Idea,
  type IdeaUse,
  type Item,
  type ItemCreate,
  type Level,
  type Location,
  type Meal,
  type Preference,
  type PreferenceKind,
  type Product,
  type SettingsValues,
  type Suggestions,
} from "../shared/api.ts";
import type { Db } from "./db.ts";
import { nameKey } from "./names.ts";
import { SHOPS } from "./shops/index.ts";

const now = () => new Date().toISOString();

// ── Items ────────────────────────────────────────────────────────────────────────────────────

interface ItemRow {
  id: number;
  name: string;
  category: string;
  location: string;
  level: string;
  use_by: string | null;
  date_kind: string;
  brand: string | null;
  list_quantity: number;
  updated_at: string;
}

const toItem = (row: ItemRow): Item => ({
  id: row.id,
  name: row.name,
  category: row.category as Category,
  location: row.location as Location,
  level: row.level as Level,
  useBy: row.use_by,
  dateKind: row.date_kind as DateKind,
  brand: row.brand,
  updatedAt: row.updated_at,
});

/** Use-by dates are for chilled food only; anywhere else drops the date. */
const useByFor = (location: Location, useBy: string | null | undefined): string | null =>
  location === "fridge" ? (useBy ?? null) : null;

export function listItems(db: Db): Item[] {
  return db
    .query<ItemRow, []>(
      "SELECT * FROM items ORDER BY use_by IS NULL, use_by, name COLLATE NOCASE",
    )
    .all()
    .map(toItem);
}

export function getItem(db: Db, id: number): Item | null {
  const row = db.query<ItemRow, [number]>("SELECT * FROM items WHERE id = ?").get(id);
  return row ? toItem(row) : null;
}

export function findItemByName(db: Db, name: string, location: Location): Item | null {
  const row = db
    .query<ItemRow, [string, string]>("SELECT * FROM items WHERE name_key = ? AND location = ?")
    .get(nameKey(name), location);
  return row ? toItem(row) : null;
}

/** Adds the item, or merges into the one with the same name in the same place. */
export function upsertItem(db: Db, input: ItemCreate): Item {
  const existing = findItemByName(db, input.name, input.location);
  if (existing) return updateItem(db, existing.id, input)!;
  const row = db
    .query<
      ItemRow,
      [string, string, string, string, string, string | null, string, string | null, string]
    >(
      `INSERT INTO items (name, name_key, category, location, level, use_by, date_kind, brand, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING *`,
    )
    .get(
      input.name.trim(),
      nameKey(input.name),
      input.category,
      input.location,
      input.level,
      useByFor(input.location, input.useBy),
      input.dateKind ?? defaultDateKind(input.category),
      input.brand?.trim() || null,
      now(),
    );
  return toItem(row!);
}

/**
 * Updates an item; null when it doesn't exist. A rename or move onto another item's name and
 * place merges the two, keeping this one's values.
 */
export function updateItem(db: Db, id: number, patch: Partial<ItemCreate>): Item | null {
  const current = getItem(db, id);
  if (!current) return null;
  const next = {
    name: patch.name?.trim() || current.name,
    category: patch.category ?? current.category,
    location: patch.location ?? current.location,
    level: patch.level ?? current.level,
    useBy: patch.useBy === undefined ? current.useBy : patch.useBy,
    dateKind: patch.dateKind ?? current.dateKind,
    // Saying the item again without its brand keeps the brand; an empty one clears it.
    brand: patch.brand === undefined ? current.brand : patch.brand?.trim() || null,
  };
  const clash = findItemByName(db, next.name, next.location);
  if (clash && clash.id !== id) db.query("DELETE FROM items WHERE id = ?").run(clash.id);
  // Back to plenty: the next time it's on the list, it's one again.
  const resetQuantity = next.level === "plenty" ? 1 : null;
  // Taken off the list at one level, it comes back when the level changes.
  const clearSkip = next.level !== current.level ? 1 : 0;
  const row = db
    .query<
      ItemRow,
      [
        string,
        string,
        string,
        string,
        string,
        string | null,
        string,
        string | null,
        number | null,
        number,
        string,
        number,
      ]
    >(
      `UPDATE items SET name = ?, name_key = ?, category = ?, location = ?, level = ?, use_by = ?,
         date_kind = ?, brand = ?, list_quantity = COALESCE(?, list_quantity),
         list_skipped = CASE WHEN ? THEN 0 ELSE list_skipped END, updated_at = ?
       WHERE id = ? RETURNING *`,
    )
    .get(
      next.name,
      nameKey(next.name),
      next.category,
      next.location,
      next.level,
      useByFor(next.location, next.useBy),
      next.dateKind,
      next.brand,
      resetQuantity,
      clearSkip,
      now(),
      id,
    );
  return row ? toItem(row) : null;
}

export function deleteItem(db: Db, id: number): boolean {
  return db.query("DELETE FROM items WHERE id = ?").run(id).changes > 0;
}

/** Still right as it is: only `updated_at` moves, to now. Null when it doesn't exist. */
export function markItemChecked(db: Db, id: number): Item | null {
  const row = db.query<ItemRow, [string, number]>("UPDATE items SET updated_at = ? WHERE id = ? RETURNING *").get(now(), id);
  return row ? toItem(row) : null;
}

export function setItemListQuantity(db: Db, id: number, quantity: number): boolean {
  return (
    db.query("UPDATE items SET list_quantity = ? WHERE id = ?").run(quantity, id).changes > 0
  );
}

export function itemListQuantities(db: Db): Map<number, number> {
  const rows = db.query<{ id: number; list_quantity: number }, []>(
    "SELECT id, list_quantity FROM items",
  );
  return new Map(rows.all().map((row) => [row.id, row.list_quantity]));
}

/** Items taken off the shopping list without being bought. */
export function listSkippedItems(db: Db): Set<number> {
  const rows = db.query<{ id: number }, []>("SELECT id FROM items WHERE list_skipped = 1").all();
  return new Set(rows.map((row) => row.id));
}

export function setItemListSkipped(db: Db, id: number, skipped: boolean): boolean {
  return (
    db.query("UPDATE items SET list_skipped = ? WHERE id = ?").run(skipped ? 1 : 0, id).changes > 0
  );
}

// ── Preferences and settings ─────────────────────────────────────────────────────────────────

export function listPreferences(db: Db): Preference[] {
  return db
    .query<Preference, []>("SELECT id, kind, text FROM preferences ORDER BY kind, text COLLATE NOCASE")
    .all();
}

export function addPreference(db: Db, kind: PreferenceKind, text: string): void {
  db.query("INSERT OR IGNORE INTO preferences (kind, text) VALUES (?, ?)").run(kind, text.trim());
}

export function deletePreference(db: Db, id: number): boolean {
  return db.query("DELETE FROM preferences WHERE id = ?").run(id).changes > 0;
}

// Both limits are the household's to set in Settings; until then, no limit.
const DEFAULT_SETTINGS: SettingsValues = {
  weeknightMinutes: null,
  weekendMinutes: null,
  shop: SHOPS[0]!.id,
};

export function getSettings(db: Db): SettingsValues {
  const rows = db.query<{ key: string; value: string }, []>("SELECT key, value FROM settings").all();
  const stored = Object.fromEntries(rows.map((row) => [row.key, JSON.parse(row.value)]));
  return { ...DEFAULT_SETTINGS, ...stored };
}

export function updateSettings(db: Db, patch: Partial<SettingsValues>): SettingsValues {
  const upsert = db.query(
    "INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value",
  );
  db.transaction(() => {
    for (const [key, value] of Object.entries(patch)) {
      if (value !== undefined) upsert.run(key, JSON.stringify(value));
    }
  })();
  return getSettings(db);
}

// ── Drafts ───────────────────────────────────────────────────────────────────────────────────

interface DraftRow {
  id: number;
  source: string;
  transcript: string;
  changes: string;
  preferences: string;
  unclear: string;
}

export function saveDraft(db: Db, draft: Omit<Draft, "id"> & { id?: number }): Draft {
  const values = [
    JSON.stringify(draft.transcript),
    JSON.stringify(draft.changes),
    JSON.stringify(draft.preferences),
    JSON.stringify(draft.unclear),
  ] as const;
  if (draft.id !== undefined) {
    db.query(
      "UPDATE drafts SET transcript = ?, changes = ?, preferences = ?, unclear = ? WHERE id = ?",
    ).run(...values, draft.id);
    return { ...draft, id: draft.id };
  }
  const row = db
    .query<{ id: number }, [string, string, string, string, string, string]>(
      `INSERT INTO drafts (transcript, changes, preferences, unclear, source, created_at)
       VALUES (?, ?, ?, ?, ?, ?) RETURNING id`,
    )
    .get(...values, draft.source, now());
  // Drafts are throwaway: keep a day's worth.
  db.query("DELETE FROM drafts WHERE created_at < ?").run(draftCutoff());
  return { ...draft, id: row!.id };
}

const draftCutoff = () => new Date(Date.now() - 86_400_000).toISOString();

const toDraft = (row: DraftRow): Draft => ({
  id: row.id,
  source: row.source as Draft["source"],
  transcript: JSON.parse(row.transcript),
  changes: JSON.parse(row.changes),
  preferences: JSON.parse(row.preferences),
  unclear: JSON.parse(row.unclear),
});

export function getDraft(db: Db, id: number): Draft | null {
  const row = db
    .query<DraftRow, [number, string]>("SELECT * FROM drafts WHERE id = ? AND created_at >= ?")
    .get(id, draftCutoff());
  return row ? toDraft(row) : null;
}

/** The newest draft not yet applied or discarded, within its day. */
export function latestDraft(db: Db): Draft | null {
  const row = db
    .query<DraftRow, [string]>("SELECT * FROM drafts WHERE created_at >= ? ORDER BY id DESC LIMIT 1")
    .get(draftCutoff());
  return row ? toDraft(row) : null;
}

export function deleteDraft(db: Db, id: number): void {
  db.query("DELETE FROM drafts WHERE id = ?").run(id);
}

// ── Suggestions and meals ────────────────────────────────────────────────────────────────────

interface SuggestionRow {
  id: number;
  hint: string | null;
  day_type: string;
  max_minutes: number | null;
  ideas: string;
}

export function saveSuggestions(db: Db, value: Omit<Suggestions, "id">): Suggestions {
  const row = db
    .query<{ id: number }, [string | null, string, number | null, string, string]>(
      `INSERT INTO suggestions (hint, day_type, max_minutes, ideas, created_at)
       VALUES (?, ?, ?, ?, ?) RETURNING id`,
    )
    .get(value.hint, value.dayType, value.maxMinutes, JSON.stringify(value.ideas), now());
  db.query("DELETE FROM suggestions WHERE created_at < ?").run(
    new Date(Date.now() - 7 * 86_400_000).toISOString(),
  );
  return { ...value, id: row!.id };
}

export function getSuggestions(db: Db, id: number): Suggestions | null {
  const row = db.query<SuggestionRow, [number]>("SELECT * FROM suggestions WHERE id = ?").get(id);
  if (!row) return null;
  return {
    id: row.id,
    hint: row.hint,
    dayType: row.day_type as Suggestions["dayType"],
    maxMinutes: row.max_minutes,
    ideas: JSON.parse(row.ideas) as Idea[],
  };
}

interface MealRow {
  id: number;
  title: string;
  source: string;
  mealie_slug: string;
  uses: string;
  might_need: string;
  picked_at: string;
  cooked_at: string | null;
  planned_for: string;
  mealie_plan_id: string | null;
}

export type StoredMeal = Omit<Meal, "mealieUrl"> & {
  /** The meal's entry on Mealie's meal planner; null when it couldn't be made. */
  mealiePlanId: string | null;
};

const toMeal = (row: MealRow): StoredMeal => ({
  id: row.id,
  title: row.title,
  source: row.source as Meal["source"],
  mealieSlug: row.mealie_slug,
  uses: JSON.parse(row.uses) as IdeaUse[],
  mightNeed: JSON.parse(row.might_need) as string[],
  pickedAt: row.picked_at,
  cookedAt: row.cooked_at,
  plannedFor: row.planned_for,
  mealiePlanId: row.mealie_plan_id,
});

/** Saves a picked meal and the everyday ingredients it needs (the shopping list's meal lines). */
export function addMeal(
  db: Db,
  meal: Omit<StoredMeal, "id" | "pickedAt" | "cookedAt">,
  needs: { name: string; category: Category }[],
): StoredMeal {
  return db.transaction(() => {
    const row = db
      .query<MealRow, [string, string, string, string, string, string, string, string | null]>(
        `INSERT INTO meals (title, source, mealie_slug, uses, might_need, picked_at, planned_for, mealie_plan_id)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?) RETURNING *`,
      )
      .get(
        meal.title,
        meal.source,
        meal.mealieSlug,
        JSON.stringify(meal.uses),
        JSON.stringify(meal.mightNeed),
        now(),
        meal.plannedFor,
        meal.mealiePlanId,
      )!;
    const insertNeed = db.query(
      "INSERT INTO needs (meal_id, name, name_key, category) VALUES (?, ?, ?, ?)",
    );
    for (const need of needs) insertNeed.run(row.id, need.name, nameKey(need.name), need.category);
    return toMeal(row);
  })();
}

export function getMeal(db: Db, id: number): StoredMeal | null {
  const row = db.query<MealRow, [number]>("SELECT * FROM meals WHERE id = ?").get(id);
  return row ? toMeal(row) : null;
}

export function listPlannedMeals(db: Db): StoredMeal[] {
  return db
    .query<MealRow, []>(
      "SELECT * FROM meals WHERE cooked_at IS NULL ORDER BY planned_for, picked_at DESC, id DESC",
    )
    .all()
    .map(toMeal);
}

export function setMealPlan(db: Db, id: number, plannedFor: string, mealiePlanId: string | null): StoredMeal | null {
  const row = db
    .query<MealRow, [string, string | null, number]>(
      "UPDATE meals SET planned_for = ?, mealie_plan_id = ? WHERE id = ? RETURNING *",
    )
    .get(plannedFor, mealiePlanId, id);
  return row ? toMeal(row) : null;
}

export function recentMealTitles(db: Db, limit: number): string[] {
  return db
    .query<{ title: string }, [number]>("SELECT title FROM meals ORDER BY picked_at DESC LIMIT ?")
    .all(limit)
    .map((row) => row.title);
}

/** Marks the meal cooked; whatever it still needed is no longer worth buying for it. */
export function markMealCooked(db: Db, id: number): void {
  db.transaction(() => {
    db.query("UPDATE meals SET cooked_at = ? WHERE id = ?").run(now(), id);
    db.query("DELETE FROM needs WHERE meal_id = ? AND done_at IS NULL").run(id);
  })();
}

export function deleteMeal(db: Db, id: number): boolean {
  return db.query("DELETE FROM meals WHERE id = ?").run(id).changes > 0;
}

// ── Needs (meal ingredients to buy) ──────────────────────────────────────────────────────────

export interface NeedRow {
  id: number;
  meal_id: number;
  name: string;
  name_key: string;
  category: string;
  quantity: number;
  meal_title: string;
}

export function openNeeds(db: Db): NeedRow[] {
  return db
    .query<NeedRow, []>(
      `SELECT needs.id, needs.meal_id, needs.name, needs.name_key, needs.category, needs.quantity,
              meals.title AS meal_title
       FROM needs JOIN meals ON meals.id = needs.meal_id
       WHERE needs.done_at IS NULL AND needs.skipped = 0 ORDER BY needs.id`,
    )
    .all();
}

export function setNeedQuantity(db: Db, id: number, quantity: number): boolean {
  return db.query("UPDATE needs SET quantity = ? WHERE id = ?").run(quantity, id).changes > 0;
}

export function markNeedDone(db: Db, id: number): void {
  db.query("UPDATE needs SET done_at = ? WHERE id = ?").run(now(), id);
}

/** A meal's ingredient taken off the list (or put back), while the meal is still planned. */
export function setNeedSkipped(db: Db, id: number, skipped: boolean): boolean {
  return (
    db
      .query("UPDATE needs SET skipped = ? WHERE id = ? AND done_at IS NULL")
      .run(skipped ? 1 : 0, id).changes > 0
  );
}

// ── Products ─────────────────────────────────────────────────────────────────────────────────

export type MatchState = "none" | "pending" | "found" | "not-found";

interface ProductRow {
  name_key: string;
  shop_product_id: string | null;
  title: string | null;
  url: string | null;
  price: number | null;
  price_seen_at: string | null;
  origin: string | null;
  alternatives: string;
  match: MatchState;
}

export interface ProductEntry {
  product: Product | null;
  alternatives: Product[];
  match: MatchState;
}

/** The shop's remembered products and lookup states, by item name key. */
export function productsByKey(db: Db, shop: string): Map<string, ProductEntry> {
  const rows = db.query<ProductRow, [string]>("SELECT * FROM products WHERE shop = ?").all(shop);
  return new Map(
    rows.map((row) => [
      row.name_key,
      {
        product:
          row.url && row.title
            ? {
                shopProductId: row.shop_product_id,
                title: row.title,
                url: row.url,
                price: row.price,
                priceSeenAt: row.price_seen_at,
                origin: (row.origin ?? "lookup") as Product["origin"],
              }
            : null,
        alternatives: JSON.parse(row.alternatives) as Product[],
        match: row.match,
      },
    ]),
  );
}

export function setMatchState(db: Db, shop: string, key: string, match: MatchState): void {
  db.query(
    `INSERT INTO products (shop, name_key, match, match_at) VALUES (?, ?, ?, ?)
     ON CONFLICT (shop, name_key) DO UPDATE SET match = excluded.match, match_at = excluded.match_at`,
  ).run(shop, key, match, now());
}

/** Remembers `product` as the chosen one for this name; `alternatives` replace the old ones when given. */
export function saveProduct(
  db: Db,
  shop: string,
  key: string,
  product: Product,
  alternatives?: Product[],
): void {
  db.query(
    `INSERT INTO products (shop, name_key, shop_product_id, title, url, price, price_seen_at, origin, alternatives, match, match_at)
     VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, COALESCE(?9, '[]'), 'found', ?10)
     ON CONFLICT (shop, name_key) DO UPDATE SET
       shop_product_id = excluded.shop_product_id, title = excluded.title, url = excluded.url,
       price = excluded.price, price_seen_at = excluded.price_seen_at, origin = excluded.origin,
       alternatives = COALESCE(?9, products.alternatives), match = 'found', match_at = excluded.match_at`,
  ).run(
    shop,
    key,
    product.shopProductId,
    product.title,
    product.url,
    product.price,
    product.priceSeenAt,
    product.origin,
    alternatives ? JSON.stringify(alternatives) : null,
    now(),
  );
}

/** A restart loses the in-process lookups; their lines go back to unmatched. */
export function resetPendingMatches(db: Db): void {
  db.query("UPDATE products SET match = 'none' WHERE match = 'pending'").run();
}

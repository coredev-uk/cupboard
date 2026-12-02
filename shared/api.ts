// The contract between the server (server/) and the web app (web/). Every route is JSON under
// /api; errors are `{ error: string }` with a 4xx/5xx status. Dates are ISO `YYYY-MM-DD` strings in
// Europe/London, timestamps ISO 8601.

export const LEVELS = ["plenty", "low", "gone"] as const;
export type Level = (typeof LEVELS)[number];

export const LOCATIONS = ["fridge", "freezer", "cupboard"] as const;
export type Location = (typeof LOCATIONS)[number];

/**
 * Stock drifts when things are used without anyone saying so. An item neither changed nor checked
 * for this many days is worth a look; the fridge turns over fastest, the freezer slowest.
 */
export const CHECK_AFTER_DAYS: Record<Location, number> = { fridge: 7, cupboard: 30, freezer: 60 };

export const CATEGORIES = [
  "protein",
  "veg",
  "fruit",
  "carbs",
  "dairy",
  "tins and jars",
  "frozen",
  "snacks",
  "baking",
  "drinks",
  "household",
  "other",
] as const;
export type Category = (typeof CATEGORIES)[number];

/**
 * What a chilled item's date means, as UK labels put it. "use-by" is about safety (raw meat and
 * fish, milk and cream, cooked leftovers): past it, don't eat it. "best-before" is about quality
 * (veg, bread, hard cheese, most else): past it, it is usually fine, so use it first.
 */
export const DATE_KINDS = ["use-by", "best-before"] as const;
export type DateKind = (typeof DATE_KINDS)[number];

/** The kind an item gets when nothing more is known: protein and dairy are kept strict. */
export function defaultDateKind(category: Category): DateKind {
  return category === "protein" || category === "dairy" ? "use-by" : "best-before";
}

export interface Item {
  id: number;
  name: string;
  category: Category;
  location: Location;
  level: Level;
  /** Only chilled food carries one. */
  useBy: string | null;
  /** What `useBy` means; set even when there is no date, for when one is added. */
  dateKind: DateKind;
  /** Kept when one was named: some things are only ever bought as one brand. */
  brand: string | null;
  /** When it was last changed or checked as still right. */
  updatedAt: string;
}

/** GET /api/stock: every item, those near their use-by first (ascending date), then by name. */
export interface StockResponse {
  items: Item[];
  /** Today in Europe/London, so the client agrees with the server on "near". */
  today: string;
  /** Items whose use-by is within this many days (or past) count as "use soon". */
  useSoonDays: number;
}

/** POST /api/items */
export interface ItemCreate {
  name: string;
  category: Category;
  location: Location;
  level: Level;
  useBy?: string | null;
  /** Defaults to `defaultDateKind(category)`. */
  dateKind?: DateKind;
  brand?: string | null;
}
/**
 * PATCH /api/items/:id → Item. DELETE /api/items/:id → { ok: true }.
 * POST /api/items/:id/checked → Item: still right as it is, so `updatedAt` becomes now.
 */
export type ItemPatch = Partial<ItemCreate>;

// ── Voice / free-text updates ────────────────────────────────────────────────────────────────

/**
 * One change the AI understood from what was said. `itemId` names an existing item when the change
 * merges into it (duplicates are merged, never added twice); `before` is that item as it was.
 */
export interface StockChange {
  key: string;
  action: "add" | "update" | "remove";
  itemId: number | null;
  before: Item | null;
  name: string;
  category: Category;
  location: Location;
  level: Level;
  useBy: string | null;
  dateKind: DateKind;
  brand: string | null;
}

export interface PreferenceChange {
  key: string;
  action: "add" | "remove";
  kind: PreferenceKind;
  text: string;
  /** Set when removing an existing preference. */
  preferenceId: number | null;
}

/**
 * POST /api/voice { text } → Draft. POST /api/voice/:id/correct { text, changes?, preferences? } →
 * Draft (revised, same id); send the draft's changes and preferences as edited, so the correction
 * keeps the hand edits (without them the server corrects the draft as it last returned it).
 * POST /api/voice/:id/apply DraftApply → { items: Item[] } (the whole stock after applying).
 * POST /api/receipt, a photo of a shop receipt as the body with its type as Content-Type
 * (image/jpeg, image/png or image/webp; at most 10 MB) → Draft: what was bought, set to plenty and
 * merged into the stock, to check, correct and apply like a spoken update.
 * Drafts are kept on the server for a day, so a reload or a relaunch can come back to one:
 * GET /api/voice → PendingDraft (the newest not yet applied or discarded), GET /api/voice/:id →
 * Draft, DELETE /api/voice/:id → { ok: true } (discarded).
 */
export interface Draft {
  id: number;
  /** Where the update came from: something said or typed, or a receipt photo. */
  source: "speech" | "receipt";
  /**
   * Speech: everything said so far, the original then each correction. Receipt: a one-line
   * description of the receipt, then each correction.
   */
  transcript: string[];
  changes: StockChange[];
  preferences: PreferenceChange[];
  /** Anything the AI could not place, in its own words; empty when everything was understood. */
  unclear: string[];
}
/** The client may edit or drop changes before applying; only these are applied. */
export interface DraftApply {
  changes: StockChange[];
  preferences: PreferenceChange[];
}

export interface PendingDraft {
  draft: Draft | null;
}

/**
 * POST /api/transcribe, the raw recording as the body with its type as Content-Type (audio/mp4,
 * audio/webm, audio/ogg, audio/wav, audio/mpeg or audio/aac; at most 10 MB) → Transcript. The text
 * goes into the Tell Cupboard box like typed text; it is empty when nothing was heard.
 */
export interface Transcript {
  text: string;
}

// ── Meal suggestions ─────────────────────────────────────────────────────────────────────────

export type IdeaSource = "mealie" | "web" | "ai";

export interface IdeaUse {
  itemId: number;
  name: string;
}

export interface Idea {
  key: string;
  title: string;
  source: IdeaSource;
  /** One or two sentences on what it is and why it fits now. */
  summary: string;
  minutes: number;
  /** How many it is for: from the hint ("for 1"), else 2. */
  servings: number;
  uses: IdeaUse[];
  /**
   * The short "you might need" note: every main ingredient not in stock (checked against stock,
   * not only the AI's word), edge-case ingredients, and the things to buy.
   */
  mightNeed: string[];
  /** Missing everyday ingredients that will join the shopping list if this is picked. */
  toBuy: { name: string; category: Category }[];
  /** source "mealie": the existing recipe. */
  mealieSlug: string | null;
  /** source "web": the recipe page Mealie will import. */
  url: string | null;
}

/** POST /api/suggest { hint?: string } → Suggestions. */
export interface Suggestions {
  id: number;
  hint: string | null;
  /** "weeknight" limits time; "weekend" does not. */
  dayType: "weeknight" | "weekend";
  maxMinutes: number | null;
  ideas: Idea[];
}

/**
 * POST /api/suggest/:id/pick { key, plannedFor? } → Meal: the recipe saved to or found in Mealie,
 * and put on Mealie's meal planner as that day's dinner (`plannedFor` YYYY-MM-DD, today if left out).
 */
export interface Meal {
  id: number;
  title: string;
  source: IdeaSource;
  mealieSlug: string;
  /** Empty when Mealie can't be reached or isn't set up. */
  mealieUrl: string;
  uses: IdeaUse[];
  mightNeed: string[];
  pickedAt: string;
  cookedAt: string | null;
  /** YYYY-MM-DD: the dinner it's planned for. Marked cooked on another day, it moves to that day. */
  plannedFor: string;
}

/**
 * GET /api/meals → MealsResponse: picked and not yet cooked, soonest day first.
 * PATCH /api/meals/:id { plannedFor } → Meal: moves it to another day, on Mealie's planner too.
 * DELETE /api/meals/:id drops one, and its meal planner entry.
 */
export interface MealsResponse {
  meals: Meal[];
  /** YYYY-MM-DD in the household's time zone. */
  today: string;
}

// ── Cooking ──────────────────────────────────────────────────────────────────────────────────

export interface LevelChange {
  itemId: number;
  name: string;
  from: Level;
  to: Level;
}

/**
 * A planned meal: POST /api/meals/:id/cooked → CookProposal (proposed new levels for what the meal
 * used). POST /api/meals/:id/cooked/correct { text, changes } → CookProposal (revised).
 * POST /api/meals/:id/cooked/apply { changes } → { items: Item[] }; the meal is marked cooked and
 * anything now low or gone is on the shopping list.
 *
 * Something cooked that wasn't planned, described in words: POST /api/cooked { dish } →
 * CookProposal (mealId null, title the dish). POST /api/cooked/correct { dish, text, changes } →
 * CookProposal. POST /api/cooked/apply { changes } → { items: Item[] }. Nothing is kept or sent to
 * Mealie: only the levels change.
 */
export interface CookProposal {
  mealId: number | null;
  title: string;
  changes: LevelChange[];
}

// ── Shopping list ────────────────────────────────────────────────────────────────────────────

/** A shop integration (Tesco today). Each knows its product links, its search and its lookup. */
export interface ShopInfo {
  id: string;
  name: string;
}

export interface Product {
  /** The shop's own product id, from its product URL. */
  shopProductId: string | null;
  title: string;
  url: string;
  /** Pence; null when no price is known. */
  price: number | null;
  /** When the price was last found (timestamp). */
  priceSeenAt: string | null;
  /** "lookup": found by the AI web lookup; "manual": pasted in by hand. */
  origin: "lookup" | "manual";
}

export interface ListLine {
  /** Stable: `item:<id>` for stock, `need:<id>` for a planned meal's ingredient. */
  key: string;
  source: "stock" | "meal";
  name: string;
  /** The item's brand, when it has one; lookups and the search use it. */
  brand: string | null;
  category: Category;
  quantity: number;
  /** For stock lines: low or gone. */
  level: Level | null;
  /** For meal lines: the meal it is for. */
  mealTitle: string | null;
  product: Product | null;
  /** Other products the lookup found, to switch to. */
  alternatives: Product[];
  /** A search for the brand and name on the shop's site, always available. */
  searchUrl: string;
  match: "none" | "pending" | "found" | "not-found";
}

export interface ListGroup {
  category: Category;
  lines: ListLine[];
  /** Pence: price × quantity over the lines with a price. */
  subtotal: number;
}

/**
 * The list for the shop chosen in Settings; products are remembered per shop and item.
 * GET /api/list → ShoppingList. While any line's match is "pending", poll it (every 2 s or so).
 * POST /api/list/match { keys?: string[] } → ShoppingList: starts lookups for unmatched lines (all
 * when keys is omitted) in the background and returns at once with them "pending".
 * PATCH /api/list/lines/:key { quantity } → ShoppingList.
 * PUT /api/list/lines/:key/product { url, title?, price? } → ShoppingList: pin one of the shop's
 *   products by hand; remembered for the item from then on. `price` in pence.
 * POST /api/list/lines/:key/choose { url } → ShoppingList: switch to one of `alternatives`.
 * POST /api/list/bought { keys } → ShoppingList: stock lines go back to plenty, meal lines are done.
 * DELETE /api/list/lines/:key → ShoppingList: takes the line off the list without buying it. The
 *   stock item keeps its level and comes back once that level changes; a meal's ingredient stays off.
 * POST /api/list/lines/:key/restore → ShoppingList: puts a line taken off back (undo).
 */
export interface ShoppingList {
  shop: ShopInfo;
  groups: ListGroup[];
  /** Pence. */
  total: number;
  /** Lines without a price, so the total is a lower bound. */
  unpriced: number;
}

// ── Preferences and settings ─────────────────────────────────────────────────────────────────

export const PREFERENCE_KINDS = ["staple", "dislike", "note"] as const;
/** staple: assumed in stock, never ordered. dislike: never suggested. note: anything else. */
export type PreferenceKind = (typeof PREFERENCE_KINDS)[number];

export interface Preference {
  id: number;
  kind: PreferenceKind;
  text: string;
}

/**
 * GET /api/settings → Settings. PATCH /api/settings Partial<SettingsValues> → Settings.
 * POST /api/preferences { kind, text } → Settings. DELETE /api/preferences/:id → Settings.
 * Spoken preferences ("I don't like olives") go through POST /api/voice like stock updates.
 */
export interface SettingsValues {
  /** Monday to Friday dinners; null for no limit. */
  weeknightMinutes: number | null;
  /** Saturday and Sunday; null for no limit. */
  weekendMinutes: number | null;
  /** The shop the list is for: one of `Settings.shops`. */
  shop: string;
}
export interface Settings extends SettingsValues {
  preferences: Preference[];
  /** Every shop integration the server has. */
  shops: ShopInfo[];
  /** The model used for AI calls, from the server's environment (read-only). */
  model: string;
  /** Mealie's base URL, for links. */
  mealieUrl: string;
}

export interface ApiError {
  error: string;
}

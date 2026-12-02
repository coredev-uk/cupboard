import type { Category, ListGroup, ListLine, ShoppingList } from "../shared/api.ts";
import { CATEGORIES } from "../shared/api.ts";
import type { Ai } from "./ai/openrouter.ts";
import type { Db } from "./db.ts";
import { coveredByStaple, nameKey } from "./names.ts";
import { shopById } from "./shops/index.ts";
import type { Shop } from "./shops/types.ts";
import {
  getSettings,
  itemListQuantities,
  listItems,
  listPreferences,
  listSkippedItems,
  openNeeds,
  productsByKey,
  saveProduct,
  setMatchState,
} from "./store.ts";

/** The shop chosen in Settings. */
export function currentShop(db: Db): Shop {
  return shopById(getSettings(db).shop);
}

/**
 * The list for the chosen shop: stock at low or gone, plus planned meals' everyday ingredients;
 * never staples.
 */
export function buildList(db: Db): ShoppingList {
  const shop = currentShop(db);
  const staples = listPreferences(db)
    .filter((preference) => preference.kind === "staple")
    .map((preference) => preference.text);
  const products = productsByKey(db, shop.id);
  const quantities = itemListQuantities(db);
  const skipped = listSkippedItems(db);
  const lines: ListLine[] = [];

  const withProduct = (key: string, name: string, brand: string | null) => {
    const entry = products.get(nameKey(name));
    return {
      key,
      brand,
      product: entry?.product ?? null,
      alternatives: entry?.alternatives ?? [],
      searchUrl: shop.searchUrl(brand ? `${brand} ${name}` : name),
      match: entry?.product ? ("found" as const) : (entry?.match ?? "none"),
    };
  };

  const stockKeys = new Set<string>();
  for (const item of listItems(db)) {
    if (item.level === "plenty" || skipped.has(item.id) || coveredByStaple(item.name, staples)) continue;
    stockKeys.add(nameKey(item.name));
    lines.push({
      ...withProduct(`item:${item.id}`, item.name, item.brand),
      source: "stock",
      name: item.name,
      category: item.category,
      quantity: quantities.get(item.id) ?? 1,
      level: item.level,
      mealTitle: null,
    });
  }
  for (const need of openNeeds(db)) {
    // Already on the list from stock: one line is enough.
    if (stockKeys.has(need.name_key) || coveredByStaple(need.name, staples)) continue;
    lines.push({
      ...withProduct(`need:${need.id}`, need.name, null),
      source: "meal",
      name: need.name,
      category: need.category as Category,
      quantity: need.quantity,
      level: null,
      mealTitle: need.meal_title,
    });
  }

  const groups: ListGroup[] = CATEGORIES.map((category) => {
    const groupLines = lines
      .filter((line) => line.category === category)
      .sort((a, b) => a.name.localeCompare(b.name, "en-GB"));
    const subtotal = groupLines.reduce(
      (sum, line) => sum + (line.product?.price ?? 0) * line.quantity,
      0,
    );
    return { category, lines: groupLines, subtotal };
  }).filter((group) => group.lines.length > 0);

  return {
    shop: { id: shop.id, name: shop.name },
    groups,
    total: groups.reduce((sum, group) => sum + group.subtotal, 0),
    unpriced: lines.filter((line) => line.product?.price == null).length,
  };
}

interface Lookup {
  shop: Shop;
  key: string;
  name: string;
}

/**
 * Product lookups run in the background, two at a time; each line shows "pending" until its
 * lookup ends. A lookup that found nothing → "not-found", and the line offers the search link.
 */
export class Matcher {
  private queue: Lookup[] = [];
  private queued = new Set<string>();
  private running = 0;

  constructor(
    private readonly db: Db,
    private readonly ai: Ai,
    private readonly concurrency = 2,
  ) {}

  /** Queues lookups for the list's lines without a product (only `keys` when given). */
  enqueue(keys?: string[]): void {
    const shop = currentShop(this.db);
    for (const group of buildList(this.db).groups) {
      for (const line of group.lines) {
        if (keys && !keys.includes(line.key)) continue;
        if (line.product || line.match === "pending") continue;
        const key = nameKey(line.name);
        const id = `${shop.id}:${key}`;
        if (this.queued.has(id)) continue;
        this.queued.add(id);
        // The brand goes into the lookup, so it finds that brand or nothing.
        this.queue.push({ shop, key, name: line.brand ? `${line.brand} ${line.name}` : line.name });
        setMatchState(this.db, shop.id, key, "pending");
      }
    }
    this.pump();
  }

  /** Resolves once nothing is queued or running (tests). */
  async idle(): Promise<void> {
    while (this.running > 0 || this.queue.length > 0) await Bun.sleep(10);
  }

  private pump(): void {
    while (this.running < this.concurrency && this.queue.length > 0) {
      const lookup = this.queue.shift()!;
      this.running++;
      void this.lookup(lookup).finally(() => {
        this.running--;
        this.queued.delete(`${lookup.shop.id}:${lookup.key}`);
        this.pump();
      });
    }
  }

  private async lookup({ shop, key, name }: Lookup): Promise<void> {
    const chosen = [...productsByKey(this.db, shop.id).values()]
      .map((entry) => entry.product?.title)
      .filter((title): title is string => Boolean(title));
    try {
      const [best, ...alternatives] = await shop.lookup(this.ai, name, chosen);
      if (best) saveProduct(this.db, shop.id, key, best, alternatives);
      else setMatchState(this.db, shop.id, key, "not-found");
    } catch (error) {
      console.error(`${shop.name} lookup for "${name}" failed: ${(error as Error).message}`);
      setMatchState(this.db, shop.id, key, "not-found");
    }
  }
}

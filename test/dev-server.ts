// Runs the real app on the in-process fakes (no OpenRouter key, no Mealie), with sample stock, for
// working on the web app: `bun test/dev-server.ts`, then `vite --config web/vite.config.ts`.
// Answers are canned and slow on purpose, so waiting states can be seen.
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Category, Level, Location } from "../shared/api.ts";
import { createApp } from "../server/app.ts";
import { openDb } from "../server/db.ts";
import { loadConfig } from "../server/env.ts";
import { Matcher } from "../server/list.ts";
import { addMeal, listItems, upsertItem } from "../server/store.ts";
import { today } from "../server/time.ts";
import { fakeAi, fakeMealie } from "./fakes.ts";

const config = loadConfig({ ...process.env, DATA_DIR: process.env.DATA_DIR ?? mkdtempSync(join(tmpdir(), "cupboard-")) });
const db = openDb(config.dbPath);

const inDays = (days: number) => {
  const date = new Date(`${today(config.timeZone)}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
};

if (listItems(db).length === 0) {
  const sample: [string, Category, Location, Level, string | null][] = [
    ["chicken thighs", "protein", "fridge", "plenty", inDays(1)],
    ["spinach", "veg", "fridge", "low", inDays(0)],
    ["greek yoghurt", "dairy", "fridge", "plenty", inDays(5)],
    ["milk", "dairy", "fridge", "gone", null],
    ["chickpeas", "tins and jars", "cupboard", "plenty", null],
    ["basmati rice", "carbs", "cupboard", "low", null],
    ["chopped tomatoes", "tins and jars", "cupboard", "plenty", null],
    ["parathas", "frozen", "freezer", "plenty", null],
    ["peas", "frozen", "freezer", "gone", null],
  ];
  for (const [name, category, location, level, useBy] of sample) {
    upsertItem(db, { name, category, location, level, useBy });
  }
  // Some stock untouched for a while (Not checked lately), and last night's dinner not marked cooked.
  const age = db.query("UPDATE items SET updated_at = ? WHERE name = ?");
  for (const [name, days] of [["greek yoghurt", 9], ["chopped tomatoes", 33], ["chickpeas", 45], ["parathas", 70]] as const) {
    age.run(`${inDays(-days)}T12:00:00.000Z`, name);
  }
  addMeal(
    db,
    { title: "Spaghetti bolognese", source: "mealie", mealieSlug: "spaghetti-bolognese", uses: [], mightNeed: [], plannedFor: inDays(-1), mealiePlanId: null },
    [],
  );
}

const mealie = fakeMealie([
  { name: "Chicken and chickpea curry", slug: "chicken-and-chickpea-curry", totalTime: "35 minutes" },
  { name: "Spaghetti bolognese", slug: "spaghetti-bolognese", totalTime: "1 hour" },
]);

const firstIds = () => listItems(db).filter((item) => item.level !== "gone").map((item) => item.id);

const ai = fakeAi({
  stock_update: (options) => {
    const said = options.user.split('"""')[1] ?? "";
    const changes = said
      .split(/,| and /)
      .map((part) => part.trim())
      .filter(Boolean)
      .map((part) => {
        const gone = /^out of /i.test(part);
        const name = part.replace(/^(out of|bought more|some|a|an|two|three)\s+/i, "").replace(/^(tins?|packs?|bags?) of /i, "");
        return {
          action: "add",
          itemId: null,
          name,
          category: "other",
          location: "cupboard",
          level: gone ? "gone" : "plenty",
          useBy: null,
          dateKind: "best-before",
          brand: null,
        };
      });
    return { value: { changes, preferences: [], unclear: said.includes("?") ? ["Couldn't tell what the question was about."] : [] } };
  },
  receipt_update: () => ({
    value: {
      shop: "Supermarket",
      summary: "Supermarket, Tue 1 Dec",
      changes: [
        { action: "add", itemId: null, name: "milk", category: "dairy", location: "fridge", level: "plenty", useBy: null, dateKind: "use-by", brand: null },
        { action: "add", itemId: null, name: "peas", category: "frozen", location: "freezer", level: "plenty", useBy: null, dateKind: "best-before", brand: null },
        { action: "add", itemId: null, name: "baked beans", category: "tins and jars", location: "cupboard", level: "plenty", useBy: null, dateKind: "best-before", brand: "Heinz" },
        { action: "add", itemId: null, name: "sourdough", category: "carbs", location: "cupboard", level: "plenty", useBy: null, dateKind: "best-before", brand: null },
      ],
      preferences: [],
      unclear: ["MXD PCK 4X"],
    },
  }),
  meal_ideas: () => {
    const ids = firstIds();
    return {
      value: {
        ideas: [
          {
            title: "Chicken and chickpea curry",
            source: "mealie",
            mealieSlug: "chicken-and-chickpea-curry",
            searchQuery: null,
            summary: "Uses the chicken before its date, with the chickpeas and tomatoes from the cupboard.",
            minutes: 35,
            servings: 2,
            mainIngredients: ["chicken thighs", "chickpeas", "chopped tomatoes", "fresh coriander"],
            usesItemIds: ids.slice(0, 3),
            mightNeed: ["fresh coriander"],
            toBuy: [{ name: "fresh coriander", category: "veg" }],
          },
          {
            title: "Spinach and chickpea pilaf",
            source: "ai",
            mealieSlug: null,
            searchQuery: null,
            summary: "A one-pot rice dish that finishes the spinach tonight.",
            minutes: 25,
            servings: 2,
            mainIngredients: ["basmati rice", "chickpeas", "spinach"],
            usesItemIds: ids.slice(1, 3),
            mightNeed: ["sumac"],
            toBuy: [],
          },
          {
            title: "Yoghurt-marinated chicken with parathas",
            source: "ai",
            mealieSlug: null,
            searchQuery: null,
            summary: "Quick grilled chicken with warm parathas from the freezer.",
            minutes: 30,
            servings: 2,
            mainIngredients: ["chicken thighs", "greek yoghurt", "parathas", "red onion", "lemons"],
            usesItemIds: ids.slice(0, 2),
            mightNeed: ["red onion", "lemons"],
            toBuy: [{ name: "red onion", category: "veg" }, { name: "lemons", category: "fruit" }],
          },
        ],
      },
    };
  },
  recipe: () => ({
    value: {
      name: "Spinach and chickpea pilaf",
      description: "",
      servings: 2,
      prepMinutes: 5,
      cookMinutes: 20,
      ingredients: ["200g basmati rice", "1 tin chickpeas", "100g spinach"],
      steps: ["Cook the rice with the chickpeas.", "Stir in the spinach."],
      notes: [],
    },
  }),
  cooked_levels: () => ({
    value: {
      changes: firstIds()
        .slice(0, 2)
        .map((itemId) => ({ itemId, to: "low" })),
    },
  }),
  shop_products: (options) => {
    const name = /Item: (.*)/.exec(options.user)?.[1] ?? "item";
    if (name.includes("coriander")) return { value: { products: [] } };
    const id = String(100000000 + name.length * 7919);
    const url = `https://www.tesco.com/groceries/en-GB/products/${id}`;
    const alt = `https://www.tesco.com/groceries/en-GB/products/${Number(id) + 1}`;
    return {
      value: {
        products: [
          { url, title: `Tesco ${name}`, pricePence: 95 + name.length * 11 },
          { url: alt, title: `Tesco Finest ${name}`, pricePence: null },
        ],
      },
      citations: [url, alt].map((u) => ({ url: u, title: "", content: "" })),
    };
  },
}, "two tins of chickpeas, out of milk and bought more eggs");

// Real calls take seconds; so do these.
const ask = ai.ask.bind(ai);
ai.ask = async (options) => {
  await Bun.sleep(options.name === "shop_products" ? 2500 : 1500);
  return ask(options);
};

const matcher = new Matcher(db, ai);
const app = createApp({ db, ai, mealie, config, matcher });
const server = Bun.serve({ port: config.port, fetch: app.fetch, idleTimeout: 120 });
console.log(`Cupboard dev server (fake AI and Mealie) on :${server.port}, data ${config.dbPath}`);

import { describe, expect, test } from "bun:test";
import { z } from "zod";
import type { Category, CookProposal, Draft, ShoppingList } from "../shared/api.ts";
import { strictJsonSchema } from "../server/ai/openrouter.ts";
import { createApp } from "../server/app.ts";
import { openDb } from "../server/db.ts";
import { loadConfig } from "../server/env.ts";
import {
  applyCook,
  applyDraft,
  dropShopBrand,
  pick,
  resolveChanges,
  startDraft,
  suggest,
  type Deps,
} from "../server/flows.ts";
import { today } from "../server/time.ts";
import { buildList, Matcher } from "../server/list.ts";
import { coveredByStaple, nameKey } from "../server/names.ts";
import { addMeal, addPreference, getItem, listItems, saveDraft, upsertItem } from "../server/store.ts";
import { fakeAi, fakeMealie, type Handler } from "./fakes.ts";

function setup(handlers: Record<string, Handler> = {}, recipes = fakeMealie()) {
  const db = openDb(":memory:");
  const ai = fakeAi(handlers);
  const deps: Deps = { db, ai, mealie: recipes, config: loadConfig({ TZ: "Europe/London" }) };
  return { ...deps, ai, mealie: recipes, deps };
}

const lines = (list: ShoppingList) => list.groups.flatMap((group) => group.lines);
/** A meal picked for a day, not yet on Mealie's planner. */
const planned = { plannedFor: "2030-01-01", mealiePlanId: null };

describe("names", () => {
  test("plurals and case share a key", () => {
    expect(nameKey("Chicken Thighs")).toBe(nameKey("chicken thigh"));
    expect(nameKey("tomatoes")).toBe(nameKey("Tomato"));
    expect(nameKey("berries")).toBe(nameKey("berry"));
    expect(nameKey("hummus")).not.toBe(nameKey("hummu"));
  });

  test("a staple covers names that contain it as whole words", () => {
    expect(coveredByStaple("sea salt", ["salt"])).toBe(true);
    expect(coveredByStaple("Olive Oils", ["olive oil"])).toBe(true);
    expect(coveredByStaple("salted butter", ["salt"])).toBe(false);
  });
});

describe("strictJsonSchema", () => {
  test("closes every object, requires every key and drops constraints providers reject", () => {
    const schema = strictJsonSchema(
      z.object({
        list: z.array(z.object({ id: z.number().int(), note: z.string().min(1).nullable() })),
      }),
    );
    const properties = schema.properties as Record<string, { items: Record<string, unknown> }>;
    const item = properties.list!.items;
    expect(schema.additionalProperties).toBe(false);
    expect(item.additionalProperties).toBe(false);
    expect(item.required).toEqual(["id", "note"]);
    expect(JSON.stringify(schema)).not.toMatch(/"(minimum|maximum|minLength)"/);
  });
});

describe("voice updates", () => {
  test("an update that changes both an item's name and its place is a new item instead", () => {
    const { db } = setup();
    const tomatoes = upsertItem(db, { name: "cherry tomatoes", category: "veg", location: "fridge", level: "plenty" });
    const cheese = upsertItem(db, { name: "cheddar", category: "dairy", location: "fridge", level: "plenty" });
    const draft = resolveChanges(db, {
      changes: [
        // A different food that shares a word, pointed at the tomatoes: added, tomatoes untouched.
        { action: "update", itemId: tomatoes.id, name: "tomato puree", category: "tins and jars", location: "cupboard", level: "plenty", useBy: null, dateKind: "best-before", brand: null },
        // A real move keeps the name, so it stays an update.
        { action: "update", itemId: cheese.id, name: "cheddar", category: "dairy", location: "freezer", level: "plenty", useBy: null, dateKind: "best-before", brand: null },
      ],
      preferences: [],
      unclear: [],
    });
    expect(draft.changes.map((c) => [c.action, c.itemId, c.name])).toEqual([
      ["add", null, "tomato puree"],
      ["update", cheese.id, "cheddar"],
    ]);
  });

  test("merges into existing items, drops unknown ids and keeps dates only for the fridge", () => {
    const { db } = setup();
    const rice = upsertItem(db, { name: "basmati rice", category: "carbs", location: "cupboard", level: "plenty", brand: "Tilda" });
    const draft = resolveChanges(db, {
      changes: [
        // The AI forgot the id, but name and place match: an update, not a duplicate.
        { action: "add", itemId: null, name: "Basmati Rice", category: "carbs", location: "cupboard", level: "low", useBy: "2026-12-04", dateKind: "best-before", brand: null },
        // An id that doesn't exist becomes an add.
        { action: "update", itemId: 999, name: "chicken thighs", category: "protein", location: "fridge", level: "plenty", useBy: "2026-12-04", dateKind: "use-by", brand: null },
        { action: "add", itemId: null, name: "milk", category: "dairy", location: "fridge", level: "plenty", useBy: "2026-02-30", dateKind: "use-by", brand: "Cravendale" },
        // Removing something that isn't there is dropped.
        { action: "remove", itemId: 12345, name: "ghost", category: "other", location: "cupboard", level: "gone", useBy: null, dateKind: "best-before", brand: null },
      ],
      preferences: [{ action: "remove", kind: "dislike", text: "olives", preferenceId: null }],
      unclear: [],
    });
    expect(draft.changes.map((c) => [c.action, c.itemId, c.useBy, c.brand])).toEqual([
      // Mentioned without its brand, the rice keeps it.
      ["update", rice.id, null, "Tilda"],
      ["add", null, "2026-12-04", null],
      ["add", null, null, "Cravendale"],
    ]);
    expect(draft.changes[0]!.before?.level).toBe("plenty");
    // A removal without an id can't be applied.
    expect(draft.preferences).toEqual([]);
  });

  test("a receipt photo becomes a draft that restocks what was bought", async () => {
    const { db, deps, ai } = setup({
      receipt_update: () => ({
        value: {
          shop: "Corner Shop",
          summary: "Corner shop receipt, 3 lines",
          changes: [
            { action: "add", itemId: null, name: "milk", category: "dairy", location: "fridge", level: "plenty", useBy: null, dateKind: "use-by", brand: null },
            { action: "add", itemId: null, name: "baked beans", category: "tins and jars", location: "cupboard", level: "plenty", useBy: null, dateKind: "best-before", brand: "Heinz" },
            { action: "add", itemId: null, name: "bread", category: "carbs", location: "cupboard", level: "plenty", useBy: null, dateKind: "best-before", brand: "Corner Shop" },
          ],
          preferences: [],
          unclear: ["CRSP MXD 6PK"],
        },
      }),
    });
    const milk = upsertItem(db, { name: "milk", category: "dairy", location: "fridge", level: "gone" });
    const app = createApp({ ...deps, matcher: new Matcher(db, deps.ai) });
    const send = (type: string) =>
      app.request("/api/receipt", { method: "POST", body: new Uint8Array(64), headers: { "Content-Type": type } });

    expect((await send("image/heic")).status).toBe(400);
    const draft = (await (await send("image/jpeg")).json()) as Draft;
    expect(draft.source).toBe("receipt");
    expect(draft.transcript).toEqual(["Corner shop receipt, 3 lines"]);
    expect(draft.changes.map((c) => [c.action, c.itemId, c.name, c.brand])).toEqual([
      ["update", milk.id, "milk", null],
      ["add", null, "baked beans", "Heinz"],
      // The shop's own name isn't a brand to hold the bread to.
      ["add", null, "bread", null],
    ]);
    expect(draft.unclear).toEqual(["CRSP MXD 6PK"]);
    expect(ai.calls[0]!.images?.[0]?.mime).toBe("image/jpeg");
  });

  test("a receipt drops the shop's own name as a brand, except where the shop only sells its own", () => {
    expect(dropShopBrand("Tesco", "Tesco Express")).toBeNull();
    expect(dropShopBrand("Tesco Finest", "Tesco")).toBe("Tesco Finest");
    expect(dropShopBrand("Heinz", "Tesco")).toBe("Heinz");
    expect(dropShopBrand("M&S", "M&S")).toBe("M&S");
    expect(dropShopBrand("Aldi", "Aldi")).toBe("Aldi");
  });

  test("a parsed update applies as one transaction and saves preferences", async () => {
    const { db, deps } = setup({
      stock_update: () => ({
        value: {
          changes: [
            { action: "add", itemId: null, name: "chickpeas", category: "tins and jars", location: "cupboard", level: "plenty", useBy: null, dateKind: "best-before", brand: null },
            { action: "add", itemId: null, name: "chickpea", category: "tins and jars", location: "cupboard", level: "low", useBy: null, dateKind: "best-before", brand: null },
          ],
          preferences: [{ action: "add", kind: "dislike", text: "olives", preferenceId: null }],
          unclear: [],
        },
      }),
    });
    const draft = await startDraft(deps, "two tins of chickpeas, no olives please");
    const items = applyDraft(deps, draft.id, draft);
    expect(items.map((item) => [item.name, item.level])).toEqual([["chickpea", "low"]]);
    expect(() => applyDraft(deps, draft.id, draft)).toThrow("expired");
    expect(db.query("SELECT kind, text FROM preferences").all()).toEqual([{ kind: "dislike", text: "olives" }]);
  });

  test("an item's date kind comes from what was said, else from its category", () => {
    const { db } = setup();
    const bacon = upsertItem(db, { name: "back bacon", category: "protein", location: "fridge", level: "plenty" });
    const onions = upsertItem(db, { name: "spring onions", category: "veg", location: "fridge", level: "plenty" });
    const cheddar = upsertItem(db, { name: "cheddar", category: "dairy", location: "fridge", level: "low", dateKind: "best-before" });
    expect([bacon.dateKind, onions.dateKind, cheddar.dateKind]).toEqual(["use-by", "best-before", "best-before"]);
  });
});

describe("shopping list (Tesco)", () => {
  test("low and gone stock plus meal needs, without staples or duplicates, priced by quantity", () => {
    const { db } = setup();
    const rice = upsertItem(db, { name: "rice", category: "carbs", location: "cupboard", level: "low" });
    upsertItem(db, { name: "milk", category: "dairy", location: "fridge", level: "gone" });
    upsertItem(db, { name: "eggs", category: "dairy", location: "fridge", level: "plenty" });
    upsertItem(db, { name: "sea salt", category: "other", location: "cupboard", level: "gone" });
    addPreference(db, "staple", "salt");
    addMeal(db, { title: "Fried rice", source: "ai", mealieSlug: "fried-rice", uses: [], mightNeed: [], ...planned }, [
      { name: "spring onions", category: "veg" as Category },
      { name: "Rice", category: "carbs" as Category },
    ]);
    db.query(
      "INSERT INTO products (shop, name_key, title, url, price, origin, match) VALUES ('tesco', 'rice', 'Tesco Rice 1kg', 'https://www.tesco.com/groceries/en-GB/products/1', 150, 'lookup', 'found')",
    ).run();
    db.query("UPDATE items SET list_quantity = 2 WHERE id = ?").run(rice.id);

    const list = buildList(db);
    expect(list.shop).toEqual({ id: "tesco", name: "Tesco" });
    expect(lines(list).map((line) => line.name).sort()).toEqual(["milk", "rice", "spring onions"]);
    expect(list.total).toBe(300);
    expect(list.unpriced).toBe(2);
    expect(list.groups[0]!.category).toBe("veg");
  });

  test("marking bought restocks items and closes meal lines", async () => {
    const { db, deps } = setup();
    const matcher = new Matcher(db, deps.ai);
    const app = createApp({ ...deps, matcher });
    upsertItem(db, { name: "milk", category: "dairy", location: "fridge", level: "gone" });
    addMeal(db, { title: "Soup", source: "ai", mealieSlug: "soup", uses: [], mightNeed: [], ...planned }, [
      { name: "leeks", category: "veg" },
    ]);
    const keys = lines(buildList(db)).map((line) => line.key);
    const response = await app.request("/api/list/bought", {
      method: "POST",
      body: JSON.stringify({ keys }),
      headers: { "Content-Type": "application/json" },
    });
    expect(response.status).toBe(200);
    expect(lines((await response.json()) as ShoppingList)).toEqual([]);
    expect(listItems(db)[0]!.level).toBe("plenty");
  });

  test("a line taken off the list stays off until its level changes, and can be put back", async () => {
    const { db, deps } = setup();
    const app = createApp({ ...deps, matcher: new Matcher(db, deps.ai) });
    const jam = upsertItem(db, { name: "jam", category: "other", location: "cupboard", level: "low" });
    addMeal(db, { title: "Soup", source: "ai", mealieSlug: "soup", uses: [], mightNeed: [], ...planned }, [
      { name: "leeks", category: "veg" },
    ]);
    const names = () => lines(buildList(db)).map((line) => line.name);
    const call = (method: string, path: string) => app.request(`/api/list/lines/${path}`, { method });
    const need = lines(buildList(db)).find((line) => line.name === "leeks")!.key;

    expect((await call("DELETE", `item:${jam.id}`)).status).toBe(200);
    expect((await call("DELETE", need)).status).toBe(200);
    expect(names()).toEqual([]);
    // Still low: it doesn't come back by itself; restocked and run out again, it does.
    upsertItem(db, { name: "jam", category: "other", location: "cupboard", level: "low" });
    expect(names()).toEqual([]);
    await call("POST", `${need}/restore`);
    expect(names()).toEqual(["leeks"]);
    await app.request(`/api/items/${jam.id}`, {
      method: "PATCH",
      body: JSON.stringify({ level: "gone" }),
      headers: { "Content-Type": "application/json" },
    });
    expect(names().sort()).toEqual(["jam", "leeks"]);
  });

  test("a pasted link must be one of the shop's products and is remembered for the item", async () => {
    const { db, deps } = setup();
    const app = createApp({ ...deps, matcher: new Matcher(db, deps.ai) });
    const milk = upsertItem(db, { name: "milk", category: "dairy", location: "fridge", level: "gone" });
    const put = (url: string) =>
      app.request(`/api/list/lines/item:${milk.id}/product`, {
        method: "PUT",
        body: JSON.stringify({ url, price: 145 }),
        headers: { "Content-Type": "application/json" },
      });
    expect((await put("https://example.com/milk")).status).toBe(400);
    const ok = await put("https://www.tesco.com/shop/en-GB/products/254656543?sc_cmp=x");
    const line = lines((await ok.json()) as ShoppingList)[0]!;
    expect(line.product).toMatchObject({
      shopProductId: "254656543",
      url: "https://www.tesco.com/groceries/en-GB/products/254656543",
      price: 145,
      origin: "manual",
    });
  });

  test("lookups keep only cited product pages and run in the background", async () => {
    const { db, deps } = setup({
      shop_products: () => ({
        value: {
          products: [
            { url: "https://www.tesco.com/groceries/en-GB/products/111", title: "Tesco Semi Skimmed Milk 4 Pints", pricePence: 165 },
            { url: "https://www.tesco.com/groceries/en-GB/products/222", title: "Made-up milk", pricePence: 99 },
            { url: "https://www.tesco.com/groceries/en-GB/products/333", title: "Cravendale Milk 2L", pricePence: null },
          ],
        },
        citations: [
          { url: "https://www.tesco.com/groceries/en-GB/products/111", title: "", content: "" },
          { url: "https://www.tesco.com/shop/en-GB/products/333", title: "", content: "" },
        ],
      }),
    });
    upsertItem(db, { name: "milk", category: "dairy", location: "fridge", level: "low" });
    const matcher = new Matcher(db, deps.ai);
    matcher.enqueue();
    expect(lines(buildList(db))[0]!.match).toBe("pending");
    await matcher.idle();
    const line = lines(buildList(db))[0]!;
    expect(line.match).toBe("found");
    expect(line.product?.shopProductId).toBe("111");
    expect(line.alternatives.map((product) => product.shopProductId)).toEqual(["333"]);
  });

  test("a branded item is looked up and searched for with its brand", async () => {
    const { db, deps, ai } = setup({ shop_products: () => ({ value: { products: [] } }) });
    upsertItem(db, { name: "baked beans", category: "tins and jars", location: "cupboard", level: "low", brand: "Heinz" });
    const matcher = new Matcher(db, deps.ai);
    matcher.enqueue();
    await matcher.idle();
    const line = lines(buildList(db))[0]!;
    expect(line.brand).toBe("Heinz");
    expect(line.searchUrl).toBe("https://www.tesco.com/groceries/en-GB/search?query=Heinz%20baked%20beans");
    expect(ai.calls[0]!.user).toContain("Item: Heinz baked beans");
  });

  test("a lookup that finds nothing, or fails, marks the line not found", async () => {
    const { db, deps } = setup({
      shop_products: (options) => {
        if (options.user.includes("milk")) throw new Error("OpenRouter is down");
        return { value: { products: [] } };
      },
    });
    upsertItem(db, { name: "milk", category: "dairy", location: "fridge", level: "low" });
    upsertItem(db, { name: "dragon fruit", category: "fruit", location: "cupboard", level: "gone" });
    const matcher = new Matcher(db, deps.ai);
    matcher.enqueue();
    await matcher.idle();
    expect(lines(buildList(db)).map((line) => [line.name, line.match, line.searchUrl])).toEqual([
      ["dragon fruit", "not-found", "https://www.tesco.com/groceries/en-GB/search?query=dragon%20fruit"],
      ["milk", "not-found", "https://www.tesco.com/groceries/en-GB/search?query=milk"],
    ]);
  });
});

describe("API", () => {
  test("a bad request says what's wrong in a plain sentence", async () => {
    const { db, deps } = setup();
    const app = createApp({ ...deps, matcher: new Matcher(db, deps.ai) });
    const response = await app.request("/api/items", {
      method: "POST",
      body: JSON.stringify({ name: "x".repeat(81), category: "veg", location: "fridge", level: "low" }),
      headers: { "Content-Type": "application/json" },
    });
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: "The name is too long." });
  });

  test("a recording is transcribed with the stock's names as a hint, and odd uploads are refused", async () => {
    const { db, deps } = setup();
    const ai = fakeAi({}, "two tins of chickpeas");
    const app = createApp({ ...deps, ai, matcher: new Matcher(db, ai) });
    upsertItem(db, { name: "gochujang", category: "tins and jars", location: "cupboard", level: "low" });
    const send = (type: string, bytes: number) =>
      app.request("/api/transcribe", {
        method: "POST",
        body: new Uint8Array(bytes),
        headers: { "Content-Type": type },
      });

    const ok = await send("audio/mp4", 64);
    expect(await ok.json()).toEqual({ text: "two tins of chickpeas" });
    expect(ai.transcribed).toHaveLength(1);
    expect(ai.transcribed[0]!.format).toBe("m4a");
    expect(ai.transcribed[0]!.prompt).toContain("gochujang");

    expect((await send("audio/webm;codecs=opus", 64)).status).toBe(200);
    expect(ai.transcribed[1]!.format).toBe("webm");
    expect((await send("video/mp4", 64)).status).toBe(400);
    expect((await send("audio/mp4", 0)).status).toBe(400);
  });

  test("a transcript with no words in it counts as nothing heard", async () => {
    const { db, deps } = setup();
    const ai = fakeAi({}, " . ");
    const app = createApp({ ...deps, ai, matcher: new Matcher(db, ai) });
    const response = await app.request("/api/transcribe", {
      method: "POST",
      body: new Uint8Array(64),
      headers: { "Content-Type": "audio/mp4" },
    });
    expect(await response.json()).toEqual({ text: "" });
  });

  test("planned meals still list when Mealie can't make their links", async () => {
    const mealie = fakeMealie();
    mealie.recipeUrl = async () => {
      throw new Error("Mealie is down");
    };
    const { db, deps } = setup({}, mealie);
    addMeal(db, { title: "Soup", source: "ai", mealieSlug: "soup", uses: [], mightNeed: [], ...planned }, []);
    const app = createApp({ ...deps, matcher: new Matcher(db, deps.ai) });
    const { meals } = (await (await app.request("/api/meals")).json()) as { meals: { title: string; mealieUrl: string }[] };
    expect(meals.map(({ title, mealieUrl }) => [title, mealieUrl])).toEqual([["Soup", ""]]);
  });
});

describe("suggestions", () => {
  const idea = (overrides: Record<string, unknown>) => ({
    title: "Chicken traybake",
    source: "ai",
    mealieSlug: null,
    searchQuery: null,
    summary: "Uses the chicken before Friday.",
    minutes: 40,
    servings: 2,
    mainIngredients: [],
    usesItemIds: [],
    mightNeed: ["sumac", "salt"],
    toBuy: [{ name: "red onions", category: "veg" }, { name: "salt", category: "other" }],
    ...overrides,
  });

  test("an idea says what it needs that stock doesn't have, even when the AI left it out", async () => {
    const { db, deps } = setup({
      meal_ideas: () => ({
        value: {
          ideas: [
            idea({
              title: "Pork noodle stir-fry",
              servings: 1,
              mainIngredients: ["pork mince", "noodles", "spring onions", "salt"],
              mightNeed: [],
              toBuy: [],
            }),
          ],
        },
      }),
    });
    upsertItem(db, { name: "pork sausages", category: "protein", location: "fridge", level: "plenty" });
    upsertItem(db, { name: "spring onions", category: "veg", location: "fridge", level: "plenty" });
    upsertItem(db, { name: "dried noodles", category: "carbs", location: "cupboard", level: "gone" });
    addPreference(db, "staple", "salt");
    const [result] = (await suggest(deps, "something for 1")).ideas;
    // Sausages aren't mince, and gone isn't in stock; the salt is a staple.
    expect(result!.mightNeed).toEqual(["pork mince", "noodles"]);
    expect(result!.servings).toBe(1);
  });

  test("past a use-by an item is left out of the ideas; past a best-before it's used first", async () => {
    const { db, deps, ai } = setup({ meal_ideas: () => ({ value: { ideas: [idea({})] } }) });
    const past = "2020-01-01";
    upsertItem(db, { name: "chicken thighs", category: "protein", location: "fridge", level: "plenty", useBy: past });
    upsertItem(db, { name: "spring onions", category: "veg", location: "fridge", level: "plenty", useBy: past });
    await suggest(deps, null);
    const prompt = ai.calls[0]!.user;
    expect(prompt).not.toContain("chicken thighs");
    expect(prompt).toContain(`spring onions (fridge, plenty, best before ${past})`);
  });

  test("unknown Mealie slugs and web ideas without a real page become recipes Cupboard writes", async () => {
    const mealie = fakeMealie([{ name: "Chilli", slug: "chilli", totalTime: null }]);
    const { db, deps } = setup(
      {
        meal_ideas: () => ({
          value: {
            ideas: [
              idea({ source: "mealie", mealieSlug: "chilli" }),
              idea({ source: "mealie", mealieSlug: "not-a-recipe" }),
              idea({ source: "web", searchQuery: "traybake" }),
            ],
          },
        }),
        // The answer names a URL the search never returned.
        recipe_page: () => ({ value: { found: true, url: "https://invented.example/r", title: "x" } }),
      },
      mealie,
    );
    addPreference(db, "staple", "salt");
    const result = await suggest(deps, null);
    expect(result.ideas.map((i) => i.source)).toEqual(["mealie", "ai", "ai"]);
    expect(result.ideas[2]!.url).toBeNull();
    expect(result.ideas[0]!.mightNeed).toEqual(["sumac"]);
    expect(result.ideas[0]!.toBuy).toEqual([{ name: "red onions", category: "veg" }]);
  });

  test("a web recipe Mealie can't import is written instead, and its needs join the list", async () => {
    const mealie = fakeMealie();
    mealie.failImport = true;
    const { db, deps, ai } = setup(
      {
        meal_ideas: () => ({ value: { ideas: [idea({ source: "web", searchQuery: "traybake" })] } }),
        recipe_page: () => ({
          value: { found: true, url: "https://www.bbcgoodfood.com/recipes/traybake", title: "Traybake" },
          citations: [{ url: "https://www.bbcgoodfood.com/recipes/traybake/", title: "", content: "" }],
        }),
        recipe: () => ({
          value: {
            name: "Chicken traybake",
            description: "",
            servings: 2,
            prepMinutes: 10,
            cookMinutes: 30,
            ingredients: ["4 chicken thighs"],
            steps: ["Roast."],
            notes: [],
          },
        }),
      },
      mealie,
    );
    addPreference(db, "staple", "salt");
    addPreference(db, "dislike", "coriander");
    const suggestions = await suggest(deps, "something with chicken");
    expect(suggestions.ideas[0]!.source).toBe("web");
    const meal = await pick(deps, suggestions.id, "i0", "2030-01-06");
    expect(meal.source).toBe("ai");
    expect(meal.mealieSlug).toBe("chicken-traybake");
    // The writer is told what the household never eats.
    expect(ai.calls.find((call) => call.name === "recipe")!.user).toContain("Never use: coriander");
    // Picked for a day: that day's dinner on Mealie's planner.
    expect(meal.plannedFor).toBe("2030-01-06");
    expect([...mealie.plan.values()]).toEqual([{ slug: "chicken-traybake", date: "2030-01-06" }]);
    expect(lines(buildList(db)).map((line) => [line.name, line.mealTitle])).toEqual([
      ["red onions", "Chicken traybake"],
    ]);
  });

  test("Mealie's planner follows a meal when it moves, is removed, or is cooked on another day", async () => {
    const mealie = fakeMealie();
    const { db, deps } = setup({}, mealie);
    const app = createApp({ ...deps, matcher: new Matcher(db, deps.ai) });
    const soup = addMeal(db, { title: "Soup", source: "ai", mealieSlug: "soup", uses: [], mightNeed: [], ...planned }, []);
    const stew = addMeal(db, { title: "Stew", source: "ai", mealieSlug: "stew", uses: [], mightNeed: [], ...planned }, []);
    const move = (id: number, plannedFor: string) =>
      app.request(`/api/meals/${id}`, {
        method: "PATCH",
        body: JSON.stringify({ plannedFor }),
        headers: { "Content-Type": "application/json" },
      });
    const plan = () => [...mealie.plan.values()].sort((a, b) => a.slug.localeCompare(b.slug));

    await move(soup.id, "2030-01-02");
    await move(soup.id, "2030-01-03");
    await move(stew.id, "2030-01-04");
    expect(plan()).toEqual([
      { slug: "soup", date: "2030-01-03" },
      { slug: "stew", date: "2030-01-04" },
    ]);

    expect((await app.request(`/api/meals/${stew.id}`, { method: "DELETE" })).status).toBe(200);
    expect(plan()).toEqual([{ slug: "soup", date: "2030-01-03" }]);

    // Cooked today rather than on the 3rd: made in Mealie, and the planner says when.
    await applyCook(deps, soup.id, []);
    expect(mealie.made).toEqual(["soup"]);
    expect(plan()).toEqual([{ slug: "soup", date: today(deps.config.timeZone) }]);
  });
});

describe("keeping stock true", () => {
  const json = { "Content-Type": "application/json" };
  const draftOf = (text: string) => ({ source: "speech" as const, transcript: [text], changes: [], preferences: [], unclear: [] });

  test("an update waits on the server for a day, until it's applied or discarded", async () => {
    const { db, deps } = setup();
    const app = createApp({ ...deps, matcher: new Matcher(db, deps.ai) });
    const stale = saveDraft(db, draftOf("yesterday's shop"));
    db.query("UPDATE drafts SET created_at = ? WHERE id = ?").run(new Date(Date.now() - 2 * 86_400_000).toISOString(), stale.id);
    const older = saveDraft(db, draftOf("out of milk"));
    const newer = saveDraft(db, draftOf("two tins of chickpeas"));
    const pending = async () => ((await (await app.request("/api/voice")).json()) as { draft: Draft | null }).draft;

    expect((await pending())?.id).toBe(newer.id);
    expect(((await (await app.request(`/api/voice/${older.id}`)).json()) as Draft).transcript).toEqual(["out of milk"]);
    expect((await app.request(`/api/voice/${stale.id}`)).status).toBe(404);

    expect((await app.request(`/api/voice/${newer.id}`, { method: "DELETE" })).status).toBe(200);
    expect((await app.request(`/api/voice/${newer.id}`)).status).toBe(404);
    expect((await pending())?.id).toBe(older.id);
    applyDraft(deps, older.id, { changes: [], preferences: [] });
    expect(await pending()).toBeNull();
  });

  test("checking an item as still right moves only when it was last checked", async () => {
    const { db, deps } = setup();
    const app = createApp({ ...deps, matcher: new Matcher(db, deps.ai) });
    const rice = upsertItem(db, { name: "rice", category: "carbs", location: "cupboard", level: "low" });
    db.query("UPDATE items SET updated_at = ? WHERE id = ?").run("2020-01-01T12:00:00.000Z", rice.id);

    const response = await app.request(`/api/items/${rice.id}/checked`, { method: "POST" });
    const checked = (await response.json()) as { level: string; updatedAt: string };
    expect(checked.level).toBe("low");
    expect(checked.updatedAt > "2020-01-02").toBe(true);
    expect((await app.request("/api/items/999/checked", { method: "POST" })).status).toBe(404);
  });

  test("something cooked that wasn't planned lowers stock from what was said, and leaves Mealie alone", async () => {
    const mealie = fakeMealie();
    let asked = "";
    const { db, deps } = setup(
      {
        cooked_levels: (options) => {
          asked = options.user;
          return { value: { changes: [{ itemId: chicken.id, to: "gone" }, { itemId: 999, to: "gone" }] } };
        },
      },
      mealie,
    );
    const chicken = upsertItem(db, { name: "chicken thighs", category: "protein", location: "fridge", level: "plenty" });
    const app = createApp({ ...deps, matcher: new Matcher(db, deps.ai) });

    const proposal = (await (
      await app.request("/api/cooked", { method: "POST", body: JSON.stringify({ dish: "a stir fry with the chicken" }), headers: json })
    ).json()) as CookProposal;
    expect(asked).toContain('"""a stir fry with the chicken"""');
    // Only real items come back, with their names and current levels.
    expect(proposal).toEqual({
      mealId: null,
      title: "a stir fry with the chicken",
      changes: [{ itemId: chicken.id, name: "chicken thighs", from: "plenty", to: "gone" }],
    });

    const applied = await app.request("/api/cooked/apply", {
      method: "POST",
      body: JSON.stringify({ changes: proposal.changes }),
      headers: json,
    });
    expect(applied.status).toBe(200);
    expect(getItem(db, chicken.id)?.level).toBe("gone");
    expect(mealie.made).toEqual([]);
    expect(db.query("SELECT COUNT(*) AS n FROM meals").get()).toEqual({ n: 0 });
  });
});

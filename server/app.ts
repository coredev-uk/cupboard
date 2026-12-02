import { Hono, type Context } from "hono";
import { serveStatic } from "hono/bun";
import { compress } from "hono/compress";
import { z } from "zod";
import {
  CATEGORIES,
  DATE_KINDS,
  LEVELS,
  LOCATIONS,
  PREFERENCE_KINDS,
  type ApiError,
  type MealsResponse,
  type PendingDraft,
  type Settings,
  type StockResponse,
  type Transcript,
} from "../shared/api.ts";
import { join } from "node:path";
import { AiError } from "./ai/openrouter.ts";
import {
  applyCook,
  applyDraft,
  applyUnplanned,
  correctCook,
  correctDraft,
  correctUnplanned,
  type Deps,
  FlowError,
  moveMeal,
  pick,
  plannedMeals,
  proposeCook,
  proposeUnplanned,
  removeMeal,
  startDraft,
  startReceiptDraft,
  suggest,
  USE_SOON_DAYS,
} from "./flows.ts";
import { buildList, currentShop, type Matcher } from "./list.ts";
import { SHOPS } from "./shops/index.ts";
import { MealieError } from "./mealie.ts";
import { nameKey } from "./names.ts";
import {
  addPreference,
  deleteDraft,
  deleteItem,
  deletePreference,
  getDraft,
  getItem,
  getSettings,
  latestDraft,
  listItems,
  listPlannedMeals,
  listPreferences,
  markItemChecked,
  markNeedDone,
  productsByKey,
  saveProduct,
  setItemListQuantity,
  setItemListSkipped,
  setNeedQuantity,
  setNeedSkipped,
  updateItem,
  updateSettings,
  upsertItem,
} from "./store.ts";
import { isIsoDate, today } from "./time.ts";

const isoDate = z.string().refine(isIsoDate, "must be a YYYY-MM-DD date");
const itemFields = {
  name: z.string().trim().min(1).max(80),
  category: z.enum(CATEGORIES),
  location: z.enum(LOCATIONS),
  level: z.enum(LEVELS),
  useBy: isoDate.nullable().optional(),
  dateKind: z.enum(DATE_KINDS).optional(),
  brand: z.string().trim().max(60).nullable().optional(),
};
const itemCreate = z.object(itemFields);
const itemPatch = z.object(itemFields).partial();
const text = z.object({ text: z.string().trim().min(1).max(2000) });
const dish = z.string().trim().min(1).max(300);
const stockChange = z.object({
  key: z.string(),
  action: z.enum(["add", "update", "remove"]),
  itemId: z.number().int().nullable(),
  name: itemFields.name,
  category: itemFields.category,
  location: itemFields.location,
  level: itemFields.level,
  useBy: isoDate.nullable(),
  dateKind: z.enum(DATE_KINDS),
  brand: z.string().trim().max(60).nullable(),
});
const preferenceChange = z.object({
  key: z.string(),
  action: z.enum(["add", "remove"]),
  kind: z.enum(PREFERENCE_KINDS),
  text: z.string().trim().min(1).max(200),
  preferenceId: z.number().int().nullable(),
});
const levelChange = z.object({
  itemId: z.number().int(),
  name: z.string(),
  from: z.enum(LEVELS),
  to: z.enum(LEVELS),
});
const minutes = z.number().int().min(5).max(600).nullable();

/** The recording types browsers produce, by the format name the transcription API takes. */
const AUDIO_FORMATS: Record<string, string> = {
  "audio/mp4": "m4a",
  "audio/x-m4a": "m4a",
  "audio/aac": "aac",
  "audio/webm": "webm",
  "audio/ogg": "ogg",
  "audio/wav": "wav",
  "audio/x-wav": "wav",
  "audio/mpeg": "mp3",
};
/** About ten minutes of compressed speech, or a phone photo; dictation is seconds. */
const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;
/** Receipt photos: what browsers send and vision models read (HEIC is converted in the browser). */
const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];

/** The Content-Type of a raw upload, without parameters. */
function mediaType(c: Context): string {
  return (c.req.header("content-type") ?? "").split(";")[0]!.trim().toLowerCase();
}

/** A raw upload (a recording or a photo), refused when empty or too big. */
async function upload(c: Context, what: string): Promise<Uint8Array> {
  const tooBig = `That ${what} is too big.`;
  if (Number(c.req.header("content-length") ?? 0) > MAX_UPLOAD_BYTES) throw new FlowError(tooBig);
  const data = new Uint8Array(await c.req.arrayBuffer());
  if (data.byteLength === 0) throw new FlowError(`The ${what} was empty. Try again.`);
  if (data.byteLength > MAX_UPLOAD_BYTES) throw new FlowError(tooBig);
  return data;
}

const FIELD_NAMES: Record<string, string> = {
  name: "The name",
  category: "The category",
  location: "The place",
  level: "The level",
  useBy: "The use-by date",
  brand: "The brand",
  text: "What you said",
  dish: "What you made",
  hint: "The hint",
  key: "The choice",
  keys: "The lines",
  quantity: "The quantity",
  url: "The link",
  title: "The title",
  price: "The price",
  weeknightMinutes: "The weeknight limit",
  weekendMinutes: "The weekend limit",
  shop: "The shop",
  kind: "The kind",
};

/** The first problem with a request body, as a sentence the web app can show as it is. */
function describeIssue(issue: z.core.$ZodIssue): string {
  const field = issue.path.filter((part) => typeof part === "string").at(-1);
  const label = (field && FIELD_NAMES[field]) ?? "Something in the request";
  switch (issue.code) {
    case "too_big":
      return issue.origin === "string" ? `${label} is too long.` : `${label} is too large.`;
    case "too_small":
      if (issue.origin === "string") return `${label} can't be empty.`;
      return issue.origin === "array" ? `${label} can't be empty.` : `${label} is too small.`;
    case "invalid_value":
      return `${label} isn't one of the allowed values.`;
    case "custom":
      return `${label} ${issue.message}.`;
    default:
      return `${label} is missing or not valid.`;
  }
}

async function body<T extends z.ZodType>(c: Context, schema: T): Promise<z.infer<T>> {
  const json = await c.req.json().catch(() => {
    throw new FlowError("The request body must be JSON.");
  });
  const result = schema.safeParse(json);
  if (!result.success) throw new FlowError(describeIssue(result.error.issues[0]!));
  return result.data;
}

function idParam(c: Context, name = "id"): number {
  const id = Number(c.req.param(name));
  if (!Number.isInteger(id) || id <= 0) throw new FlowError(`${name} must be a positive integer.`);
  return id;
}

/** `webDir`: the built web app (dist/web), served with an index.html fallback for its routes. */
export function createApp(deps: Deps & { matcher: Matcher }, webDir?: string) {
  const { db, config, matcher } = deps;

  const settings = (): Settings => ({
    ...getSettings(db),
    preferences: listPreferences(db),
    shops: SHOPS.map(({ id, name }) => ({ id, name })),
    model: deps.ai.model,
    mealieUrl: config.mealie.publicUrl ?? "",
  });

  /** A list line key names a stock item (`item:<id>`) or a meal's need (`need:<id>`). */
  const lineRef = (key: string) => {
    const match = /^(item|need):(\d+)$/.exec(key);
    if (!match) throw new FlowError("Unknown list line.", 404);
    return { kind: match[1] as "item" | "need", id: Number(match[2]) };
  };
  const lineName = (key: string): string => {
    const line = buildList(db)
      .groups.flatMap((group) => group.lines)
      .find((candidate) => candidate.key === key);
    if (!line) throw new FlowError("That line isn't on the list any more.", 404);
    return line.name;
  };

  const api = new Hono()
    .get("/health", (c) => c.json({ ok: true }))

    .get("/stock", (c) =>
      c.json<StockResponse>({
        items: listItems(db),
        today: today(config.timeZone),
        useSoonDays: USE_SOON_DAYS,
      }),
    )
    .post("/items", async (c) => c.json(upsertItem(db, await body(c, itemCreate)), 201))
    .patch("/items/:id", async (c) => {
      const item = updateItem(db, idParam(c), await body(c, itemPatch));
      if (!item) throw new FlowError("No such item.", 404);
      return c.json(item);
    })
    .delete("/items/:id", (c) => {
      if (!deleteItem(db, idParam(c))) throw new FlowError("No such item.", 404);
      return c.json({ ok: true });
    })
    .post("/items/:id/checked", (c) => {
      const item = markItemChecked(db, idParam(c));
      if (!item) throw new FlowError("No such item.", 404);
      return c.json(item);
    })

    .post("/transcribe", async (c) => {
      const format = AUDIO_FORMATS[mediaType(c)];
      if (!format) throw new FlowError("That recording isn't in a format Cupboard can read.");
      const audio = await upload(c, "recording");
      // What's in stock is what's likely to be said, so it steers the spelling.
      const names = [...new Set(listItems(db).map((item) => item.name))].slice(0, 60);
      const prompt = `A household's kitchen stock update, British English.${names.length ? ` Items: ${names.join(", ")}.` : ""}`;
      const heard = await deps.ai.transcribe(audio, format, prompt);
      // Speech models answer noise with a lone full stop or similar; no words means nothing heard.
      return c.json<Transcript>({ text: /[\p{L}\p{N}]/u.test(heard) ? heard : "" });
    })
    .post("/voice", async (c) => c.json(await startDraft(deps, (await body(c, text)).text)))
    .get("/voice", (c) => c.json<PendingDraft>({ draft: latestDraft(db) }))
    .get("/voice/:id", (c) => {
      const draft = getDraft(db, idParam(c));
      if (!draft) throw new FlowError("That update has expired; say it again.", 404);
      return c.json(draft);
    })
    .delete("/voice/:id", (c) => {
      deleteDraft(db, idParam(c));
      return c.json({ ok: true });
    })
    .post("/receipt", async (c) => {
      const mime = mediaType(c);
      if (!IMAGE_TYPES.includes(mime)) throw new FlowError("That photo isn't in a format Cupboard can read.");
      return c.json(await startReceiptDraft(deps, { mime, data: await upload(c, "photo") }));
    })
    .post("/voice/:id/correct", async (c) => {
      const input = await body(
        c,
        z.object({
          text: text.shape.text,
          changes: z.array(stockChange).optional(),
          preferences: z.array(preferenceChange).optional(),
        }),
      );
      const current =
        input.changes && input.preferences
          ? { changes: input.changes, preferences: input.preferences }
          : undefined;
      return c.json(await correctDraft(deps, idParam(c), input.text, current));
    })
    .post("/voice/:id/apply", async (c) => {
      const input = await body(
        c,
        z.object({ changes: z.array(stockChange), preferences: z.array(preferenceChange) }),
      );
      return c.json({ items: applyDraft(deps, idParam(c), input) });
    })

    .post("/suggest", async (c) => {
      const { hint } = await body(c, z.object({ hint: z.string().trim().max(300).nullish() }));
      return c.json(await suggest(deps, hint || null));
    })
    .post("/suggest/:id/pick", async (c) => {
      const { key, plannedFor } = await body(c, z.object({ key: z.string(), plannedFor: isoDate.optional() }));
      return c.json(await pick(deps, idParam(c), key, plannedFor ?? today(config.timeZone)));
    })
    .get("/meals", async (c) =>
      c.json({
        meals: await plannedMeals(deps, listPlannedMeals(db)),
        today: today(config.timeZone),
      } satisfies MealsResponse),
    )
    .patch("/meals/:id", async (c) => {
      const { plannedFor } = await body(c, z.object({ plannedFor: isoDate }));
      return c.json(await moveMeal(deps, idParam(c), plannedFor));
    })
    .delete("/meals/:id", async (c) => {
      await removeMeal(deps, idParam(c));
      return c.json({ ok: true });
    })
    .post("/meals/:id/cooked", async (c) => c.json(await proposeCook(deps, idParam(c))))
    .post("/meals/:id/cooked/correct", async (c) => {
      const input = await body(
        c,
        z.object({ text: text.shape.text, changes: z.array(levelChange) }),
      );
      return c.json(await correctCook(deps, idParam(c), input.changes, input.text));
    })
    .post("/meals/:id/cooked/apply", async (c) => {
      const { changes } = await body(c, z.object({ changes: z.array(levelChange) }));
      return c.json({ items: await applyCook(deps, idParam(c), changes) });
    })
    .post("/cooked", async (c) => {
      const input = await body(c, z.object({ dish }));
      return c.json(await proposeUnplanned(deps, input.dish));
    })
    .post("/cooked/correct", async (c) => {
      const input = await body(c, z.object({ dish, text: text.shape.text, changes: z.array(levelChange) }));
      return c.json(await correctUnplanned(deps, input.dish, input.changes, input.text));
    })
    .post("/cooked/apply", async (c) => {
      const { changes } = await body(c, z.object({ changes: z.array(levelChange) }));
      return c.json({ items: applyUnplanned(deps, changes) });
    })

    .get("/list", (c) => c.json(buildList(db)))
    .post("/list/match", async (c) => {
      const { keys } = await body(c, z.object({ keys: z.array(z.string()).optional() }));
      matcher.enqueue(keys);
      return c.json(buildList(db));
    })
    .patch("/list/lines/:key", async (c) => {
      const { quantity } = await body(c, z.object({ quantity: z.number().int().min(1).max(99) }));
      const { kind, id } = lineRef(c.req.param("key"));
      const ok = kind === "item" ? setItemListQuantity(db, id, quantity) : setNeedQuantity(db, id, quantity);
      if (!ok) throw new FlowError("That line isn't on the list any more.", 404);
      return c.json(buildList(db));
    })
    .put("/list/lines/:key/product", async (c) => {
      const input = await body(
        c,
        z.object({
          url: z.string().trim(),
          title: z.string().trim().max(200).nullish(),
          price: z.number().int().min(0).max(100_000).nullish(),
        }),
      );
      const shop = currentShop(db);
      const productId = shop.productId(input.url);
      if (!productId) throw new FlowError(`That isn't a ${shop.name} product link.`);
      const name = lineName(c.req.param("key"));
      saveProduct(db, shop.id, nameKey(name), {
        shopProductId: productId,
        title: input.title || name,
        url: shop.productUrl(productId),
        price: input.price ?? null,
        priceSeenAt: input.price == null ? null : new Date().toISOString(),
        origin: "manual",
      });
      return c.json(buildList(db));
    })
    .post("/list/lines/:key/choose", async (c) => {
      const { url } = await body(c, z.object({ url: z.string() }));
      const shop = currentShop(db);
      const key = nameKey(lineName(c.req.param("key")));
      const entry = productsByKey(db, shop.id).get(key);
      const chosen = entry?.alternatives.find((product) => product.url === url);
      if (!entry || !chosen) throw new FlowError("That product isn't one of the alternatives.", 404);
      const rest = entry.alternatives.filter((product) => product.url !== url);
      saveProduct(db, shop.id, key, chosen, entry.product ? [entry.product, ...rest] : rest);
      return c.json(buildList(db));
    })
    .post("/list/bought", async (c) => {
      const { keys } = await body(c, z.object({ keys: z.array(z.string()).min(1) }));
      db.transaction(() => {
        for (const key of keys) {
          const { kind, id } = lineRef(key);
          if (kind === "item") {
            if (getItem(db, id)) updateItem(db, id, { level: "plenty" });
          } else {
            markNeedDone(db, id);
          }
        }
      })();
      return c.json(buildList(db));
    })
    .delete("/list/lines/:key", (c) => {
      const key = c.req.param("key");
      lineName(key); // 404 when it isn't on the list.
      const { kind, id } = lineRef(key);
      if (kind === "item") setItemListSkipped(db, id, true);
      else setNeedSkipped(db, id, true);
      return c.json(buildList(db));
    })
    .post("/list/lines/:key/restore", (c) => {
      const { kind, id } = lineRef(c.req.param("key"));
      const ok = kind === "item" ? setItemListSkipped(db, id, false) : setNeedSkipped(db, id, false);
      if (!ok) throw new FlowError("That line can't come back: its item or meal has gone.", 404);
      return c.json(buildList(db));
    })

    .get("/settings", (c) => c.json(settings()))
    .patch("/settings", async (c) => {
      const patch = await body(
        c,
        z.object({
          weeknightMinutes: minutes.optional(),
          weekendMinutes: minutes.optional(),
          shop: z
            .string()
            .refine((id) => SHOPS.some((shop) => shop.id === id), "is not a known shop")
            .optional(),
        }),
      );
      updateSettings(db, patch);
      return c.json(settings());
    })
    .post("/preferences", async (c) => {
      const input = await body(
        c,
        z.object({ kind: z.enum(PREFERENCE_KINDS), text: z.string().trim().min(1).max(200) }),
      );
      addPreference(db, input.kind, input.text);
      return c.json(settings());
    })
    .delete("/preferences/:id", (c) => {
      if (!deletePreference(db, idParam(c))) throw new FlowError("No such preference.", 404);
      return c.json(settings());
    });

  const app = new Hono();
  app.use(compress());
  app.route("/api", api);
  if (webDir) {
    // Vite fingerprints everything under /assets, so it can be cached for good.
    app.use("/assets/*", async (c, next) => {
      await next();
      if (c.res.ok) c.header("Cache-Control", "public, max-age=31536000, immutable");
    });
    app.use("*", async (c, next) => (c.req.path.startsWith("/api/") ? next() : serveStatic({ root: webDir })(c, next)));
    // Every other path is a route of the web app.
    const index = Bun.file(join(webDir, "index.html"));
    app.get("*", async (c, next) => {
      if (c.req.path.startsWith("/api/")) return next();
      c.header("Cache-Control", "no-cache");
      return c.html(await index.text());
    });
  }
  app.notFound((c) =>
    c.req.path.startsWith("/api/") ? c.json<ApiError>({ error: "Not found." }, 404) : c.text("Not found", 404),
  );
  app.onError((error, c) => {
    if (error instanceof FlowError) return c.json<ApiError>({ error: error.message }, error.status);
    if (error instanceof AiError || error instanceof MealieError) {
      const status = error.status === 404 ? 404 : error.status === 503 ? 503 : 502;
      return c.json<ApiError>({ error: error.message }, status);
    }
    console.error(error);
    return c.json<ApiError>({ error: "Something went wrong on the server." }, 500);
  });
  return app;
}

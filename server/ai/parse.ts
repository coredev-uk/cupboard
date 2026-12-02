import { z } from "zod";
import {
  CATEGORIES,
  DATE_KINDS,
  LEVELS,
  LOCATIONS,
  PREFERENCE_KINDS,
  type Item,
  type Preference,
  type PreferenceChange,
  type StockChange,
} from "../../shared/api.ts";
import type { Ai } from "./openrouter.ts";

export const parseSchema = z.object({
  changes: z.array(
    z.object({
      action: z.enum(["add", "update", "remove"]),
      itemId: z.number().int().nullable(),
      name: z.string().min(1),
      category: z.enum(CATEGORIES),
      location: z.enum(LOCATIONS),
      level: z.enum(LEVELS),
      useBy: z.string().nullable(),
      dateKind: z.enum(DATE_KINDS),
      brand: z.string().nullable(),
    }),
  ),
  preferences: z.array(
    z.object({
      action: z.enum(["add", "remove"]),
      kind: z.enum(PREFERENCE_KINDS),
      text: z.string().min(1),
      preferenceId: z.number().int().nullable(),
    }),
  ),
  unclear: z.array(z.string()),
});
export type ParseResult = z.infer<typeof parseSchema>;

const SYSTEM = `You keep a household's kitchen stock list for Cupboard, a pantry app in a UK household.
The user speaks or dictates updates; you turn them into changes to the list. British English.

Stock is tracked loosely, never as exact quantities. Every item has one level:
- plenty: enough for a meal or more ("two tins", "a pack", "half a bag of rice", "bought more", "a full jar")
- low: a bit left ("nearly gone", "running low", "the last one", "a few left")
- gone: none left ("out of", "used up", "finished", "ran out")

Each item has a location: fridge, freezer or cupboard (cupboard covers dry goods, tins, jars,
bread, fruit bowl, anything at room temperature). Guess sensibly: raw meat, dairy and fresh veg go
in the fridge unless frozen is said.

Use-by dates are for fridge items only, as YYYY-MM-DD. Resolve relative dates ("use by Friday",
"tomorrow", "the 12th") against today's date given below; a weekday means the next one on or after
today. Freezer and cupboard items always have useBy null.

Every item also has a dateKind, what its date means on a UK label, even when it has no date:
- use-by: a safety date. Raw meat and fish, sausages and bacon, milk and cream, soft cheese,
  yoghurt, fresh pasta, cooked leftovers and ready meals.
- best-before: a quality date. Fruit and veg, salad, bread, hard cheese, butter, eggs, jars,
  sauces, and everything frozen or in the cupboard.
If the user says which ("best before Friday"), follow them.

Rules:
- Merge, never duplicate: when the user mentions something already on the list, return an "update"
  with that item's itemId (same food, even if worded differently: "chicken thighs" and "the
  chicken" when there is one chicken item). "add" is only for food not on the list (itemId null).
- An itemId only ever goes to the same food. A different food that shares a word is an "add":
  "tomato puree" is not "cherry tomatoes", "chicken stock" is not "chicken thighs". On an
  update, keep the item's name exactly as listed unless the user says to rename it.
- "out of milk" is an update to gone, not a removal. "remove" (with itemId) is only for when the user
  says to stop tracking something or it was a mistake.
- Keep names short and generic, lower case except proper nouns: "chickpeas", "basmati rice",
  "chicken thighs", "cheddar". No quantities and no brands in names.
- Brands: when the user names one (a maker or a shop's own range: "Heinz beans", "Tesco Finest
  sausages", "Lurpak"), put it in brand as written and keep the name generic. A brand the item
  already has stays unless the user names a different one; return it as it is. Otherwise null.
- Only include items the user actually mentioned. Unchanged items are left out.
- Preferences: "I don't like olives" adds a dislike; "we always have garlic" adds a staple (assumed
  in stock, never bought); other lasting cooking notes ("no spicy food on weeknights") are notes.
  To remove one, give its preferenceId.
- Anything you couldn't make sense of goes in "unclear" as a short plain sentence; never guess
  wildly.
- Categories: ${CATEGORIES.join(", ")}.`;

interface ParseContext {
  today: string;
  weekday: string;
  items: Item[];
  preferences: Preference[];
}

function contextBlock({ today, weekday, items, preferences }: ParseContext): string {
  const stock = items.length
    ? items
        .map(
          (item) =>
            `- id ${item.id}: ${item.name}${item.brand ? ` [brand: ${item.brand}]` : ""} (${item.location}, ${item.category}, ${item.level}, ${item.dateKind}${item.useBy ? ` ${item.useBy}` : ""})`,
        )
        .join("\n")
    : "(empty)";
  const prefs = preferences.length
    ? preferences.map((p) => `- id ${p.id}: ${p.kind}: ${p.text}`).join("\n")
    : "(none)";
  return `Today is ${weekday} ${today}.\n\nCurrent stock:\n${stock}\n\nPreferences:\n${prefs}`;
}

export async function parseUpdate(ai: Ai, context: ParseContext, text: string): Promise<ParseResult> {
  const { value } = await ai.ask({
    name: "stock_update",
    schema: parseSchema,
    system: SYSTEM,
    user: `${contextBlock(context)}\n\nThe user said:\n"""${text}"""`,
  });
  return value;
}

export const receiptSchema = parseSchema.extend({ shop: z.string(), summary: z.string() });
export type ReceiptResult = z.infer<typeof receiptSchema>;

const RECEIPT = `This time there is no speech: the user sends a photo of a shop receipt for what they just
bought, and you turn it into the same changes.
- Every food and drink line, and kitchen consumables (foil, bin bags, washing-up liquid: household),
  is an item at level plenty: an "update" when it is already on the list (same food), else an "add".
- Receipt lines are abbreviated ("TSCO CHKN THGHS 1KG", "ALL BTR CRSNT"): expand them into the short
  generic names above, naming the food rather than the product ("LURPAK SPREADBL" is butter).
- Skip anything that isn't kept in the kitchen: carrier bags and bags for life, deposits,
  discounts and savings, loyalty-card lines, totals, payment and VAT lines. A line bought more
  than once is still one item.
- Brands: keep a maker's brand printed on the line ("HEINZ", "LURPAK") and a named range ("FINEST",
  "TASTE THE DIFFERENCE": the shop's range, e.g. "Tesco Finest"). A line that only carries the
  shop's own name ("TESCO", "TSCO", "SAINSBURY'S") is its plain own brand: brand null. The one
  exception is a shop that only sells its own products (M&S, Aldi, Lidl), where every line gets
  the shop as brand. Keep an item's existing brand when the line doesn't name another.
- Receipts carry no use-by dates: useBy null, dateKind by the kind of food.
- Lines you can't read or place go in "unclear", quoted as printed.
- preferences: always empty.
- shop: the shop's name as on the receipt, without the store type ("Tesco", not "Tesco Express").
- summary: the shop and the date printed on the receipt, e.g. "Tesco, 1 Dec".`;

/** A receipt photo, read into changes like a spoken update. */
export async function parseReceipt(
  ai: Ai,
  context: ParseContext,
  image: { mime: string; data: Uint8Array },
): Promise<ReceiptResult> {
  const { value } = await ai.ask({
    name: "receipt_update",
    schema: receiptSchema,
    system: `${SYSTEM}\n\n${RECEIPT}`,
    user: `${contextBlock(context)}\n\nThe receipt is attached.`,
    images: [image],
    // A long shop is a lot of lines.
    maxTokens: 12000,
  });
  return value;
}

/** A spoken correction to a draft: the full revised set comes back, not a delta. */
export async function correctUpdate(
  ai: Ai,
  context: ParseContext,
  transcript: string[],
  current: { changes: Omit<StockChange, "before">[]; preferences: PreferenceChange[] },
  correction: string,
): Promise<ParseResult> {
  const proposed = JSON.stringify(
    {
      changes: current.changes.map(
        ({ action, itemId, name, category, location, level, useBy, dateKind, brand }) => ({
          action,
          itemId,
          name,
          category,
          location,
          level,
          useBy,
          dateKind,
          brand,
        }),
      ),
      preferences: current.preferences.map(({ action, kind, text, preferenceId }) => ({
        action,
        kind,
        text,
        preferenceId,
      })),
    },
    null,
    2,
  );
  const { value } = await ai.ask({
    name: "stock_update",
    schema: parseSchema,
    system: SYSTEM,
    user: `${contextBlock(context)}

The user said:
${transcript.map((line) => `"""${line}"""`).join("\n")}

You proposed these changes (they may have edited them since):
${proposed}

Now the user corrects you:
"""${correction}"""

Return the complete revised set of changes and preferences with the correction applied. Keep
every proposed change the correction doesn't touch exactly as it is.`,
  });
  return value;
}

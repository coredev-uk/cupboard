import { z } from "zod";
import { LEVELS, type Item, type LevelChange } from "../../shared/api.ts";
import type { Ai } from "./openrouter.ts";

const proposalSchema = z.object({
  changes: z.array(z.object({ itemId: z.number().int(), to: z.enum(LEVELS) })),
});

const SYSTEM = `A meal was just cooked. You propose how the household's stock levels changed, for
Cupboard, their pantry app. Levels are loose: plenty (enough for a meal or more), low (a bit left),
gone (none left).

- Only include stock items the recipe actually used. Never staples (salt, pepper, oil).
- A single pack, tin or portion used whole goes to gone (a pack of chicken thighs for a
  traybake: plenty → gone). Part of a big bag or jar drops one step at most (rice: plenty → low,
  or stays plenty when only a little was used). Low and used goes to gone.
- Levels only ever go down or stay the same.`;

interface CookContext {
  title: string;
  /** Planned meals have a recipe; an unplanned one is only what the user said they made. */
  described: boolean;
  ingredients: string[];
  uses: number[];
  items: Item[];
}

function prompt({ title, described, ingredients, uses, items }: CookContext): string {
  const stock = items
    .filter((item) => item.level !== "gone")
    .map(
      (item) =>
        `- id ${item.id}: ${item.name} (${item.location}, ${item.level})${uses.includes(item.id) ? " [planned for this meal]" : ""}`,
    )
    .join("\n");
  const meal = described
    ? `Not a planned meal. The user describes what they made:
"""${title}"""
Go by the dish and anything it names; include only stock it would plainly use.`
    : `Cooked: ${title}
Recipe ingredients:
${ingredients.map((line) => `- ${line}`).join("\n") || "(not available; go by the title and the planned items)"}`;
  return `${meal}

Stock before cooking:
${stock || "(nothing)"}`;
}

/** Keeps the AI's changes that name a real item, and fills in names and current levels. */
function toLevelChanges(raw: z.infer<typeof proposalSchema>, items: Item[]): LevelChange[] {
  const byId = new Map(items.map((item) => [item.id, item]));
  const seen = new Set<number>();
  const changes: LevelChange[] = [];
  for (const { itemId, to } of raw.changes) {
    const item = byId.get(itemId);
    if (!item || seen.has(itemId)) continue;
    seen.add(itemId);
    changes.push({ itemId, name: item.name, from: item.level, to });
  }
  return changes;
}

export async function proposeCooked(ai: Ai, context: CookContext): Promise<LevelChange[]> {
  const { value } = await ai.ask({
    name: "cooked_levels",
    schema: proposalSchema,
    system: SYSTEM,
    user: prompt(context),
    maxTokens: 1500,
  });
  return toLevelChanges(value, context.items);
}

export async function correctCooked(
  ai: Ai,
  context: CookContext,
  current: LevelChange[],
  correction: string,
): Promise<LevelChange[]> {
  const proposed = current.map(({ itemId, name, to }) => `- id ${itemId}: ${name} → ${to}`).join("\n");
  const { value } = await ai.ask({
    name: "cooked_levels",
    schema: proposalSchema,
    system: SYSTEM,
    user: `${prompt(context)}

You proposed (the user may have adjusted it since):
${proposed || "(no changes)"}

The user corrects you:
"""${correction}"""

Return the complete revised list with the correction applied; keep every other change as it is.`,
    maxTokens: 1500,
  });
  return toLevelChanges(value, context.items);
}

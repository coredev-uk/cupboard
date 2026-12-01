import { tesco } from "./tesco.ts";
import type { Shop } from "./types.ts";

/** Every shop integration; the first is the default. */
export const SHOPS: readonly Shop[] = [tesco];

/** The shop with this id, falling back to the default (a removed integration's id). */
export function shopById(id: string): Shop {
  return SHOPS.find((shop) => shop.id === id) ?? SHOPS[0]!;
}

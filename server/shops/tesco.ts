import type { Shop } from "./types.ts";
import { webLookup } from "./web-lookup.ts";

// tesco.com turns automated browsers away, so products are found through a web search instead:
// the product pages are indexed, prices included.

const PRODUCT_PATH = /^https:\/\/www\.tesco\.com\/(?:groceries|shop)\/en-GB\/products\/(\d+)/;

export const tesco: Shop = {
  id: "tesco",
  name: "Tesco",
  productId: (url) => PRODUCT_PATH.exec(url.trim())?.[1] ?? null,
  productUrl: (productId) => `https://www.tesco.com/groceries/en-GB/products/${productId}`,
  searchUrl: (query) =>
    `https://www.tesco.com/groceries/en-GB/search?query=${encodeURIComponent(query)}`,
  lookup: (ai, name, chosenElsewhere) =>
    webLookup(ai, { ...tesco, domain: "tesco.com" }, name, chosenElsewhere),
};

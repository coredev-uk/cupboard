import { z } from "zod";
import type { Product } from "../../shared/api.ts";
import type { Ai } from "../ai/openrouter.ts";

const candidatesSchema = z.object({
  products: z.array(
    z.object({
      url: z.string(),
      title: z.string().min(1),
      pricePence: z.number().int().nullable(),
    }),
  ),
});

export interface WebLookupShop {
  name: string;
  /** Searched and trusted: product pages must be on it. */
  domain: string;
  productId(url: string): string | null;
  productUrl(productId: string): string;
}

/**
 * Finds a shop's products through OpenRouter's web search (Exa), for shops whose sites can't be
 * read directly. Only product pages the search really returned are kept, so the AI can't invent
 * a product or a link.
 */
export async function webLookup(
  ai: Ai,
  shop: WebLookupShop,
  name: string,
  chosenElsewhere: string[],
): Promise<Product[]> {
  const { value, citations } = await ai.ask({
    name: "shop_products",
    schema: candidatesSchema,
    system: `You match a shopping-list item to ${shop.name} (${shop.domain}) grocery products for a UK household.
From the search results only, list up to 4 ${shop.name} product pages that fit the item, best match first:
an ordinary pack size for a household, own-brand or mainstream unless the item names a brand.
When the item names a brand, only that brand's products fit; if the shop doesn't sell it, list none.
Give each page's URL exactly as in the results, its product title, and its price in pence when the
result shows one (£1.25 → 125), else null. Never invent a URL or a price.`,
    user: `Item: ${name}
${chosenElsewhere.length ? `Products the household has chosen for other items (a hint to their taste): ${chosenElsewhere.slice(0, 8).join("; ")}` : ""}
Search: ${shop.domain} ${name}`,
    web: { engine: "exa", maxResults: 8, includeDomains: [shop.domain] },
    maxTokens: 800,
  });

  const citedIds = new Set(
    citations.map((citation) => shop.productId(citation.url)).filter((id) => id !== null),
  );
  const seenAt = new Date().toISOString();
  const products: Product[] = [];
  for (const candidate of value.products) {
    const id = shop.productId(candidate.url);
    if (!id || !citedIds.has(id) || products.some((p) => p.shopProductId === id)) continue;
    products.push({
      shopProductId: id,
      title: candidate.title,
      url: shop.productUrl(id),
      price: candidate.pricePence,
      priceSeenAt: candidate.pricePence === null ? null : seenAt,
      origin: "lookup",
    });
  }
  return products;
}

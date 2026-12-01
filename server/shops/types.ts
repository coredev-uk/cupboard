import type { Product, ShopInfo } from "../../shared/api.ts";
import type { Ai } from "../ai/openrouter.ts";

/**
 * A shop the list can be for. Adding one is a module in this folder listed in `index.ts`:
 * it recognises its own product links, links a search, and finds products for an item name.
 */
export interface Shop extends ShopInfo {
  /** The shop's product id from one of its product URLs, or null when the URL isn't one. */
  productId(url: string): string | null;
  /** The canonical product page for an id. */
  productUrl(productId: string): string;
  /** A search for a name on the shop's site. */
  searchUrl(query: string): string;
  /**
   * Candidate products for an item, best first; `chosenElsewhere` are titles of products the
   * household picked for other items (a hint to their taste). Never invents a product.
   */
  lookup(ai: Ai, name: string, chosenElsewhere: string[]): Promise<Product[]>;
}

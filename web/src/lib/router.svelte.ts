// A very small history router: paths in, a matched screen out.

export type Route =
  | { name: "stock" }
  | { name: "confirm"; id: number }
  | { name: "cook" }
  | { name: "cooked"; mealId: number }
  /** Something cooked that wasn't planned, as the user described it. */
  | { name: "made"; dish: string }
  | { name: "list" }
  | { name: "settings" }
  | { name: "missing" };

export function match(path: string): Route {
  const clean = path.replace(/\/+$/, "") || "/";
  if (clean === "/") return { name: "stock" };
  if (clean === "/cook") return { name: "cook" };
  if (clean === "/list") return { name: "list" };
  if (clean === "/settings") return { name: "settings" };
  const update = /^\/update\/(\d+)$/.exec(clean);
  if (update) return { name: "confirm", id: Number(update[1]) };
  const cooked = /^\/cook\/(\d+)\/cooked$/.exec(clean);
  if (cooked) return { name: "cooked", mealId: Number(cooked[1]) };
  const made = /^\/cook\/made\/(.+)$/.exec(clean);
  if (made) {
    try {
      return { name: "made", dish: decodeURIComponent(made[1]!) };
    } catch {
      return { name: "missing" };
    }
  }
  return { name: "missing" };
}

const state = $state({ path: location.pathname });

export const router = {
  get path() {
    return state.path;
  },
  get route(): Route {
    return match(state.path);
  },
};

export function navigate(to: string, options: { replace?: boolean } = {}): void {
  if (to === state.path) {
    window.scrollTo(0, 0);
    return;
  }
  if (options.replace) history.replaceState(null, "", to);
  else history.pushState(null, "", to);
  state.path = to;
  window.scrollTo(0, 0);
}

window.addEventListener("popstate", () => {
  state.path = location.pathname;
});

// Plain <a href="/cook"> links stay in the app.
document.addEventListener("click", (event) => {
  if (event.defaultPrevented || event.button !== 0) return;
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  const anchor = (event.target as Element | null)?.closest("a");
  if (!anchor || anchor.target || anchor.hasAttribute("download")) return;
  const url = new URL(anchor.href, location.href);
  if (url.origin !== location.origin || url.pathname.startsWith("/api")) return;
  event.preventDefault();
  navigate(url.pathname);
});

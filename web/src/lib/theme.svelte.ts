// Appearance: follow the device, or force light or dark. Stored on this device only.

export type ThemeChoice = "system" | "light" | "dark";

const KEY = "cupboard-theme";
const GROUND = { light: "#f3f1ea", dark: "#151920" } as const;

function read(): ThemeChoice {
  try {
    const stored = localStorage.getItem(KEY);
    if (stored === "light" || stored === "dark") return stored;
  } catch {
    // Storage can be blocked; fall back to the device setting.
  }
  return "system";
}

export const theme = $state<{ choice: ThemeChoice }>({ choice: read() });

export function setTheme(choice: ThemeChoice): void {
  theme.choice = choice;
  try {
    if (choice === "system") localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, choice);
  } catch {
    // The choice still applies for this session.
  }

  const root = document.documentElement;
  if (choice === "system") delete root.dataset.theme;
  else root.dataset.theme = choice;

  const metas = document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]');
  metas.forEach((meta, index) => {
    if (choice === "system") {
      meta.content = index === 0 ? GROUND.light : GROUND.dark;
      meta.media = index === 0 ? "(prefers-color-scheme: light)" : "(prefers-color-scheme: dark)";
    } else {
      meta.content = GROUND[choice];
      meta.removeAttribute("media");
    }
  });
}

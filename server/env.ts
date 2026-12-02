import { join } from "node:path";

function trimSlash(url: string): string {
  return url.replace(/\/+$/, "");
}

/** Read once at startup; tests build their own with `loadConfig(overrides)`. */
export interface Config {
  port: number;
  dataDir: string;
  dbPath: string;
  openRouter: {
    baseUrl: string;
    apiKey: string | null;
    model: string;
    /** Writes the recipes Cupboard saves to Mealie: read and cooked from, so worth a stronger model. */
    recipeModel: string;
    /** Speech-to-text model for recorded dictation. */
    transcribeModel: string;
  };
  mealie: {
    /** Where the server reaches Mealie. */
    url: string | null;
    /** Where the user's browser reaches Mealie, for links. */
    publicUrl: string | null;
    token: string | null;
  };
  timeZone: string;
}

export function loadConfig(env: Record<string, string | undefined> = process.env): Config {
  const dataDir = env.DATA_DIR ?? "data";
  const mealieUrl = env.MEALIE_URL ? trimSlash(env.MEALIE_URL) : null;
  return {
    port: Number(env.PORT ?? 3000),
    dataDir,
    dbPath: join(dataDir, "cupboard.db"),
    openRouter: {
      baseUrl: trimSlash(env.OPENROUTER_BASE_URL ?? "https://openrouter.ai/api/v1"),
      apiKey: env.OPENROUTER_API_KEY || null,
      model: env.OPENROUTER_MODEL || "anthropic/claude-haiku-5.5",
      recipeModel: env.OPENROUTER_RECIPE_MODEL || "anthropic/claude-sonnet-5.5",
      transcribeModel: env.OPENROUTER_TRANSCRIBE_MODEL || "openai/whisper-large-v3-turbo",
    },
    mealie: {
      url: mealieUrl,
      publicUrl: env.MEALIE_PUBLIC_URL ? trimSlash(env.MEALIE_PUBLIC_URL) : mealieUrl,
      token: env.MEALIE_API_TOKEN || null,
    },
    timeZone: env.TZ || "Europe/London",
  };
}

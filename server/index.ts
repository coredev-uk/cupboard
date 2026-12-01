import { existsSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { createOpenRouter } from "./ai/openrouter.ts";
import { createApp } from "./app.ts";
import { openDb } from "./db.ts";
import { loadConfig } from "./env.ts";
import { Matcher } from "./list.ts";
import { createMealie } from "./mealie.ts";
import { resetPendingMatches } from "./store.ts";

const config = loadConfig();
const db = openDb(config.dbPath);
resetPendingMatches(db);

const ai = createOpenRouter(config.openRouter);
const mealie = createMealie(config.mealie);
const matcher = new Matcher(db, ai);

// The compiled binary carries the web app beside it (/app/web); `bun server/index.ts` uses the
// last `vite build` in dist/web, and in development Vite serves it instead.
const webDir = [join(dirname(process.execPath), "web"), resolve("dist/web")].find((dir) =>
  existsSync(join(dir, "index.html")),
);

const app = createApp({ db, ai, mealie, config, matcher }, webDir);

const server = Bun.serve({
  port: config.port,
  fetch: app.fetch,
  // Suggestions and recipe imports wait on the AI and Mealie for a while.
  idleTimeout: 120,
});
console.log(
  `Cupboard listening on :${server.port} (data ${config.dbPath}, model ${config.openRouter.model}${webDir ? `, web ${webDir}` : ", no web build"})`,
);

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.on(signal, () => {
    void server.stop().then(() => {
      db.close();
      process.exit(0);
    });
  });
}

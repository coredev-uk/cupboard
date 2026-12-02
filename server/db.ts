import { Database } from "bun:sqlite";
import { mkdirSync } from "node:fs";
import { dirname } from "node:path";

// Each entry upgrades the schema by one version (PRAGMA user_version). Append, never edit.
const MIGRATIONS: string[] = [
  `
  CREATE TABLE items (
    id INTEGER PRIMARY KEY,
    name TEXT NOT NULL,
    name_key TEXT NOT NULL,
    category TEXT NOT NULL,
    location TEXT NOT NULL,
    level TEXT NOT NULL CHECK (level IN ('plenty', 'low', 'gone')),
    use_by TEXT,
    list_quantity INTEGER NOT NULL DEFAULT 1,
    updated_at TEXT NOT NULL
  );
  CREATE UNIQUE INDEX items_name_location ON items (name_key, location);

  CREATE TABLE preferences (
    id INTEGER PRIMARY KEY,
    kind TEXT NOT NULL CHECK (kind IN ('staple', 'dislike', 'note')),
    text TEXT NOT NULL,
    UNIQUE (kind, text)
  );

  CREATE TABLE settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );

  -- A spoken update between parsing and applying: what was said and what the AI understood.
  CREATE TABLE drafts (
    id INTEGER PRIMARY KEY,
    transcript TEXT NOT NULL,
    changes TEXT NOT NULL,
    preferences TEXT NOT NULL,
    unclear TEXT NOT NULL,
    created_at TEXT NOT NULL
  );

  CREATE TABLE suggestions (
    id INTEGER PRIMARY KEY,
    hint TEXT,
    day_type TEXT NOT NULL,
    max_minutes INTEGER,
    ideas TEXT NOT NULL,
    created_at TEXT NOT NULL
  );

  -- A recipe picked from suggestions and saved to (or found in) Mealie.
  CREATE TABLE meals (
    id INTEGER PRIMARY KEY,
    title TEXT NOT NULL,
    source TEXT NOT NULL,
    mealie_slug TEXT NOT NULL,
    uses TEXT NOT NULL,
    might_need TEXT NOT NULL,
    picked_at TEXT NOT NULL,
    cooked_at TEXT
  );

  -- Everyday ingredients a picked meal needs that aren't in stock: shopping list lines.
  CREATE TABLE needs (
    id INTEGER PRIMARY KEY,
    meal_id INTEGER NOT NULL REFERENCES meals (id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    name_key TEXT NOT NULL,
    category TEXT NOT NULL,
    quantity INTEGER NOT NULL DEFAULT 1,
    done_at TEXT
  );

  -- The household's chosen product per shop and item name, and the state of its lookup.
  CREATE TABLE products (
    shop TEXT NOT NULL,
    name_key TEXT NOT NULL,
    shop_product_id TEXT,
    title TEXT,
    url TEXT,
    price INTEGER,
    price_seen_at TEXT,
    origin TEXT,
    alternatives TEXT NOT NULL DEFAULT '[]',
    match TEXT NOT NULL DEFAULT 'none' CHECK (match IN ('none', 'pending', 'found', 'not-found')),
    match_at TEXT,
    PRIMARY KEY (shop, name_key)
  );
  `,
  // What each item's date means (use-by: safety, best-before: quality), with existing items given
  // the default for their category; the brand, when one was named; and where a draft came from.
  `
  ALTER TABLE items ADD COLUMN date_kind TEXT NOT NULL DEFAULT 'best-before'
    CHECK (date_kind IN ('use-by', 'best-before'));
  UPDATE items SET date_kind = 'use-by' WHERE category IN ('protein', 'dairy');
  ALTER TABLE items ADD COLUMN brand TEXT;
  ALTER TABLE drafts ADD COLUMN source TEXT NOT NULL DEFAULT 'speech'
    CHECK (source IN ('speech', 'receipt'));
  `,
  // Lines taken off the shopping list without being bought. A stock item comes back once its
  // level changes; a meal's ingredient stays off.
  `
  ALTER TABLE items ADD COLUMN list_skipped INTEGER NOT NULL DEFAULT 0;
  ALTER TABLE needs ADD COLUMN skipped INTEGER NOT NULL DEFAULT 0;
  `,
  // The day a meal is planned for, and its entry on Mealie's meal planner. Meals picked before
  // this are for the day they were picked.
  `
  ALTER TABLE meals ADD COLUMN planned_for TEXT NOT NULL DEFAULT '';
  UPDATE meals SET planned_for = substr(picked_at, 1, 10);
  ALTER TABLE meals ADD COLUMN mealie_plan_id TEXT;
  `,
];

export type Db = Database;

export function openDb(path: string): Db {
  if (path !== ":memory:") mkdirSync(dirname(path), { recursive: true });
  const db = new Database(path, { create: true, strict: true });
  db.exec("PRAGMA journal_mode = WAL;");
  db.exec("PRAGMA foreign_keys = ON;");
  db.exec("PRAGMA busy_timeout = 5000;");
  migrate(db);
  return db;
}

function migrate(db: Db): void {
  const row = db.query<{ user_version: number }, []>("PRAGMA user_version").get();
  const current = row?.user_version ?? 0;
  for (let version = current; version < MIGRATIONS.length; version++) {
    db.transaction(() => {
      db.exec(MIGRATIONS[version]!);
      db.exec(`PRAGMA user_version = ${version + 1}`);
    })();
  }
}

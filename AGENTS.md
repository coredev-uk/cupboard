# Cupboard Agent Guide

Cupboard is a household pantry app: a Bun + Hono JSON API with SQLite (`server/`), a Svelte 5 + Vite single-page app (`web/`), and the contract between them (`shared/api.ts`). README.md has what it does and how it runs; prefer the code over storing details here.

## Workflow

- **Never commit or push to `main`.** Every change lands through a pull request. The hooks in `.githooks/` refuse both; enable them once per clone: `git config core.hooksPath .githooks`.
- One worktree and branch per change, beside this checkout: `git worktree add ../cupboard-<topic> -b <type>/<topic> origin/main`, where `<type>` is the conventional-commit type (`feat`, `fix`, `ci`, `build`, `chore`, `docs`, `test`).
- Before pushing, run what CI runs: `nix develop -c bun run check` (types for server and web, `bun test`, the web build).
- Commit subjects are conventional commits that state the behaviour in plain words.

## Code

- `shared/api.ts` is the source of truth for every route and type; change it first, then the server and the web app together.
- Every AI call goes through `server/ai/openrouter.ts` with a Zod schema (strict JSON Schema on the wire, Zod on the way back). A web-search answer is only trusted for URLs the search actually returned (its citations).
- Schema changes are new entries appended to `MIGRATIONS` in `server/db.ts`; never edit an applied one.
- A shop is a module in `server/shops/` implementing `Shop` (`types.ts`) and listed in `SHOPS` (`index.ts`); no other server or web code names a shop (the web app shows `ShoppingList.shop`). Products are remembered per shop and item. A shop whose site can't be read directly reuses `webLookup` (`web-lookup.ts`).
- The web app is designed for a computer's browser first and must also work on iPhone and iPad Safari (home-screen apps): check desktop, iPad and phone widths after UI changes.
- The web app follows `PRODUCT.md` and `DESIGN.md`; use the impeccable skill for UI work.
- British English in code, copy and docs.

## Personal data

This repository is public. Never put personal data in its files, commit messages, branches or pull requests: no names (people's, usernames, IDs built from them), no email addresses other than `core@coredev.uk`, no phone numbers, addresses or locations, and nothing about the household's own habits or tastes. Preferences, staples, dislikes and time limits are data the user enters in the app, never defaults in code. Check the diff before you commit.

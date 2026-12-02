<img src="assets/logo.svg" alt="" width="100" align="left">

### Cupboard

[![Bun](https://img.shields.io/badge/bun-1.4-000000?logo=bun&logoColor=white)](https://bun.sh)
[![Svelte 5](https://img.shields.io/badge/svelte-5-FF3E00?logo=svelte&logoColor=white)](https://svelte.dev)
[![Image](https://img.shields.io/badge/image-ghcr.io%2Fcoredev--uk%2Fcupboard-2496ED?logo=docker&logoColor=white)](https://github.com/coredev-uk/cupboard/pkgs/container/cupboard)
[![Build](https://github.com/coredev-uk/cupboard/actions/workflows/build.yaml/badge.svg)](https://github.com/coredev-uk/cupboard/actions/workflows/build.yaml)

A self-hosted pantry app that knows what's in the kitchen, suggests dinners from it, saves the chosen recipe to Mealie and builds the shopping order.

[Features](#features) •
[Running it](#running-it) •
[Development](#development) •
[Design](DESIGN.md) •
[Image](https://github.com/coredev-uk/cupboard/pkgs/container/cupboard)

<br clear="left">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/hero-dark.webp">
  <img src="assets/hero-light.webp" alt="Cupboard's Stock screen in a browser, on warm stone: a sidebar, the Tell Cupboard box, stock grouped by fridge, freezer and cupboard with use-by date chips and Plenty, Low and Gone controls, and side panels for what to use soon and what is on the shopping list.">
</picture>

## Features

Stock is loose by design: every item is Plenty, Low or Gone, never an exact quantity, and only chilled food carries a use-by date. Say what changed, check it, and get on with cooking.

<details>
<summary>Everything it does</summary>

| Surface | What Cupboard does |
| --- | --- |
| Stock | Items by fridge, freezer and cupboard, with what is near its date first and gone items folded away at the end of each place. A chilled item's date is a use-by (a safety date: meat, fish, milk, leftovers) or a best-before (quality: most else); past a best-before an item is still used first, past a use-by it is flagged and left out of meal ideas. Items keep their brand when one is named. A level is one tap; tapping an item edits it. "Not checked lately" lists what hasn't changed in a while (a week in the fridge, a month in the cupboard, two in the freezer): one tap says what each is at now, changed or not. A planned dinner whose day has passed asks whether it was cooked |
| Tell Cupboard | Type, dictate, or tap the mic and say "two tins of chickpeas, half a bag of rice, chicken thighs use by Friday, out of milk". A recording is transcribed on the server (OpenRouter speech-to-text, steered by the names already in stock) and lands in the box to check. An AI model turns it into changes, merges them into the items already there, and shows them for a check before anything is saved; the update waits on the server for a day, so a reload or a relaunch comes back to it. Corrections can be said too ("no, the rice is nearly gone"), and so can preferences ("I don't like olives") |
| Receipts | A photo of a shop receipt is read the same way: what was bought is set to Plenty and merged into the stock, with abbreviated lines expanded, bags, savings and totals skipped, and makers' brands kept. It lands on the same check screen as a spoken update |
| Cook | "What can I make?", with an optional hint ("something quick"), gives three ideas from what is in: one from the Mealie library, a recipe page from the web, or one the AI writes. Each shows what it uses from stock and a short "you might need" note. Picking one saves it to Mealie (web recipes through Mealie's own importer, written ones through its API) and puts it on Mealie's meal planner as dinner for the day you choose; moving or removing a planned meal changes the planner too |
| Cooked | Marking a planned meal cooked proposes the new level of everything it used (chicken thighs: Plenty to Gone, rice: Plenty to Low). Confirm it, adjust it, or correct it in words ("I used the whole bag of spinach"). Mealie records it as made, and its planner shows the day it was eaten. Something cooked that wasn't planned ("chicken stir fry with half the peppers") gets the same check from what was said, and only changes the levels |
| List | Everything Low or Gone, plus what planned meals need, for the shop chosen in Settings, grouped by category with subtotals and an estimated total. Each line links one of the shop's products, found once by an AI web lookup limited to the shop's site and remembered for that item. A link and price can be pasted by hand, and a search of the shop is always one tap away. Ticking lines as bought puts them back to Plenty |
| Settings | The shop, staples (assumed in stock, never ordered), dislikes (never suggested), notes, and separate time limits for weeknights and weekends |

Shops are integrations (`server/shops/`): each recognises its own product links, links a search and finds products. Tesco is the first. It has no basket API, so the list is product links to add in the Tesco app, and its prices are estimates. Unusual spices and one-off ingredients stay in a recipe's "you might need" note and never reach the list.

</details>

## Running it

One process, a Hono API on Bun with a SQLite database, serves the web app, which works in a computer's browser and installs to a phone's or tablet's home screen. Cupboard has no login of its own: put it behind an authenticating proxy.

<details>
<summary>Image and environment</summary>

The image is `ghcr.io/coredev-uk/cupboard:<commit>`: the compiled server and the web app on `gcr.io/distroless/cc-debian13:nonroot`, running as 65532 on port 8080 with its data in `/data`.

| Variable | Default | |
| --- | --- | --- |
| `PORT` | `3000` (`8080` in the image) | |
| `DATA_DIR` | `data` (`/data` in the image) | Holds `cupboard.db` |
| `OPENROUTER_API_KEY` | | An [OpenRouter](https://openrouter.ai) key for every AI call |
| `OPENROUTER_MODEL` | `anthropic/claude-haiku-5.5` | Any model with structured outputs |
| `OPENROUTER_RECIPE_MODEL` | `anthropic/claude-sonnet-5.5` | Writes the recipes saved to Mealie, with a little reasoning; any model with structured outputs |
| `OPENROUTER_TRANSCRIBE_MODEL` | `openai/whisper-large-v3-turbo` | Any OpenRouter speech-to-text model |
| `MEALIE_URL` | | Where the server reaches Mealie |
| `MEALIE_PUBLIC_URL` | `MEALIE_URL` | Where browsers reach Mealie, for links |
| `MEALIE_API_TOKEN` | | From Mealie's profile, API tokens |
| `TZ` | `Europe/London` | Decides today's date and what counts as a weeknight |

On Haiku 5.5 a parsed update or a set of ideas costs about $0.001. Each web search, for a web recipe or a new item's product, adds about $0.007. Transcribing a recording with Whisper large-v3 turbo costs about $0.0002 a minute.

</details>

## Development

<details>
<summary>Run it locally, check it and build it</summary>

Bun and Node come from the Nix dev shell in `flake.nix`. With direnv and nix-direnv, entering the folder loads it; otherwise run `nix develop` first.

```sh
bun install
bun test/dev-server.ts                  # the API on :3000, with canned AI and Mealie answers and sample stock
bunx vite --config web/vite.config.ts   # the web app on :5173, sending /api to :3000
bun run check                           # types for the server and the web app, the tests, a web build
bun run build                           # dist/web and the compiled dist/cupboard
```

`shared/api.ts` is the contract between the server (`server/`) and the web app (`web/`).

</details>

## Contributing

Every change lands through a pull request; never commit to `main`.
Read [AGENTS.md](AGENTS.md) for the workflow, and [PRODUCT.md](PRODUCT.md) and [DESIGN.md](DESIGN.md) before changing the interface.

## Licence

Cupboard is licensed under the WTFPL ([LICENSE](LICENSE)). It is not affiliated with Tesco or Mealie.

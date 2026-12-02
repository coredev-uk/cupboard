# Product

<!-- impeccable:product-schema 1 -->

<!-- Written from the product spec and the build brief, with no live interview (the run had no one to ask). Inferred facts are marked [inferred]. -->

## Platform

web

## Stack

Svelte 5 + Vite single-page app with Tailwind 4, served by a Bun + Hono JSON API (`bun:sqlite`). No htmx, Astro or SvelteKit. Self-hosted fonts through fontsource. Installed to the iPhone home screen (PWA, no service worker).

## Users

One household, one person at a time, at a computer's browser or on an iPhone or iPad (Safari, installed to the home screen), often in the kitchen with one hand free. They dictate with a dictation keyboard, put shopping away, decide what to cook, or work through the shopping order at the shop's website. [inferred: design assumes a single user at a time.]

## Product Purpose

Cupboard knows what is in the kitchen, suggests meals from it, saves the chosen recipe to Mealie, proposes stock changes after cooking, and builds the shopping order for a shop (Tesco today). It replaces dated stock apps such as Grocy. Success is that stock stays roughly true with almost no effort, "what can I make?" gives three usable answers, and the shopping list is ready to work through without retyping.

## Positioning

Voice-first and loose by design. Stock is three levels (plenty, low, gone), not quantities; use-by dates exist only for chilled food. The AI sorts what the user says into items, locations and categories, and they confirm in one glance. Recipes stay in Mealie; the shopping list is real product links from the chosen shop (Tesco today, others can be added) with an honest estimate.

## Operating Context

- Self-hosted behind an authenticating proxy; the app has no login of its own.
- Input is text boxes: typed, filled by a dictation keyboard, or from the mic button, which records in the browser and has the server transcribe it (OpenRouter speech-to-text). A receipt photo is read into the same kind of update. On iOS, home-screen web apps ask for the microphone again on each launch; that's WebKit's, not ours.
- AI goes through OpenRouter. A suggestion takes 5 to 20 seconds; importing a recipe into Mealie is slow too. Tesco blocks scraping, so product matching is an AI web lookup per new item, remembered per item, with manual "paste a link and price" as the fallback.
- Screens: Stock, Confirm (a draft from speech), Cook (ideas, planned meals, after-cooking check), List (the chosen shop), Settings.

## Capabilities and Constraints

- Levels: plenty, low, gone. Locations: fridge, freezer, cupboard. Dates only on chilled items, each a use-by (safety) or a best-before (quality); those near their date are shown first. Past a best-before an item is still used first; past a use-by it is flagged and left out of meal ideas. A named brand stays with the item.
- Low and gone items join the shopping list; gone items are hidden from suggestions.
- Nothing personal is built in. Staples (assumed in stock, never ordered), dislikes (never suggested), notes, and the weeknight and weekend time limits are all entered in Settings; the app starts with none and no limit. They can also be spoken in the Stock box.
- Prices are pence in the API and are estimates; the total says so and counts lines with no price.
- Language: British English (`en-GB`), plain and short.
- Out of scope for v1: barcode scanning, photo input, exact quantities, automatic Tesco basket filling, weekly meal planning, nutrition tracking.

## Brand Commitments

- Name: Cupboard.
- Voice: plain, short, factual; "you" in the interface, "the user" in documents. No personal names, contact details or circumstances anywhere in the repository, which is public.

## Evidence on Hand

- The API contract at `shared/api.ts`.
- No real stock data and no screenshots of Mealie or Tesco in the repo. Demo data in screenshots is synthetic.

## Product Principles

1. Glanceable first. Stock state reads in a second, in a bright or dim kitchen, with a thumb.
2. Say it, check it, done. Every AI result is shown for confirmation before it changes anything, and is easy to correct in words.
3. Loose, honest numbers. Levels not quantities; prices labelled as estimates; unknowns shown as unknown.
4. Slow things look slow on purpose: waiting states that say what is happening, never a frozen screen.
5. Quiet until needed: one primary action per screen, no decoration that does not report state.

## Accessibility & Inclusion

Tap targets at least 44px. Text contrast at least 4.5:1 in both light and dark. Level is never colour alone (words and position carry it). Honour `prefers-reduced-motion` and the iPhone safe areas. [inferred from the brief; no formal standard stated.]

---
version: 1
slug: "web-src-app-svelte"
primary_target: "web/src/App.svelte"
related_targets: []
---

# Surface brief: Cupboard app shell (web/)

Scope: whole app (Stock, Confirm, Cook, List, Settings). Mode: Operate.
Audience/job: The user, at a computer or on an iPhone or iPad: tell Cupboard what changed, glance at levels and dates, pick a meal, work through the shopping order (open each product at the shop, add it, come back, tick it).
Redesign: replaced the mobile-first Meridian layout with a desktop-first "kitchen stock book", keeping the Meridian colours (light: Meridian paper; dark: Meridian night). Chosen by the user from browser mock-ups; seed:0a07ea917b05f65b (direction), seed:f42065444111d908 (List structure round).

## Direction contract

THESIS: Cupboard as a household stock book: ruled pages, perforated coupons and a stamp when something is done. It refuses the warm-cream larder app and the dark instrument panel; the book lends type, density and three signature details, never the controls.
OWN-WORLD: Meridian colours. Paper: slate ink on warm paper, near-white cards, a slate rail. Night: warm enamel on night slate. Gilt for "here" and the one action; amber and red report low and gone; green is the stamp and only means done; blue links. Archivo, condensed for headings, labels and stamps, normal width for reading, tabular figures.
STORY: The user sees what is running out and what must be eaten first, says a change in one line, and works the shopping order lane by lane until it is all stamped.
FIRST VIEWPORT: Stock at 1440: slate rail with the current screen cut in as an index tab; title and counts; a one-line Tell Cupboard bar with the gilt Check button; location tabs over ruled tables (item, date stub, coupon strip, edit); a sticky side column with Use soon and On the list.
FORM: Standard desktop app shell (left rail, tabs, tables, side panels), collapsing to a narrow rail on iPad and a bottom tab bar on phone. seed:0a07ea917b05f65b.
SIGNATURE MOVE: the coupon strip for levels (three perforated cells, the one in force printed solid), the tear-off date stub, and the green stamp on what is in the basket; on List, the line you just opened at the shop asks "Did it go in the basket?" when you come back.

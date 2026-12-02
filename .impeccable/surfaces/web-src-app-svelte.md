---
version: 1
slug: "web-src-app-svelte"
primary_target: "web/src/App.svelte"
related_targets: []
---

# Surface brief: Cupboard app shell (web/)

Scope: whole app (Stock, Confirm, Cook, List, Settings). Mode: Operate.
Audience/job: The user, at a computer or on an iPhone or iPad: tell Cupboard what changed, glance at levels and dates, pick a meal, work through the shopping order (open each product at the shop, add it, come back, tick it).
Redesign: kept the desktop-first layout (sidebar, side panels, List lanes) and replaced the "kitchen stock book" styling with a quiet software look: palette putty-black-teal and the Host Grotesk + JetBrains Mono pairing, dealt by the design-taste-frontend skill (its first palette, signal red, was passed over because red is Cupboard's Gone colour).

## Direction contract

THESIS: A quiet kitchen instrument: made like good software, warmed by a stone ground and its type, with no costume. It refuses the warm-cream larder app and the themed notebook.
OWN-WORLD: Putty (light): ink on warm stone, warm white panels. The counter (dark): stone-coloured text on near-black. Teal for "here" and the one action; amber and red report low and gone; done is solid ink. Host Grotesk for words, JetBrains Mono for every figure and the small caps. Round: pills and 16px panels.
STORY: The user sees what is running out and what must be eaten first, says a change in one line, and works the shopping order until the bar is full.
FIRST VIEWPORT: Stock at 1440: sidebar on the ground with the current screen as a raised pill; title and counts; the Tell Cupboard composer with the teal Check it; location filter pills over stock rows (item, date chip, level control, edit); a sticky side column with Use soon and On the list.
FORM: Standard desktop app shell (left sidebar, filters, rows, side panels), collapsing to a narrow rail on iPad and a bottom tab bar on phone.
SIGNATURE MOVE: figures in mono everywhere (counts, dates, prices, days), the pill level control (Plenty an ink ring, Low amber, Gone red), and the date chip; on List, the line you just opened at the shop asks "Did it go in the basket?" when you come back.

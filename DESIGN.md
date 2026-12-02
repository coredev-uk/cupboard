---
name: Cupboard
description: A quiet kitchen instrument: warm white panels on putty stone by day, a near-black counter by night, one teal for "here" and the action to press, and every figure set in mono.
colors:
  ground: "#dedad3"
  plate: "#f4f2ee"
  field: "#fbfaf8"
  inset: "#e6e2db"
  hover: "#ebe8e2"
  rule: "#c9c3b9"
  rule-soft: "#e0dcd5"
  selection: "#c4dce2"
  edge: "#8f897f"
  ink: "#0a0a0a"
  ink2: "#55514c"
  muted: "#77726b"
  accent: "#256f82"
  accent-hover: "#1d5b6b"
  accent-ink: "#1f6070"
  accent-tint: "#d3e5ea"
  low: "#e39a46"
  low-ink: "#874608"
  low-tint: "#f2dfc6"
  gone: "#c4321f"
  gone-ink: "#a62b1b"
  gone-tint: "#f3d6cf"
  night-ground: "#0a0a0a"
  night-plate: "#151515"
  night-field: "#101010"
  night-inset: "#1e1e1d"
  night-hover: "#222220"
  night-rule: "#33322f"
  night-rule-soft: "#232321"
  night-selection: "#1f3a42"
  night-ink: "#dedad3"
  night-ink2: "#a19c94"
  night-muted: "#84827e"
  night-accent-hover: "#2d8299"
  night-accent-ink: "#7fc2d2"
  night-accent-tint: "#132a30"
  night-low-ink: "#eba965"
  night-low-tint: "#2c2117"
  night-gone: "#b8392a"
  night-gone-ink: "#f08b7d"
  night-gone-tint: "#2f1814"
typography:
  title:
    fontFamily: "Host Grotesk Variable, system-ui, sans-serif"
    fontSize: "2.5rem"
    fontWeight: 500
    letterSpacing: "-0.035em"
    lineHeight: 1.05
  section:
    fontFamily: "Host Grotesk Variable, system-ui, sans-serif"
    fontSize: "1.125rem"
    fontWeight: 560
    letterSpacing: "-0.012em"
    lineHeight: 1.25
  body:
    fontFamily: "Host Grotesk Variable, system-ui, sans-serif"
    fontSize: "1rem"
    fontWeight: 400
    lineHeight: 1.45
  meta:
    fontFamily: "Host Grotesk Variable, system-ui, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 400
    lineHeight: 1.4
  label:
    fontFamily: "Host Grotesk Variable, system-ui, sans-serif"
    fontSize: "0.8125rem"
    fontWeight: 540
    lineHeight: 1.3
  figure:
    fontFamily: "JetBrains Mono Variable, ui-monospace, monospace"
    fontSize: "2.25rem"
    fontWeight: 450
    letterSpacing: "-0.04em"
    lineHeight: 1
  count:
    fontFamily: "JetBrains Mono Variable, ui-monospace, monospace"
    fontSize: "0.75rem"
    fontWeight: 500
  caps:
    fontFamily: "JetBrains Mono Variable, ui-monospace, monospace"
    fontSize: "0.6875rem"
    fontWeight: 500
    letterSpacing: "0.06em"
rounded:
  plate: "16px"
  dialog: "20px"
  field: "12px"
  note: "12px"
  check: "7px"
  pill: "999px"
spacing:
  tap: "44px"
  page-x-phone: "16px"
  page-x-ipad: "28px"
  page-x-desktop: "40px"
  tab-bar: "64px"
  rail: "6rem"
  rail-wide: "15rem"
  side-panel: "21rem"
  basket-lane: "23rem"
components:
  button-primary:
    backgroundColor: "{colors.accent}"
    textColor: "#ffffff"
    rounded: "{rounded.pill}"
    height: "44px"
  button-secondary:
    backgroundColor: "{colors.field}"
    textColor: "{colors.ink}"
    borderColor: "{colors.rule}"
    rounded: "{rounded.pill}"
    height: "44px"
  field:
    backgroundColor: "{colors.field}"
    textColor: "{colors.ink}"
    borderColor: "{colors.rule}"
    rounded: "{rounded.field}"
    height: "48px"
  plate:
    backgroundColor: "{colors.plate}"
    borderColor: "{colors.rule-soft}"
    rounded: "{rounded.plate}"
  segmented:
    backgroundColor: "{colors.inset}"
    rounded: "{rounded.pill}"
    height: "48px"
  level-plenty:
    backgroundColor: "{colors.field}"
    borderColor: "{colors.ink}"
    textColor: "{colors.ink}"
  level-low:
    backgroundColor: "{colors.low}"
    textColor: "{colors.ink}"
  level-gone:
    backgroundColor: "{colors.gone}"
    textColor: "#ffffff"
  date-chip:
    backgroundColor: "{colors.inset}"
    rounded: "{rounded.pill}"
    height: "28px"
  filter-pill:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.ground}"
    rounded: "{rounded.pill}"
  rail-item-current:
    backgroundColor: "{colors.plate}"
    rounded: "{rounded.pill}"
    width: "{spacing.rail-wide}"
  tab-bar:
    backgroundColor: "{colors.plate}"
    textColor: "{colors.ink2}"
    height: "{spacing.tab-bar}"
---

# Design System: Cupboard

## Overview

**Creative North Star: "A Quiet Kitchen Instrument"**

Cupboard looks like a well-made piece of software for the kitchen, not a themed one: warm white panels on a putty stone ground, near-black ink, one teal, and every figure (counts, dates, prices, days) set in mono so numbers line up and read as data. Shape is soft and round: pill buttons and controls, 16px panels. There is no costume; the warmth comes from the stone ground and the type.

It is drawn for a computer's browser first, then made to work on an iPad and an iPhone (both installed to the home screen). On a computer the sidebar sits on the ground beside a full-height rule, with the current screen as a raised pill; on iPad it narrows to icons over labels; on a phone it becomes a bottom tab bar.

Light is **putty**: ink on warm stone, warm white panels. Dark is **the counter**: stone-coloured text on near-black, panels a step lighter. Appearance (System, Light, Dark) is in Settings and applied before first paint.

**Key Characteristics:**
- Teal marks "here" and the one action to press. Amber and red report low and gone. Done (a tick, the basket filling up) is solid ink.
- Two families: Host Grotesk for words, JetBrains Mono for figures and small caps.
- Flat by tone with hairlines; separation comes from the panel against the ground.
- Round: pills for buttons, segmented controls, chips and filters; 16px panels; 12px fields.

## Colors

Restrained: a stone ground, warm white panels, ink, one teal, two reporting colours.

### Primary
- **Teal** (`#256f82`, hover `#1d5b6b` light, `#2d8299` dark): the primary button (white text), the current tab's icon and mark, today's day block on Cook, the focus ring, and the "here" ring on a List line you have just come back to. Teal text uses **Teal ink** (`#1f6070` light, `#7fc2d2` dark), which is also the link colour.

### Neutral
- **Ground** (the page and the sidebar), **Plate** (panels, rows, sheets), **Field** (inputs, secondary buttons, the chosen segment), **Inset** (segmented tracks, chips, notes), **Hover**, **Rule** (the sidebar's edge, field borders) and **Rule soft** (panel edges, row dividers), **Ink**, **Ink 2** (secondary text, 4.5:1 or better on every surface), **Muted** (placeholders and icons only).

### State
- **Low** `#e39a46` fill with ink text; `#874608` text and `#f2dfc6` tint on putty, `#eba965` and `#2c2117` on the counter. Also dates that are soon or past a best-before.
- **Gone** `#c4321f` (`#b8392a` dark) fill with white text; text `#a62b1b` / `#f08b7d`, tints `#f3d6cf` / `#2f1814`. Also past a use-by.
- **Done** is ink: a ticked box is solid ink, the basket bar fills with ink.

### Named Rules
**The Here and Press Rule.** Teal marks where you are and the one thing to press. Never two teal actions at once; when a List line asks "Did it go in the basket?", Mark as bought steps down to secondary. Recording on the mic is solid ink, not teal.

**The Reporting Rule.** Amber and red say what state something is in, always with a word beside them. They never decorate.

## Typography

**Families:** Host Grotesk Variable and JetBrains Mono Variable, self-hosted via fontsource, with system-ui and ui-monospace behind them. In the markup "bold" is 600 and "semibold" 560: Host Grotesk is set lighter than a system face.

- **Title** (500, 2.5rem desktop, 2rem phone, -0.035em): the screen name.
- **Section** (560, 1.125rem): panel and group headings. Item names run 560 at 1.0625rem.
- **Body** (400, 1rem) and **Meta** (400, 0.875rem, Ink 2).
- **Label** (540, 0.8125rem, Ink 2): field labels and small headings.
- **Figure** (mono 450, 2.25rem): counts that matter, such as "5 lines" and "2 of 5" (the "of" in Host Grotesk).
- **Count** (mono 500, 0.75rem, Ink 2): the count or sum beside a heading ("4 items", "5 left · £6.77").
- **Caps** (mono 500, 0.6875rem, 0.06em, uppercase): a date chip's kind ("USE BY"), a day block's weekday, an idea's source. The only uppercase.
- Prices, quantities, minutes and day numbers are mono. Inputs are 16px so iOS never zooms.

## Layout

The **viewport** picks the navigation and the **content width** (container queries on `main`) picks each screen's layout.

### Breakpoints
- **Desktop, 1024px and up:** a 15rem sidebar on the ground with the mark and "Cupboard", horizontal pill items and a full-height rule; page padding 2.5rem; pages cap at 82rem (Stock, Cook, List), 72rem (Settings, Confirm, Cooked).
- **iPad, 700 to 1023px:** a 6rem rail with icon over label; padding 1.75rem.
- **Phone, under 700px:** a bottom tab bar (64px plus the home-indicator inset) on a lightly blurred plate, a 2px teal mark over the current tab; padding 16px plus safe areas.
- **Content width:** from about 66rem, Stock puts Use soon and On the list in a 21rem sticky side column, List runs two lanes (To add, then a 23rem sticky In the basket), and the three Cook ideas sit side by side under Planned. Below that, side panels move above the content and lanes stack. Below about 38 to 47rem, rows become two lines (name and date chip, then the level control full width) and the Tell Cupboard buttons drop under the field.

### Touch and keyboard
Every target is 44px or more. Hover styles apply only on fine pointers. Arrow keys move along filters and segmented controls; Escape closes the edit dialog; Command or Control with Enter sends Tell Cupboard or a correction. Focus rings (2px teal, 2px off) are always visible.

## Elevation & Depth

Flat by tone: the plate against the ground, hairline rules. The sheet, dialog and toast carry the only shadows. The phone tab bar and the sticky action bar are slightly translucent with a blur, so content passing under them stays readable; nothing else uses blur or gradients.

## Components

- **Sidebar and tab bar:** on the ground; the current screen is a raised plate pill with a teal icon (desktop and iPad) or a teal mark (phone).
- **Buttons:** 44px pills, 540 weight. Primary teal; secondary field with a rule border; quiet is teal-ink text; danger is gone-ink text with a tinted outline. On a fine pointer a button steps up 1px on hover and sinks 1px (scale .985) when pressed. Busy keeps the label and adds a spinner.
- **Segmented control (levels and every one-of choice):** a pill track on inset; the choice in force is a raised field pill. For a level: Plenty an ink ring (quiet on purpose), Low solid amber, Gone solid red. Words always present.
- **Date chip:** a pill: the kind in mono caps ("USE BY", "BEST BEFORE"), then how soon ("today", "2 days over") or the date. Inset when later, amber tint when soon or past a best-before, red tint past a use-by.
- **Filters:** outlined pills with a mono count; the current one is solid ink.
- **Tell Cupboard:** a composer panel: the label and its help on one line, then the field with the mic and Check it beside it (under it on a phone).
- **Rows:** plates divided by soft rules; a row tints on hover. Item names that head a row start with a capital (`.cap`), whatever case they were said in. Gone items fold into a "Gone" row with a count at the end of their place; one set to gone on this visit stays where it was until the next, so a tap never makes a row jump.
- **Stock banners:** a plate above Tell Cupboard for an update waiting to be checked, and for a planned dinner whose day has passed ("Did you cook … last night?": mark it cooked, cooking it tonight, or didn't make it, which asks once).
- **Not checked lately:** a side panel of what hasn't changed for a while (fridge 7 days, cupboard 30, freezer 60; `CHECK_AFTER_DAYS`), oldest first, five at a time, each with how long ago in mono and a level control where pressing the current level means "still right".
- **List:** a progress panel with "2 of 5", an ink bar that fills, and the amount; lines with no product sit on a faint inset; the return prompt is a teal-tint line with a 2px teal ring.
- **Cook:** idea cards with a mono source line, the title, minutes in mono and what they use in an inset well; Planned rows lead with a day block (mono weekday and date, teal for today). Under Planned, "Cooked something that wasn't planned?" takes the dish in words and opens the same check as a planned meal.
- **Bottom sheet / dialog:** a sheet with 20px top corners on a phone, a centred 20px dialog from 700px.
- **Notice, waiting, offline:** a top toast on a plate with Undo or a link; status lines with shimmer and skeleton cards for 5 to 20 second AI calls; an in-flow offline strip that never covers content.

## Motion

Hover in 150ms, out 120ms, press 90ms, on one ease-out (`cubic-bezier(.2,.8,.2,1)`); a button steps 1px, the basket bar slides by transform, the sheet rises 240ms. Nothing animates on load or on scroll. Reduced motion keeps colour changes and drops movement, shimmer and entrances.

## Do's and Don'ts

### Do:
- **Do** spell out the level and the date state in words as well as colour.
- **Do** keep teal to "here" and the one primary action.
- **Do** set every figure in mono, and keep prices in pounds labelled as estimates.
- **Do** keep every tap target at 44px or more and every input at 16px.
- **Do** design for a wide browser window first, then check iPad and phone widths.
- **Do** make slow work look slow on purpose.

### Don't:
- **Don't** use amber or red for decoration, or Plenty as a loud fill.
- **Don't** use mono for words that are not figures, labels or small caps.
- **Don't** add gradients or extra shadows; separate surfaces by tone and hairline.
- **Don't** hide a destructive action behind a single tap: it asks once, inline.

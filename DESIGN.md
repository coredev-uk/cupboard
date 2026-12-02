---
name: Cupboard
description: A kitchen stock book in the Meridian colours: ruled pages, perforated coupons and a stamp when something is done; slate ink on warm paper by day, warm enamel on night slate by night.
colors:
  ground: "#f3f1ea"
  plate: "#fdfcf8"
  field: "#fffdf8"
  inset: "#ebe7dc"
  hover: "#f6f3ea"
  rule: "#d4cebf"
  rule-soft: "#e5e0d4"
  selection: "#e6d8ae"
  edge: "#4f5360"
  ink: "#1b2029"
  ink2: "#4f5360"
  muted: "#62656f"
  cover: "#1b2029"
  cover-2: "#2a313c"
  cover-ink: "#ece5d3"
  cover-ink2: "#b6b2a4"
  gilt: "#c9a24f"
  gilt-hover: "#b8913f"
  gilt-ink: "#7a5a0e"
  gilt-tint: "#f4ebd3"
  link: "#2c5c8c"
  done: "#2a6a54"
  done-tint: "#dceadf"
  caution: "#e0954f"
  caution-ink: "#8a4a0a"
  caution-tint: "#f5e3ce"
  alert: "#c03a28"
  alert-ink: "#a8301f"
  alert-tint: "#f5dad1"
  night-ground: "#151920"
  night-plate: "#222830"
  night-field: "#191d24"
  night-hover: "#2d333e"
  night-rule: "#363d49"
  night-rule-soft: "#2b313b"
  night-selection: "#47505e"
  night-ink: "#ece5d3"
  night-ink2: "#a9a493"
  night-muted: "#908c80"
  night-cover: "#0f1217"
  night-gilt-tint: "#33322c"
  night-link: "#8fb0d3"
  night-done: "#8cc7b0"
  night-caution-tint: "#3b3534"
  night-alert: "#ad3c2e"
  night-alert-ink: "#ea8676"
  night-alert-tint: "#3b3036"
typography:
  title:
    fontFamily: "Archivo Variable, system-ui, sans-serif"
    fontSize: "2.5rem"
    fontWeight: 800
    fontStretch: "78%"
    lineHeight: 1
  section:
    fontFamily: "Archivo Variable, system-ui, sans-serif"
    fontSize: "1.125rem"
    fontWeight: 750
    fontStretch: "85%"
    lineHeight: 1.2
  figure:
    fontFamily: "Archivo Variable, system-ui, sans-serif"
    fontSize: "2.25rem"
    fontWeight: 800
    fontStretch: "78%"
    lineHeight: 1
    fontFeature: "\"tnum\" 1"
  body:
    fontFamily: "Archivo Variable, system-ui, sans-serif"
    fontSize: "1rem"
    fontWeight: 400
    lineHeight: 1.45
    fontFeature: "\"tnum\" 1"
  small:
    fontFamily: "Archivo Variable, system-ui, sans-serif"
    fontSize: "0.9375rem"
    fontWeight: 400
    lineHeight: 1.4
  meta:
    fontFamily: "Archivo Variable, system-ui, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 400
    lineHeight: 1.35
  label:
    fontFamily: "Archivo Variable, system-ui, sans-serif"
    fontSize: "0.8125rem"
    fontWeight: 700
    lineHeight: 1.25
  caps:
    fontFamily: "Archivo Variable, system-ui, sans-serif"
    fontSize: "0.75rem"
    fontWeight: 800
    fontStretch: "80%"
    letterSpacing: "0.08em"
rounded:
  plate: "6px"
  control: "6px"
  strip: "5px"
  stub: "4px"
  tag: "3px"
  sheet: "10px"
  dialog: "8px"
spacing:
  tap: "44px"
  page-x-phone: "16px"
  page-x-ipad: "28px"
  page-x-desktop: "44px"
  tab-bar: "62px"
  rail: "6rem"
  rail-wide: "15.5rem"
  side-panel: "21rem"
  basket-lane: "23rem"
components:
  button-primary:
    backgroundColor: "{colors.gilt}"
    textColor: "{colors.ink}"
    rounded: "{rounded.control}"
    height: "44px"
  button-secondary:
    backgroundColor: "{colors.plate}"
    textColor: "{colors.ink}"
    borderColor: "{colors.edge}"
    rounded: "{rounded.control}"
    height: "44px"
  field:
    backgroundColor: "{colors.field}"
    textColor: "{colors.ink}"
    borderColor: "{colors.edge}"
    rounded: "{rounded.control}"
    height: "48px"
  plate:
    backgroundColor: "{colors.plate}"
    borderColor: "{colors.rule}"
    rounded: "{rounded.plate}"
  coupon-strip:
    backgroundColor: "{colors.field}"
    borderColor: "{colors.edge}"
    rounded: "{rounded.strip}"
    height: "44px"
  level-plenty:
    backgroundColor: "{colors.plate}"
    textColor: "{colors.ink}"
  level-low:
    backgroundColor: "{colors.caution}"
    textColor: "{colors.ink}"
  level-gone:
    backgroundColor: "{colors.alert}"
    textColor: "#ffffff"
  date-stub:
    backgroundColor: "{colors.field}"
    borderColor: "{colors.ink2}"
    rounded: "{rounded.stub}"
    height: "26px"
  stamp:
    textColor: "{colors.done}"
    borderColor: "{colors.done}"
    rounded: "{rounded.stub}"
  rail:
    backgroundColor: "{colors.cover}"
    textColor: "{colors.cover-ink2}"
    width: "{spacing.rail-wide}"
  tab-bar:
    backgroundColor: "{colors.cover}"
    textColor: "{colors.cover-ink2}"
    height: "{spacing.tab-bar}"
---

# Design System: Cupboard

## Overview

**Creative North Star: "The Kitchen Stock Book"**

Cupboard reads like a household stock book: ruled pages, perforated coupons, tear-off date stubs and a stamp when something is done, set in the Meridian colours. The book lends only type, colour, density and three signature details; navigation, tables, tabs, fields and buttons stay the standard ones a browser user already knows.

It is drawn for a computer's browser first, then made to work on an iPad and an iPhone (both installed to the home screen). On a computer a dark slate rail holds the navigation and the current screen is cut into it like an index tab; pages use the width for side panels and lanes. On iPad the rail narrows to icons over labels; on a phone it becomes a bottom tab bar.

Light is **Meridian paper**: slate ink on warm paper, near-white pages, a slate rail. Dark is **Meridian night**: warm enamel on night slate. Appearance (System, Light, Dark) is in Settings and applied before first paint.

**Key Characteristics:**
- Gilt marks "here" and the one action to press. Amber and red report low and gone. Green is the stamp and only ever means done. Links are blue.
- One family, Archivo, in two widths: condensed for headings, labels, stubs and stamps; normal width for reading. Tabular figures throughout.
- Flat by tone and rule; ruled rows with dashed perforations where things tear or split.
- Square-ish corners: 6px pages and controls, 5px strips, 4px stubs, 3px tags.

## Colors

Restrained, with the colour doing jobs: a slate shell, warm neutrals, one gilt accent, three reporting colours and a link blue.

### Primary
- **Gilt** (`#c9a24f`): the primary button (slate text), today's date block on Cook, and the "here" ring on a List line you have just come back to. Text and focus rings that need gilt on paper use **Gilt ink** (`#7a5a0e`).
- **Link** (`#2c5c8c` paper, `#8fb0d3` night): text links and quiet buttons, underlined.

### Neutral
- **Ground** (the page), **Plate** (cards, tables, panels), **Field** (inputs and strips), **Inset** (wells and notes), **Rule** (edges) and **Rule soft** (row dividers), **Ink**, **Ink 2** (secondary text), **Muted** (placeholders and counts only).
- **Cover** (`#1b2029` paper, `#0f1217` night): the rail and tab bar, with **Cover ink** text.

### State
- **Caution** `#e0954f` (text `#8a4a0a` on paper): Low, and dates that are soon or past a best-before.
- **Alert** `#c03a28` paper, `#ad3c2e` night (text `#a8301f` / `#ea8676`): Gone, and past a use-by.
- **Done** `#2a6a54` paper, `#8cc7b0` night: ticks, the progress strip and the stamp.

### Named Rules
**The Here and Press Rule.** Gilt marks where you are and the one thing to press. Never two gilt actions at once; when a List line asks "Did it go in the basket?", Mark as bought steps down to secondary.

**The Reporting Rule.** Amber, red and green say what state something is in, always with a word beside them. They never decorate (no coloured card edges, no tinted sources).

## Typography

**Family:** Archivo Variable (self-hosted via fontsource, width axis 62 to 125%) with system-ui behind it.

- **Title** (800, 78% width, 2.5rem desktop, 2rem phone): the screen name.
- **Section** (750, 85% width, 1.125rem): panel and group headings.
- **Figure** (800, 78% width, 2.25rem): counts that matter, such as "11 lines" and "4 of 11".
- **Body** (400, 1rem): rows and copy. Item names run 700 at 1.0625rem.
- **Meta** (400, 0.875rem, Ink 2) and **Label** (700, 0.8125rem, Ink 2).
- **Caps** (800, 80% width, 0.75rem, 0.08em tracking): stub tabs, stamps, tags and a card's source line. The only uppercase.
- Inputs are 16px so iOS never zooms.

## Layout

The **viewport** picks the navigation and the **content width** (container queries on `main`) picks each screen's layout.

### Breakpoints
- **Desktop, 1024px and up:** a 15.5rem slate rail with the wordmark ("CUPBOARD", "Kitchen stock book") and horizontal items; page padding 2.75rem; pages cap at 82rem (Stock, Cook), 72rem (List, Settings), 64rem (Confirm, Cooked).
- **iPad, 700 to 1023px:** a 6rem rail with icon over label; padding 1.75rem.
- **Phone, under 700px:** a bottom tab bar (62px plus the home-indicator inset) with a 3px gilt mark over the current tab; padding 16px plus safe areas.
- **Content width:** from about 66rem, Stock puts Use soon and On the list in a 21rem sticky side column, List runs two lanes (To add, then a 23rem sticky In the basket), and the three Cook ideas sit side by side under the Planned ledger. Below that, side panels move above the content and lanes stack. Below about 38 to 47rem, table rows become two lines (name and stub, then the coupon strip full width).

### Touch and keyboard
Every target is 44px or more. Hover styles apply only on fine pointers. Arrow keys move along tabs and coupon strips; Escape closes the edit dialog; Command or Control with Enter sends Tell Cupboard or a correction. Focus rings are always visible.

## Elevation & Depth

Flat by tone and rule. Only the sheet and the toast carry a shadow. No glass, gradients or blur.

## Components

- **Rail and tab bar:** cover-coloured; the current screen is a ground-coloured tab cut into the rail (desktop and iPad) or a gilt mark (phone).
- **Buttons:** 44px, 6px corners, 700 weight, 1.5px borders. Primary gilt; secondary plate with an edge border; quiet is an underlined link; danger is alert text, outlined.
- **Coupon strip (levels and every one-of choice):** perforated cells on one strip with dashed dividers. The choice in force is printed solid: ink for ordinary choices; for a level, a 2px ink ring for Plenty (quiet on purpose), amber for Low and red for Gone, each with a small dot. Words always present.
- **Date stub:** a tear-off: a caps tab ("USE BY", "BEST BEFORE"), a dashed perforation, then how soon ("today", "2 days over") or the date. Amber when soon or past a best-before, red past a use-by.
- **Stamp:** green, double-ruled, turned 4 degrees: "4 · £3.92 / WED, 2 DEC" on the basket. It means done and nothing else.
- **Tabs:** a filter over what follows, with counts; the current tab has a 3px ink rule.
- **Tables and rows:** plates divided by soft rules; dashed rules inside lists that tear or tally (Use soon, an idea's uses, the planned ledger).
- **List return prompt:** after you open a product at the shop and come back, that line turns gilt-tint with a 2px gilt ring and asks whether it went in the basket.
- **Bottom sheet / dialog:** edit an item; a sheet with 10px top corners on a phone, a centred 8px dialog from 700px.
- **Notice, waiting, offline:** a top toast with Undo or a link; status lines with shimmer and skeleton cards for 5 to 20 second AI calls; an in-flow offline strip that never covers content.

## Motion

State changes 150ms on an exponential ease-out; the sheet rises 240ms; shimmer and spinner while waiting. Nothing animates on page load. Reduced motion turns shimmer, entrance and transitions off.

## Do's and Don'ts

### Do:
- **Do** spell out the level and the date state in words as well as colour.
- **Do** keep gilt to "here" and the one primary action.
- **Do** keep every tap target at 44px or more and every input at 16px.
- **Do** design for a wide browser window first, then check iPad and phone widths.
- **Do** make slow work look slow on purpose.
- **Do** keep prices in pounds with tabular figures and label totals as estimates.

### Don't:
- **Don't** use amber, red or green for decoration, or Plenty as a loud fill.
- **Don't** add shadows, gradients or glass; separate surfaces by tone and rule.
- **Don't** introduce a second typeface; uppercase only in the caps style.
- **Don't** hide a destructive action behind a single tap: it asks once, inline.
- **Don't** let the book become a costume: the controls stay standard web controls.

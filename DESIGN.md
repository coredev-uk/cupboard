---
name: Cupboard
description: A kitchen stock app set in the Meridian palette: night-slate by night, warm paper by day, one gilt accent, state colours that only report.
colors:
  ground: "#151920"
  plate: "#222830"
  inset: "#191d24"
  hover: "#2d333e"
  rule: "#363d49"
  selection: "#47505e"
  text: "#ece5d3"
  text2: "#a9a493"
  muted: "#6d717a"
  edge: "#6a717d"
  gilt: "#c9a24f"
  gilt-hover: "#d8b468"
  link: "#8fb0d3"
  ok: "#6fb39a"
  ok-ink: "#8cc7b0"
  caution: "#e0954f"
  alert: "#e06c5a"
  alert-ink: "#ea8676"
  paper: "#f1ede1"
  paper-plate: "#fbf9f2"
  paper-inset: "#e6e1d2"
  paper-hover: "#f6f3ea"
  paper-rule: "#d0cab8"
  paper-selection: "#ddd6c2"
  paper-text: "#1b2029"
  paper-text2: "#555146"
  paper-muted: "#857f6f"
  paper-edge: "#86806e"
  gilt-ink: "#7a5a0e"
  paper-link: "#2c5c8c"
  paper-ok-ink: "#2a6a54"
  paper-caution-ink: "#8a4a0a"
  paper-alert: "#c03a28"
  paper-alert-ink: "#a8301f"
typography:
  title:
    fontFamily: "Atkinson Hyperlegible Next Variable, system-ui, sans-serif"
    fontSize: "1.75rem"
    fontWeight: 650
    lineHeight: 1.1
    letterSpacing: "-0.015em"
    fontFeature: "\"tnum\" 1"
  section:
    fontFamily: "Atkinson Hyperlegible Next Variable, system-ui, sans-serif"
    fontSize: "1.0625rem"
    fontWeight: 650
    lineHeight: 1.2
  body:
    fontFamily: "Atkinson Hyperlegible Next Variable, system-ui, sans-serif"
    fontSize: "1rem"
    fontWeight: 400
    lineHeight: 1.45
    fontFeature: "\"tnum\" 1"
  small:
    fontFamily: "Atkinson Hyperlegible Next Variable, system-ui, sans-serif"
    fontSize: "0.9375rem"
    fontWeight: 400
    lineHeight: 1.4
  meta:
    fontFamily: "Atkinson Hyperlegible Next Variable, system-ui, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 400
    lineHeight: 1.35
  label:
    fontFamily: "Atkinson Hyperlegible Next Variable, system-ui, sans-serif"
    fontSize: "0.8125rem"
    fontWeight: 700
    lineHeight: 1.25
  micro:
    fontFamily: "Atkinson Hyperlegible Next Variable, system-ui, sans-serif"
    fontSize: "0.6875rem"
    fontWeight: 700
    letterSpacing: "0.05em"
rounded:
  plate: "12px"
  control: "8px"
  segment: "7px"
  tag: "6px"
  sticker: "5px"
  track: "10px"
  sheet: "16px"
spacing:
  tap: "44px"
  page-x: "16px"
  max: "40rem"
  tab-bar: "60px"
  rail: "5.75rem"
  rail-wide: "14rem"
  split-side: "22rem"
  list-panel: "19rem"
components:
  button-primary:
    backgroundColor: "{colors.gilt}"
    textColor: "{colors.ground}"
    rounded: "{rounded.control}"
    padding: "0 17px"
    height: "44px"
  button-primary-hover:
    backgroundColor: "{colors.gilt-hover}"
  button-secondary:
    backgroundColor: "{colors.plate}"
    textColor: "{colors.text}"
    rounded: "{rounded.control}"
    padding: "0 17px"
    height: "44px"
  field:
    backgroundColor: "{colors.plate}"
    textColor: "{colors.text}"
    rounded: "{rounded.control}"
    padding: "9px 12px"
    height: "48px"
  plate:
    backgroundColor: "{colors.plate}"
    rounded: "{rounded.plate}"
  level-track:
    backgroundColor: "{colors.inset}"
    rounded: "{rounded.track}"
    padding: "3px"
  level-plenty:
    backgroundColor: "{colors.hover}"
    textColor: "{colors.ok-ink}"
    rounded: "{rounded.segment}"
    height: "44px"
  level-low:
    backgroundColor: "{colors.caution}"
    textColor: "{colors.ground}"
    rounded: "{rounded.segment}"
    height: "44px"
  level-gone:
    backgroundColor: "{colors.alert}"
    textColor: "{colors.ground}"
    rounded: "{rounded.segment}"
    height: "44px"
  tag:
    backgroundColor: "{colors.inset}"
    textColor: "{colors.text2}"
    rounded: "{rounded.tag}"
    padding: "0 8px"
    height: "24px"
  sticker:
    backgroundColor: "{colors.text2}"
    textColor: "{colors.plate}"
    rounded: "{rounded.sticker}"
    height: "24px"
  tab-bar:
    backgroundColor: "{colors.plate}"
    textColor: "{colors.text2}"
    height: "{spacing.tab-bar}"
---

# Design System: Cupboard

## Overview

**Creative North Star: "Meridian in the Kitchen"**

Cupboard is set in the Meridian palette: warm enamel legends on night-slate grounds, stepped ground, plate, inset, with a 1px rule on every edge, and a single gilt accent for "here" and the one primary action. Light mode is its paper counterpart, made from the same hues darkened until text and state colours meet WCAG AA, not an inversion. The layout stays a standard mobile app (bottom tabs on phones, a left rail on iPad, grouped rows, segmented controls, a bottom sheet or dialog), so nobody has to learn it.

The signature move is the date sticker: a small label with a tab and the weekday and date beside it. For later it reads "USE BY" or "BEST BEFORE" in plain tones; when soon the tab says "TODAY" or "TOMORROW" in amber. Past a best-before it reads "2 DAYS PAST" in the same amber, because that date is a guide and a past one means "use this first". Past a use-by, a safety date, it reads "2 DAYS OVER" in red: the one alarm. It sits on its own line under a chilled item, with the three-segment level control (Plenty, Low, Gone) above it.

Used one-handed in a bright kitchen or a dim one, and on an iPad on a stand with a hardware keyboard. It is tuned for scanning: name, level, date, in that order, with 44px targets and nothing that moves without meaning.

**Key Characteristics:**
- Night-slate grounds by default on dark, warm paper on light; Appearance (System, Light, Dark) in Settings, applied before first paint.
- Gilt (the accent) marks only "here" (the current tab, focus) and the primary button. Text links and quiet buttons take the link blue.
- State colours only report: Plenty is quiet (a tinted segment with a teal outline and the word), Low is amber, Gone is alert red. Never colour alone: the word is always there.
- One family, Atkinson Hyperlegible Next, tabular figures throughout.
- Flat by tone and a 1px rule; the only shadow belongs to the sheet and the toast.
- Corners step 12 / 8 / 6 / 5 by depth.

## Colors

The Meridian palette as given for dark; a derived paper variant for light. Restrained: neutrals, one accent, three states, one link colour.

### Primary
- **Gilt** (`#c9a24f`; hover `#d8b468`): the primary button fill (ground-coloured text, 7:1), the current tab, the focus ring. On paper, text and rings that need gilt use **Gilt ink** (`#7a5a0e`) because the fill is too light to carry text.
- **Link** (`#8fb0d3` dark, `#2c5c8c` light): text links and quiet buttons.

### Neutral
- **Ground**: the page. **Plate**: raised surfaces (cards, rows, sheets, bars). **Inset**: wells (segmented tracks, chips, notes). **Hover** and **Selection**: pressed and chosen fills. **Rule**: every edge and divider. **Text**, **Text 2** (secondary text, 7:1 on ground), **Muted** (icons and decoration only; never text).
- Paper counterparts: ground `#f1ede1`, plate `#fbf9f2`, inset `#e6e1d2`, rule `#d0cab8`, text `#1b2029`, text 2 `#555146`.

### State
- **Ok** `#6fb39a` (text `#8cc7b0` dark, `#2a6a54` light), **Caution** `#e0954f` (text `#8a4a0a` on paper), **Alert** `#e06c5a` (text `#ea8676` dark; `#c03a28` fill with white text and `#a8301f` text on paper). Tints are the state colour at about 16 to 22% over the plate.
- The categorical series (`#8fb0d3 #6fb39a #d39a8f #a99ad6`) exist in the palette but Cupboard never uses them: no series are drawn.

### Named Rules
**The Here and On Rule.** Gilt marks where you are and the one thing to press. If gilt does anything else, it is wrong.

**The Reporting Rule.** Ok, Caution and Alert say what state something is in. They never decorate, and they never carry meaning without a word beside them.

## Typography

**Family:** Atkinson Hyperlegible Next Variable (self-hosted via fontsource) with system-ui behind it. One family; hierarchy by weight and size.

- **Title** (650, 1.75rem): the screen name.
- **Section** (650, 1.0625rem): group headings.
- **Body** (400, 1rem): rows and copy. Item names run 700 at 1.0625rem.
- **Meta** (400, 0.875rem, Text 2): categories, helper lines.
- **Label** (700, 0.8125rem, Text 2): counts, field labels. Sentence case, no tracking.
- The sticker's tab is the only uppercase, at 0.6875rem with 0.05em tracking.
- Inputs are 16px so iOS never zooms.

## Layout

Cupboard is used on iPhone and iPad (installed to the home screen, portrait and landscape, Split View and Slide Over), with touch first and a hardware keyboard welcome. Layout follows two rules: the **viewport** picks the navigation, and the **content width** picks the screen layout.

### Breakpoints
- **Compact, under 700px** (phones, Slide Over, narrow Split View down to 320px): one column, 16px side padding plus the safe-area insets, a bottom tab bar (60px plus the home-indicator inset). Sticky action bars sit directly above the tab bar.
- **Regular, 700px and up** (iPad, wide Split View): the tab bar becomes a left rail, 5.75rem wide with icon over label, and from **1024px** 14rem wide with the app mark, name and horizontal items. Page padding grows to 1.5rem, and to 2rem from 1024px. Sticky bars sit at the bottom edge of the content.
- **Content width** (container queries on the area beside the rail, so Split View and the rail are accounted for): from **40rem** lists flow into two columns (`flow`) and an ask box puts its button beside the field; from **48rem** Stock splits into a sticky working column (say it, filter, use soon) of 22rem beside the location groups, and Settings runs two columns; from **52rem** Confirm and Cooked become two panes (what was said and the correction box beside the changes), with the action bar full width underneath; from **56rem** the List total moves into a 19rem side panel with its action; from **60rem** the three Cook ideas sit side by side, below that each idea is a wide card (text, then stock and action).
- A list line has its own container: under 40rem it stacks (name and price, product, stepper); from 40rem it becomes one row (name, product, stepper, price).
- Page widths cap at 40rem (compact), 60rem (Settings), 64rem (Confirm, Cooked), 72rem (List) and 80rem (Stock, Cook), centred.

### Touch and keyboard
Every target stays at 44px or more at every width. Hover styles apply only on fine pointers. Escape closes the edit dialog, Enter submits forms, and Command or Control with Enter sends a dictation or correction box. Focus rings are always visible.

### Edit surfaces
The edit form is a bottom sheet in compact and a centred 32rem dialog from 700px.

## Elevation & Depth
## Elevation & Depth

Flat by tone: ground, plate, inset, with a 1px rule. The bottom sheet and the toast carry the only shadows. No glass, no gradients, no blur.

## Shapes

Plates and cards 12px; buttons, fields and tracks 8 to 10px; segments 7px; tags 6px; stickers 5px with a 1.5px border. Every container edge is a 1px rule.

## Components

- **Buttons:** 44px high, 8px corners, 650 weight. Primary (gilt, ground-coloured text), secondary (plate and rule), quiet (link-coloured text), danger (alert text, outlined). Busy keeps the label and adds a 16px spinner; width does not change. A disabled primary drops to an inset fill with muted text.
- **Level control:** three 44px segments on an inset track. Plenty chosen is a tinted segment with an Ok outline and Ok text; Low chosen is a solid Caution fill; Gone chosen is a deep alert fill (`#ad3c2e` in dark, `#c03a28` in light) with an alert-text ring, so it stays apart from Caution even in dark. All three are always spelled out. One tab stop per control; the arrow keys move between the three.
- **Use-by sticker:** see Overview.
- **Rows:** plate groups divided by rules, 10 to 12px vertical padding.
- **Fields:** 48px, 8px corners, an edge colour that reaches 3:1 against its surround (`#86806e` on paper, `#6a717d` on dark), a gilt-ink border and soft gilt ring on focus. Row dividers and card edges use the softer rule.
- **Tags and chips:** small inset-toned labels for source, minutes, stock items used; state tags use the state tint and text.
- **Navigation:** a bottom tab bar (compact) or a left rail (regular); the current item is gilt-ink text with a 3px gilt mark on the bar, a gilt-tint pill in the rail.
- **Bottom sheet / dialog:** edit an item; rounded top corners and a 240ms rise in compact, a centred dialog from 700px.
- **Waiting:** a status line that changes as the work proceeds, a shimmer bar and skeleton cards; used for the 5 to 20 second AI calls.
- **Notice:** a short toast at the top safe area (so it never covers the rows or the action bar) on the hover tone with a selection edge; it can carry a link or an Undo.
- **Offline:** a fixed warm strip at the top while the device is offline; the layout does not move.

## Motion

State changes 150ms on an exponential ease-out; the sheet rises 240ms; shimmer and spinner while waiting. Nothing animates on page load. Reduced motion turns shimmer, entrance and transitions off.

## Do's and Don'ts

### Do:
- **Do** spell out the level and the use-by state in words as well as colour.
- **Do** keep gilt to "here" and the one primary action.
- **Do** keep every tap target at 44px or more and every input at 16px.
- **Do** make slow work look slow on purpose.
- **Do** keep prices in pounds with tabular figures and label totals as estimates.

### Don't:
- **Don't** use state colours for decoration, or Plenty as a loud fill.
- **Don't** add shadows, gradients or glass; separate surfaces by tone and rule.
- **Don't** introduce a second typeface, or uppercase labels beyond the sticker tab.
- **Don't** hide a destructive action behind a single tap: it asks once, inline.

---
name: Prescription Management System
description: Calm clinical workspace for general-practice chambers, from booking to printed prescription.
colors:
  clinical-teal: "#0c857f"
  clinical-teal-deep: "#0d6a67"
  clinical-teal-wash: "#effbf9"
  mint-mist: "#d7f5f0"
  chamber-night: "#082a2e"
  sidebar-hover: "#0e383d"
  sidebar-active: "#12474c"
  sidebar-muted: "#86a8ab"
  sidebar-marker: "#2dd4bf"
  chart-blue: "#4472f3"
  page-mist: "#f1f6f6"
  surface: "#ffffff"
  hairline: "#e1ebeb"
  control-line: "#d5e2e2"
  table-head: "#f6fafa"
  ink: "#132226"
  ink-soft: "#35464a"
  ink-muted: "#63777c"
  placeholder: "#7b8e92"
  danger: "#dc2626"
  success: "#059669"
  warning: "#d97706"
typography:
  page-title:
    fontFamily: "Plus Jakarta Sans, Inter, sans-serif"
    fontSize: "22px"
    fontWeight: 800
    lineHeight: 1.25
    letterSpacing: "-0.025em"
  stat-value:
    fontFamily: "Plus Jakarta Sans, Inter, sans-serif"
    fontSize: "22px"
    fontWeight: 700
    lineHeight: 1.25
    letterSpacing: "-0.025em"
    fontFeature: "tnum"
  card-title:
    fontFamily: "Plus Jakarta Sans, Inter, sans-serif"
    fontSize: "16px"
    fontWeight: 700
  section-title:
    fontFamily: "Plus Jakarta Sans, Inter, sans-serif"
    fontSize: "15px"
    fontWeight: 700
  body:
    fontFamily: "Inter, Noto Sans Bengali, sans-serif"
    fontSize: "13.5px"
    fontWeight: 400
    fontFeature: "cv02, cv03, cv04, cv11"
  control:
    fontFamily: "Inter, Noto Sans Bengali, sans-serif"
    fontSize: "13px"
    fontWeight: 400
  label:
    fontFamily: "Inter, sans-serif"
    fontSize: "12px"
    fontWeight: 500
  eyebrow:
    fontFamily: "Inter, sans-serif"
    fontSize: "11px"
    fontWeight: 600
    letterSpacing: "0.08em"
rounded:
  sm: "8px"
  control: "10px"
  xl: "12px"
  2xl: "16px"
  card: "18px"
  banner: "22px"
  pill: "9999px"
spacing:
  card: "16px"
  cell-x: "16px"
  cell-y: "12px"
  control-x: "12px"
  button-x: "16px"
components:
  button-primary:
    backgroundColor: "{colors.clinical-teal}"
    textColor: "{colors.surface}"
    rounded: "{rounded.xl}"
    padding: "0 16px"
    height: "40px"
  button-secondary:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink-soft}"
    rounded: "{rounded.xl}"
    padding: "0 16px"
    height: "40px"
  button-secondary-hover:
    backgroundColor: "{colors.clinical-teal-wash}"
    textColor: "{colors.clinical-teal-deep}"
  button-ghost:
    textColor: "{colors.ink-muted}"
    rounded: "{rounded.xl}"
    padding: "0 12px"
    height: "40px"
  button-danger:
    backgroundColor: "{colors.danger}"
    textColor: "{colors.surface}"
    rounded: "{rounded.xl}"
    height: "40px"
  button-sm:
    rounded: "{rounded.sm}"
    padding: "0 12px"
    height: "32px"
  input:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    typography: "{typography.control}"
    rounded: "{rounded.control}"
    padding: "0 12px"
    height: "40px"
  card:
    backgroundColor: "{colors.surface}"
    rounded: "{rounded.card}"
    padding: "{spacing.card}"
  badge:
    rounded: "{rounded.pill}"
    padding: "2px 8px"
  table-header:
    backgroundColor: "{colors.table-head}"
    textColor: "{colors.ink-muted}"
    typography: "{typography.eyebrow}"
  sidebar:
    backgroundColor: "{colors.chamber-night}"
    textColor: "{colors.sidebar-muted}"
    width: "256px"
  sidebar-item-active:
    backgroundColor: "{colors.sidebar-active}"
    textColor: "{colors.surface}"
    rounded: "{rounded.control}"
---

# Design System: Prescription Management System

## Overview
**Creative North Star: "The Calm Chamber"**

The app should feel like a tidy consulting room at the start of a long clinic day: pale, quiet and in order, with one clinical colour that appears only where it means something. A doctor works through patients in a few minutes each, so the screen must never compete with the person in the room. Calm comes from restraint. The page is a soft mint-grey, content sits on white cards with gentle lift, and a deep-teal sidebar holds the room together like a wall.

Teal is the colour of scrubs and sterile packaging, and it marks the action that matters: the primary button, the active nav item, the focused field, the link. Everything else is ink on white. Status colours (amber, emerald, red) appear only for status and never for decoration.

Calm is not cramped. The system rejects the dense hospital-ERP look of grey, packed forms, tiny controls and walls of borders. Density comes from clear grouping on cards and tables that are easy to scan, never from squeezing.

**Key Characteristics:**
- Pale mint-grey page, white cards, deep-teal sidebar.
- One brand colour (clinical teal), used with intent; a second blue only for charts and "new" markers.
- Plus Jakarta Sans for headings and big numbers, Inter for everything else, Noto Sans Bengali for Bangla text.
- Soft, rounded shapes (10–18px), with a quiet lift on cards.
- Desktop first; tables scroll sideways on phones with edge shadows.

## Colors
A calm clinical palette: neutrals tinted toward teal, one clinical brand colour, and semantic colours kept for status.

### Primary
- **Clinical Teal** (#0c857f): primary buttons, focus rings, checkbox and radio accents, active states. Keeps white text above 4.5:1.
- **Clinical Teal Deep** (#0d6a67): links, hover text on secondary buttons, info badges.
- **Clinical Teal Wash** (#effbf9) and **Mint Mist** (#d7f5f0): hover fills, form-section headers, selection.

### Secondary
- **Chart Blue** (#4472f3): charts, highlights and "new" markers only.

### Neutral
- **Chamber Night** (#082a2e): the sidebar, drawn as a vertical gradient from #06262b to #0c4a4c. The hover (#0e383d) and active (#12474c) fills sit inside it, the muted text is #86a8ab, and the active marker is bright teal (#2dd4bf).
- **Page Mist** (#f1f6f6): the app background behind every card.
- **Surface** (#ffffff): cards, inputs, tables.
- **Hairline** (#e1ebeb) for card and table borders, and **Control Line** (#d5e2e2) for input and secondary-button borders.
- **Ink** (#132226), **Ink Soft** (#35464a) and **Ink Muted** (#63777c): headings, body text, and secondary text.

### Named Rules
**The Teal Means Act Rule.** Clinical teal marks the next action or the current place. If a teal element can't be clicked, isn't focused and isn't the active state, it shouldn't be teal.

**The Status Only Rule.** Amber, emerald and red appear only in badges, alerts and destructive or success buttons, and always paired with text.

## Typography
**Display Font:** Plus Jakarta Sans (600/700/800), for page titles, card titles and big numbers. It is a little warmer and rounder than the body face.
**Body Font:** Inter, with character variants cv02, cv03, cv04 and cv11, falling back to Noto Sans Bengali so Bangla prescription text ("খাবার পরে") never drops to a small system font.

### Hierarchy
- **Page Title** (800, 22px, tight tracking): one per page, in the page header.
- **Stat Value** (700, 22px, tabular figures): dashboard figures.
- **Card Title** (700, 16px) and **Section Title** (700, 15px): card and form-section headings.
- **Body** (400, 13.5px): table cells and running text. Controls use 13px.
- **Label** (500, 12px): form labels and stat labels. Hints and errors use 11px.
- **Eyebrow** (600, 11px, uppercase, 0.08em): table headers and sidebar section labels only.

**The Tabular Money Rule.** Tables and anything with `.tabular` use tabular figures, so money and dates line up.

## Layout
- App shell: a fixed sidebar (256px, folding to a 72px rail), a 56px top navbar, and content on Page Mist.
- Page header: the title on the left and actions on the right, stacking on small screens.
- Cards pad 16px; table cells pad 16px across and 12px down; form sections space their fields 16px apart.
- Breakpoints follow Tailwind defaults (sm 640, md 768, lg 1024, xl 1280). Desktop first, and phones must stay usable: wide tables scroll sideways inside `.table-container`, with soft edge shadows showing that more columns are there.

## Elevation & Depth
Surfaces lift gently. Cards carry a soft ambient shadow; menus and dialogs float higher. Dark mode drops card shadows and relies on borders.

**Shadow Vocabulary**
- **soft** (`0 1px 2px 0 rgb(9 40 44 / 0.05)`): inputs, secondary buttons, small solid buttons.
- **card** (`0 1px 2px rgb(6 42 48 / 0.04), 0 12px 28px -16px rgb(6 42 48 / 0.18)`): every card and table container.
- **elevated** (`0 8px 22px -6px rgb(9 40 44 / 0.14), 0 2px 6px -2px rgb(9 40 44 / 0.06)`): card hover and emphasised cards.
- **popover** (`0 12px 32px -4px rgb(15 23 42 / 0.16), 0 4px 8px -4px rgb(15 23 42 / 0.08)`): dropdowns, menus, dialogs.
- **primary button glow** (`inset 0 1px 0 rgb(255 255 255 / 0.18), 0 10px 18px -10px rgb(15 118 110 / 0.8)`): the primary button only.

**The Quiet Lift Rule.** Shadows are tinted toward teal-black and soft enough that a card reads as resting on the page, never hovering above it.

## Shapes
Soft and rounded throughout: cards and tables at 18px, the hero banner at 22px, buttons at 12px (8px when small), inputs and icon buttons at 10px, badges as pills. Borders are a single hairline (1px) in the teal-tinted greys. Status badges lead with a small dot, like the lamp on a monitor.

## Components

### Buttons
Solid, rounded and confident, with a 1px press on click.
- **Primary:** a teal gradient from #128c82 to #0b5f5a, white text, 40px tall, 12px radius, with the primary glow. Hover darkens to #0f7f76 → #094f4b.
- **Secondary:** white with a Control Line border and Ink Soft text. Hover gives a teal-300 border, a teal wash fill and deep-teal text.
- **Ghost:** no fill, Ink Muted text; hover gives a teal wash.
- **Danger / Success:** solid red-600 / emerald-600 with the soft shadow.
- **Small:** 32px tall, 8px radius, 12px text. **Icon:** 32px square, 10px radius.
- Disabled: 50% opacity and no pointer events. Focus: a 2px teal ring offset from the button.

### Inputs
A 40px white field with a Control Line border, 10px radius and 13px text. Hover darkens the border; focus turns it teal with a 3px teal ring at 15%. `aria-invalid` turns the border and ring red. Selects use the same field with a slate chevron. Labels are 12px medium, hints and errors 11px.

### Cards
White, with an 18px radius, a hairline border, the card shadow and 16px padding. A card header spans the full width with a bottom hairline. A form section adds a title strip on a light teal wash.

### Badges
Pill-shaped, 11px semibold, with a tint fill and an inset ring of the same hue. Appointment-status badges (pending, confirmed, completed, cancelled) lead with a dot.

### Tables
Inside a rounded table container with the card shadow. The header is sticky on #f6fafa with 11px uppercase labels; rows have 13.5px text, hairline dividers (#eef4f4) and a faint teal wash on hover.

### Navigation (sidebar)
Chamber Night with a vertical gradient, muted teal-grey labels, uppercase section labels and 18px line icons. The active item gets a lighter teal fill and white text; active sub-items get a 2px bright-teal marker on the guide line.

### Hero Banner (signature)
Opens the dashboard: a 22px-radius band with a 120° gradient from #07383d through #0f766e to #1496a0, white text and on-dark buttons (outlined glass or solid white). It appears once per page at most.

## Do's and Don'ts

### Do:
- **Do** use the `.card`, `.btn-*`, `.form-*`, `.badge-*` and `.data-table` classes from `globals.css`, not one-off Tailwind.
- **Do** keep clinical teal (#0c857f) for actions, focus and the active state.
- **Do** use tabular figures for money, dates and vitals.
- **Do** keep one control height (40px) across inputs, selects and buttons in a row.
- **Do** let wide tables scroll inside `.table-container` on phones.

### Don't:
- **Don't** build the dense hospital-ERP look: grey, packed forms, tiny controls, borders on everything.
- **Don't** use violet or purple anywhere; it was removed on purpose.
- **Don't** bring back the retired glass, glow, shimmer or floating-icon effects; their classes are kept only as no-ops.
- **Don't** use status colours for decoration.
- **Don't** use more than one hero banner per page.

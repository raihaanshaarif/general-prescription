---
name: Prescription Management System
description: Calm clinical workspace for general-practice chambers, from booking to printed prescription.
colors:
  clinical-blue: "#2c5dcb"
  clinical-blue-deep: "#2449a6"
  clinical-blue-wash: "#f0f5fe"
  clinical-blue-marker: "#6b99ef"
  sidebar-navy: "#0e1525"
  sidebar-hover: "#172036"
  sidebar-active: "rgb(255 255 255 / 0.08)"
  sidebar-border: "#1c2638"
  sidebar-muted: "#8e99ae"
  chart-teal: "#18a08d"
  page: "#F4F6F9"
  surface: "#ffffff"
  hairline: "#e3e7ed"
  control-line: "#cdd3dc"
  table-head: "#f8f9fb"
  ink: "#121926"
  ink-soft: "#364152"
  ink-muted: "#667085"
  placeholder: "#7A8494"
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
    backgroundColor: "{colors.clinical-blue}"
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
    backgroundColor: "{colors.table-head}"
    textColor: "{colors.ink}"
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
    backgroundColor: "{colors.sidebar-navy}"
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

The app should feel like a tidy consulting room at the start of a long clinic day: pale, quiet and in order, with one clinical colour that appears only where it means something. A doctor works through patients in a few minutes each, so the screen must never compete with the person in the room. Calm comes from restraint. The page is a cool, near-neutral grey, content sits on flat white cards with a hairline border, and a navy sidebar holds the room together like a wall.

Clinical blue is the colour of the hospital systems people already trust, and it marks the action that matters: the primary button, the active nav item, the focused field, the link. Everything else is ink on white. Status colours (amber, emerald, red) appear only for status and never for decoration.

Calm is not cramped. The system rejects the dense hospital-ERP look of grey, packed forms, tiny controls and walls of borders. Density comes from clear grouping on cards and tables that are easy to scan, never from squeezing.

**Key Characteristics:**
- Cool grey page, flat white cards, navy sidebar. No gradients and no glows.
- One brand colour (clinical blue), used with intent; a teal accent only for chart series.
- Plus Jakarta Sans for headings and big numbers, Inter for everything else, Noto Sans Bengali for Bangla text.
- Modest radii (8–12px) and near-flat cards.
- Desktop first; tables scroll sideways on phones with edge shadows.

## Colors
An enterprise clinical palette: cool near-neutral greys (paper and steel, not tinted toward the brand), one clinical blue, and semantic colours kept for status. Everything is flat: no gradients, glows or blurred blobs in the app UI.

### Primary
- **Clinical Blue** (#2c5dcb, primary-600): primary buttons, focus rings, checkbox and radio accents, active states. Keeps white text above 4.5:1.
- **Clinical Blue Deep** (#2449a6, primary-700): links, button hover, info badges.
- **Clinical Blue Wash** (#f0f5fe, primary-50): selection and the faintest brand tint.

### Secondary
- **Chart Teal** (#18a08d, accent-500): chart series only. Never on buttons, links, IDs or text.

### Neutral
- **Sidebar Navy** (#0e1525): the sidebar, a flat fill. Hover is #172036 (white at 6% on items), the active item is white at 8% with white text, the muted text is #8e99ae, and the active marker is primary-400 (#6b99ef).
- **Page** (#F4F6F9): the app background behind every card.
- **Surface** (#ffffff): cards, inputs, tables.
- **Hairline** (#e3e7ed, slate-200) for card and table borders, and **Control Line** (#cdd3dc, slate-300) for input and secondary-button borders.
- **Ink** (#121926, slate-900), **Ink Soft** (#364152, slate-700) and **Ink Muted** (#667085, slate-500): headings, body text, and secondary text. **Placeholder** text is #7A8494.

### Named Rules
**The Blue Means Act Rule.** Clinical blue marks the next action or the current place. If a blue element can't be clicked, isn't focused and isn't the active state, it shouldn't be blue. Patient IDs, initials and money amounts are slate, not blue.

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
Surfaces are near-flat. Cards carry a 1px hairline and the faintest shadow; menus and dialogs float higher. Dark mode drops card shadows and relies on borders.

**Shadow Vocabulary**
- **soft** (`0 1px 2px 0 rgb(16 24 40 / 0.05)`): inputs, secondary buttons, small solid buttons.
- **card** (`0 1px 2px rgb(16 24 40 / 0.04)`): every card and table container.
- **elevated** (`0 6px 16px -6px rgb(16 24 40 / 0.12), 0 2px 4px -2px rgb(16 24 40 / 0.05)`): card hover and emphasised cards.
- **popover** (`0 12px 32px -4px rgb(15 23 42 / 0.16), 0 4px 8px -4px rgb(15 23 42 / 0.08)`): dropdowns, menus, dialogs.

**The Flat Rule.** Shadows are neutral grey-black and barely there. No coloured glows, no gradient fills, no blur-3xl blobs in the app UI (the printed prescription is separate).

## Shapes
Modest radii: cards and tables at 12px, buttons at 8px, badges as pills. Borders are a single hairline (1px) in neutral slate. Status badges lead with a small dot, like the lamp on a monitor.

## Components

### Buttons
Solid, rounded and confident, with a 1px press on click.
- **Primary:** flat clinical blue (primary-600), white text, 40px tall, 8px radius. Hover primary-700, press primary-800.
- **Secondary:** white with a Control Line border and Ink Soft text. Hover darkens the border, fills slate-50 and turns the text Ink.
- **Ghost:** no fill, slate-600 text; hover gives a slate-100 fill.
- **Danger / Success:** solid red-600 / emerald-600 with the soft shadow.
- **Small:** 32px tall, 8px radius, 12px text. **Icon:** 32px square, 10px radius.
- Disabled: 50% opacity and no pointer events. Focus: a 2px blue ring offset from the button.

### Inputs
A 40px white field with a Control Line border, 10px radius and 13px text. Hover darkens the border; focus turns it blue with a 3px blue ring at 15%. `aria-invalid` turns the border and ring red. Selects use the same field with a slate chevron. Labels are 12px medium, hints and errors 11px.

### Cards
White, with a 12px radius, a hairline border, the card shadow and 16px padding. A card header spans the full width with a bottom hairline.

### Badges
Pill-shaped, 11px semibold, with a tint fill and an inset ring of the same hue. Appointment-status badges (pending, confirmed, completed, cancelled) lead with a dot.

### Tables
Inside a rounded table container with the card shadow. The header is sticky on slate-50 (#f8f9fb) with 11px uppercase slate-600 labels; rows have 13.5px text, slate-100 dividers and a slate-50 fill on hover.

### Navigation (sidebar)
Flat Sidebar Navy, muted grey-blue labels, uppercase section labels and 18px line icons. The active item gets a white-at-8% fill and white text; active sub-items get a 2px primary-400 marker on the guide line. The logo tile is flat primary-600.

### Hero Banner
Opens the dashboard: a plain card holding the greeting, key actions and today's figures. It appears once per page at most.

## Do's and Don'ts

### Do:
- **Do** use the `.card`, `.btn-*`, `.form-*`, `.badge-*` and `.data-table` classes from `globals.css`, not one-off Tailwind.
- **Do** keep clinical blue (#2c5dcb) for actions, focus and the active state, and teal (#18a08d) for chart series only.
- **Do** use tabular figures for money, dates and vitals.
- **Do** keep one control height (40px) across inputs, selects and buttons in a row.
- **Do** let wide tables scroll inside `.table-container` on phones.

### Don't:
- **Don't** build the dense hospital-ERP look: grey, packed forms, tiny controls, borders on everything.
- **Don't** use violet or purple anywhere; it was removed on purpose.
- **Don't** use gradients, glows, blurred blobs, or the retired glass, shimmer or floating-icon effects; their classes are kept only as no-ops.
- **Don't** use status colours for decoration.
- **Don't** use more than one hero banner per page.

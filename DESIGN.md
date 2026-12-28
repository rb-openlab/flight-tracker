---
name: Flight tracker and games on the real Earth
description: Quiet glass controls over one living Earth, lit by the real sun
colors:
  ink-night: "#ffffff"
  ink-day: "#10182f"
  ink-soft-night: "rgba(226,231,255,.78)"
  ink-soft-day: "rgba(16,24,47,.82)"
  space: "#080d24"
  deep-space: "#03040a"
  sheet-night: "#12183a"
  sheet-day: "#f3f6fa"
  glass-night: "rgba(20,25,54,.58)"
  glass-day: "rgba(246,250,252,.8)"
  glass-universe: "rgba(16,20,40,.46)"
  glass-tracker-night: "rgba(24,29,64,.5)"
  glass-tracker-day: "rgba(246,250,248,.74)"
  field-night: "rgba(255,255,255,.09)"
  field-day: "rgba(16,24,47,.07)"
  route-amber: "#f8bd62"
  ok-night: "#6fe39a"
  ok-day: "#157a42"
  warn-night: "#ffb14a"
  warn-day: "#8a4b00"
  bad-night: "#ff7466"
  bad-day: "#b3261e"
typography:
  display: { fontFamily: "Geist, -apple-system, system-ui, sans-serif", fontSize: "72px", fontWeight: 400, lineHeight: "72px", letterSpacing: "-.045em" }
  title: { fontFamily: "Geist, system-ui, sans-serif", fontSize: "28px", fontWeight: 500, lineHeight: "32px", letterSpacing: "-.02em" }
  body: { fontFamily: "Geist, -apple-system, system-ui, sans-serif", fontSize: "16px", fontWeight: 400, lineHeight: "24px" }
  label: { fontFamily: "Geist, -apple-system, system-ui, sans-serif", fontSize: "14px", fontWeight: 400 }
rounded:
  row: "16px"
  chip: "20px"
  panel: "24px"
  button: "28px"
  dialog: "32px"
  capsule: "40px"
spacing:
  xs: "8px"
  sm: "16px"
  md: "24px"
  lg: "32px"
components:
  button-go-night: { backgroundColor: "{colors.ink-night}", textColor: "{colors.ink-day}", rounded: "{rounded.button}", padding: "0 32px", height: "56px" }
  button-go-day: { backgroundColor: "{colors.ink-day}", textColor: "{colors.ink-night}", rounded: "{rounded.button}", padding: "0 32px", height: "56px" }
  button-quiet: { backgroundColor: "{colors.field-night}", rounded: "{rounded.panel}", padding: "0 24px", height: "48px" }
  button-round: { backgroundColor: "{colors.glass-night}", rounded: "{rounded.panel}", size: "48px" }
  chip: { backgroundColor: "{colors.field-night}", typography: "{typography.label}", rounded: "{rounded.chip}", padding: "0 16px", height: "40px" }
  chip-selected: { backgroundColor: "{colors.ink-night}", textColor: "{colors.ink-day}" }
  input: { backgroundColor: "{colors.field-night}", rounded: "{rounded.panel}", padding: "0 24px", height: "48px" }
  row: { rounded: "{rounded.row}", padding: "8px 16px" }
  panel-night: { backgroundColor: "{colors.glass-night}", textColor: "{colors.ink-night}", rounded: "{rounded.panel}" }
  panel-day: { backgroundColor: "{colors.glass-day}", textColor: "{colors.ink-day}", rounded: "{rounded.panel}" }
---

# Design System: Flight tracker and games on the real Earth

## Overview

**Creative North Star: "Glass over the Living Earth"**

The Earth fills the screen. The interface is a few pieces of glass laid on top of it. Colour, drama and detail belong to the world: sky, streets, aircraft, stars. The controls stay navy, white and see-through.

The light is real. When the sun rises over the place on screen, the glass turns pale and the words turn navy. When it sets, the glass turns dark and the words turn white. Nobody chooses a theme.

Panels are small, sit at the edges and can mostly be put away. The tracker folds its headline, trip card and search. Universe can hide everything except one button that brings it back.

**Key Characteristics:**
- One full-screen 3D view per page, with glass at the edges.
- Two sets of glass, dark and light, switched by the sun.
- One type family, two weights, four sizes.
- Round shapes: 24px panels and pill controls.
- Almost no colour in the controls. Colour means state, or the flight's route.

## Colors

Navy and white swap places with the sun. The colours that remain carry a meaning.

### Primary
- **Ink** (`--ink`): white at night, deep navy by day. In the games `--accent` has the same value and fills the main action and the selected choice.

### Secondary
- **Route Amber** (tracker at night only): flight progress, the plane marker, the destination ring and the route line. By day the tracker's accent is navy.

### Tertiary
- **State colours** (`--ok`, `--warn`, `--bad`): each has a bright value for dark glass and a deep value for light glass. The tracker's day green is its own (#1f9d57) and is used only for a dot.

### Neutral
- **Soft Ink** (`--ink-2`): labels, second lines, placeholders.
- **Glass** (`--glass`): every panel. The games share one pair. The tracker has a slightly clearer pair. Universe is always dark: 46% on panels blurred by the scene, 62% on the rest.
- **Field** (`--field`): inputs, quiet buttons, chips, selected and hovered rows. A thin tint on the glass, never a second sheet of glass.
- **Rule and Track** (`--rule`, `--track`): 1px dividers and the empty part of bars.
- **Space**: the page behind the canvas, and the games page. Universe uses Deep Space.
- **Sheet** (tracker): solid dialogs, and the desktop search panel at 88%.

### Named Rules
**The Sun Decides Rule.** Light and dark glass follow the light at the place shown, through the `.day` class. The games switch when daylight passes 0.45. The tracker switches when following a flight with the sun up, and stays dark over the whole globe. The big map and street photographs always use light glass.

**The Both Skies Rule.** Every text and state colour needs a night value and a day value. The target for text is at least 4.5 to 1 on its glass.

## Typography

**Display, Title, Body and Label Font:** Geist (with -apple-system, system-ui, sans-serif). Only weights 400 and 500 are loaded. Figures are tabular, so live numbers do not jump.

### Hierarchy
- **Display** (400, 72px/72px, -.045em): the tracker's one large number. The clock is tighter (-.06em). A flight's final score uses 500 and -.04em.
- **Title** (500, 28px/32px, -.02em): panel titles, airport codes, instrument readings, questions. The birth sentence uses the same size on a 40px line, 36px on phones.
- **Body** (400, 16px/24px): sentences. Weight 500 marks names, values and buttons.
- **Label** (400, 14px): captions, second lines, chips and tabs. It sits on a 16px line in tight panels and 24px elsewhere.

### Named Rules
**The Four Sizes Rule.** Text is 72, 28, 16 or 14 pixels. On small screens a heading drops to the next size down (28 to 16), never to a new size. Labels drawn on the canvas use 14 and 16 too. Lettering on objects in the world, such as shop signs and number plates, is not interface text.

**The Two Weights Rule.** Regular and medium only. Emphasis comes from 500 or full ink, never from bold or italics.

## Layout

The canvas fills the window. Panels are placed on its edges: 24px in on a computer, 8px in on a phone in the games, 16px in the tracker. Phone edges also respect the safe areas. Spacing steps are 8, 16, 24 and 32. Neighbouring controls sit 8px apart, or 4px on narrow phones.

- **Tracker:** from 1024px wide and 560px high, search stays open on the left (368px) and the view fills the rest. Below that, search is a centred dialog from 600px and a bottom sheet under 600px.
- **Game start screens:** a 400px panel on the left, the world on the right, and the start capsule at bottom right. At 760px and below the panel becomes the lower half of the screen.
- **In play:** place and status at top left, round tools at top right, life or stick at bottom left, map or lever at bottom right, the current offer at bottom centre.
- **Phones in Walk and Life:** the street comes first. Only Your life, Photo and Pause stay at the top; the map, people, passport, look and street photo open from the pause sheet, in two even columns. Only the name and the bars that run low are shown.
- **Phones on their side** (560px high or less): 8px edges and shorter panels.
- **Games page:** four pictures in a row, two by two below 1024px, one column at 560px and below. This page scrolls.

### Named Rules
**The One Thing at a Time Rule.** While a sheet is open, the toast, the prompt and the baby's buttons are hidden and wait behind it. A conversation hides what it would cover.

## Elevation & Depth

Depth comes from glass: blur (20px, saturation 1.5), a 1px edge brighter at the top and bottom, and one soft shadow. There is one level of glass. Things inside a panel use Field.

The blur has two sources. In the games, panels marked `.lens` turn off the browser's blur, and the scene's last drawing pass paints a blurred copy behind each one. This is far cheaper and protects 60 frames a second. Everything else uses `backdrop-filter`: the tracker, sheets, toasts, start panels, the birth card, the map and the street photographs.

### Shadow Vocabulary
- **Night** (`box-shadow: 0 16px 40px rgba(3,5,20,.38)`): all glass on the dark set.
- **Day** (`box-shadow: 0 16px 40px rgba(22,40,70,.2)`): all glass on the light set.
- **Words on the world** (`text-shadow`, dark and soft): place names and credits with no panel behind them.

### Named Rules
**The Scene Paints the Glass Rule.** A panel that stays on screen during play carries `.lens` with `.glass`. The scene reads its place and corner radius, so it must be a plain rounded rectangle.

## Shapes

Panels have 24px corners. Controls are pills: the radius is half the height. Rows and small cards inside panels use 16px. Capsules that hold a main action use 32px or 40px, so the button inside sits evenly. Tracker dialogs use 32px, with square lower corners when they rise from the bottom of a phone.

Icons are line drawings with round ends, drawn inline in the current text colour: 20px with a 1.8 stroke in the games, 24px with a 1.75 stroke in the tracker.

## Components

Controls feel calm and solid. Go, round and chip buttons answer a press by shrinking slightly (to .97 in the games, .95 in the tracker's top bar) in .16s.

### Buttons
- **Go:** the filled pill, 56px high, 48px inside a prompt. Medium weight. Disabled is half strength.
- **Quiet:** Field fill, 48px high, 56px beside a Go button on a sheet. Every other choice.
- **All games:** every start page has this link at the top, and every pause sheet ends with it (Universe has it under Show). Nobody needs the browser's back button to leave a game.
- **Long key lists:** more than twelve keys stand in two columns on a computer, so the buttons below stay in sight.
- **Round:** a 48px glass circle with one icon and a spoken name. 40px in Walk, Life and Fly on phones, 44px in Universe. Pressed or open tools fill with ink in Universe and on the map.
- **Tracker:** the same roles as `.wide-button.main` (filled) and `.wide-button` (1px outline), both 48px.

### Chips and Segments
Chips are 40px pills on Field, in Label size. Segments and tabs are a 48px track with 4px padding and 40px options. The selected one is filled with ink.

### Panels and Sheets
Panels are glass with 16px or 24px padding. A sheet is one glass panel, up to 560px wide with 32px padding, centred over a 35% navy veil. The life sheet is wider (720px) with a fixed header and footer.

### Inputs
48px pills. In the games they are Field with no border and 24px side padding. In the tracker they have a 1px Rule border and 16px side padding. Sliders and progress bars take the ink colour.

### Rows
At least 64px high in game lists, 56px in Universe and 48px in tracker results. Medium name, soft second line, value on the right. Long text ends in an ellipsis. Hover and selection use Field.

### Prompt and Toast
The prompt is a capsule with a name, a second line and one Go button. The toast is a short glass message that slides 8px and fades in .2s, and is announced politely to screen readers.

### The Birth Sentence
The first page of Live a life is one sentence in Title size on glass, over the family and the pram. The parts that can change are controls inside the sentence: the sex is a button, the name is a text field that grows with its content, the place opens the map. A 2px underline marks them. Hover adds Field. Below it are one Go button and quiet choices.

### The Four Windows
The games page is four pictures, each taken inside the game it opens. The whole picture is the link. The title and one sentence sit on a navy fade at its foot. On hover the picture grows 5% in .9s. With reduced motion it stays still.

### Focus and Touch
Keyboard focus is a 2px ink outline, 2px away from the control (4px on tracker buttons, drawn inside on rows, pictures and the canvas). Touch targets are at least 40px. The stick is 144px, 128px or 112px by page and screen. Run, Jump and Brake are 64px.

### Motion
Presses take .16s, panels appear in .2s to .24s, and glass changes with the sun in .4s. Curves start fast and settle. The one long moment is birth: white light clears into the first picture over 2.4s. Reduced motion cuts transitions to almost nothing and stops the camera's flights, the plane's sway and the flashing lights.

## Do's and Don'ts

### Do:
- **Do** give every new colour a night and a day value, and check both over a bright sky and a black sea.
- **Do** keep one filled action (`.go`) per panel and make the rest quiet.
- **Do** use `.glass` with `.lens` for panels shown during play, and `.glass` alone for sheets, toasts and start screens.
- **Do** keep touch targets at 40px or more, with a spoken name on every icon button.
- **Do** keep the 2px focus outline in ink, moved inside where a panel would clip it.
- **Do** use pictures taken in the product. Credit every source.
- **Do** write short, plain sentences, and say so when data is missing.

### Don't:
- **Don't** add a type size, a third weight or a second family.
- **Don't** put glass on glass. Use Field inside a panel.
- **Don't** add a theme switch. The sun decides.
- **Don't** use amber for buttons or decoration. It marks the route.
- **Don't** run `backdrop-filter` on panels that stay over a moving game scene.
- **Don't** let a hint, toast or prompt cover an open sheet.
- **Don't** show ratings, testimonials or numbers that were not measured.

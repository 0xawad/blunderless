# Blunderless design system: Knox

**Elo up. Ego down.** The app is a coach with a personality, so the coach is the brand. Knox is a cocky knight in sunglasses; the interface around him is quiet so he can be loud.

Source of truth: `src/styles/tokens.css` (tokens) and `src/styles/knox.css` (the Knox layer). Components: `src/components/Knox.tsx` (avatar and speech), `ThemeToggle.tsx`, `RoastPicker.tsx`, `InstallCard.tsx`, `ClimbMeter.tsx`, `confetti.ts`, plus the shared `ui.tsx` (PageHeader, Section, EmptyState, Callout, Segmented, Switch) and `Stage.tsx` (the board layout).

## Stylesheets

Loaded in this order by `src/main.tsx`; later sheets win at equal specificity:

1. `tokens.css`: colours, type, spacing, radii, motion, board colours.
2. `legacy.css`: structural styles from the first version (resets, forms, lists, move lists, setup screens).
3. `base.css`, `shell.css`, `components.css`: element defaults, the rail and phone bars, shared components.
4. `board.css`: the board stage used by every screen with a board.
5. `polish.css`, `system.css`: layout fixes for older markup, touch targets, contrast and transparency answers.
6. `knox.css`: the current look. New styles go here.
7. `pieces.css`: generated piece-set backgrounds.

Page sheets in `src/styles/pages/` load with their (often lazy) page, so they come after `knox.css`: keep them to layout, and leave the look to the design layer.

## Principles

1. **Ink, paper, one volt.** Near-black `#0b0b0c` and warm paper `#f4f3ee`, and a single electric lime, volt `#d4ff3a`, for the one thing to press, the active tab, and Knox. If two things on a screen are volt, one of them is wrong. Move quality keeps its own small palette, and the board keeps its colours.
2. **Flat.** Surfaces are solid with a 1px hairline. No glass, no gradients (the plan ring is the one exception), barely any shadow. Corners are generous: 16px controls and cards, 22-32px for big cards, pills for buttons.
3. **Big, confident type.** Geist at 700-750 with tight tracking (-0.045em) for titles; the Today greeting is hero-sized. Labels are Geist Mono, uppercase, letter-spaced: they read like the coach's clipboard.
4. **Knox talks, the UI doesn't.** Instructions, verdicts and jokes come from Knox in a speech bubble (`KnoxSays`). Buttons and headings stay plain and literal.
5. **Insight first, joke second.** Every Knox line carries a real fact from the player's numbers; the roast is the delivery. The roast level changes the delivery only.

## Tokens

| Token | Light | Dark | Use |
|---|---|---|---|
| `--bg` | `#f4f3ee` | `#0b0b0c` | Page |
| `--surface` / `-2` / `-3` | white / `#f1f0eb` / `#e6e5df` | `#151517` / `#1c1c1f` / `#27272b` | Cards, wells, tracks |
| `--text` | `#0e0e10` | `#f5f5f2` | Text; also the inverted "big bubble" and phone tab bar |
| `--volt` | `#d4ff3a` | same | Primary buttons, active nav, Knox |
| `--volt-ink` | `#0b0b0c` | same | Anything on volt |
| `--volt-fill` | `#b9ea12` | volt | Bars, rings, meters (volt deepened to read on paper) |
| `--volt-text` | `#4d6a00` | volt | Volt as text |

`--tint` and `--brand` alias volt, so older components follow. The page background hexes are repeated in `src/theme.ts`, `public/theme-init.js` and `index.html`; `src/theme.test.ts` keeps them in step. The web manifest uses the dark colour for the installed app's splash.

## Knox

- **Avatar** (`KnoxAvatar`): one knight-head path in a 64×64 box on a volt disc, with shades. Each mood has its own brow, eye, mouth and one extra, readable at 32px: `smug` (shades on, one brow up, smirk), `impressed` (shades pushed up onto his head, bright blinking eye, open grin, a sparkle), `disappointed` (shades down his nose, half-shut eye, sad brow, frown, a dripping sweat drop), `shocked` (shades knocked off, wide eye, brow shot up, mouth open, jolt marks). A mood change plays a short double-take.
- **Scrollbars**: thin, rounded and theme-coloured (`--scroll-thumb`), darker on hover; sideways rows (chips, segmented controls, the rail) scroll without a bar.
- **Speech** (`KnoxSays`): `sm` for drill feedback, `md` for page intros and recommendations, `lg` (inverted, hero type) for the daily headline. The bubble's top-left corner is tight, pointing at Knox.
- **Feedback lines** (`.feedback`, `.verdict`, `.rv-coach`) get Knox's face from CSS: three data-URI images in `knox.css`, picked by tone (good: impressed, bad: disappointed, otherwise smug). Data URIs cannot read CSS variables, so their colours are fixed.

## Voice

All copy is in `src/copy.ts`, built per roast level by `build(level)`. `r(gentle, cheeky, savage)` picks a line. `copy` is a live ES binding rebuilt when the level changes, and `App.tsx` re-renders the shell (without remounting it) so every screen reads the new voice. Modules that alias part of it at the top level use `live(() => copy.x)` so the alias follows too; the coach's memoised profile is reset on a level change.

- **Gentle:** encouraging, never sarcastic.
- **Cheeky (default):** smug and fond. Takes credit for your good moves.
- **Savage:** blunt about the moves, never the person; mild words at most.
- No exclamation marks or em dashes in plan text (a test checks); keep sentences short.

## The board

Flat, crisp and conventional on purpose (knox.css, "the board: flat, crisp, pro"). The board follows what every serious player already reads without thinking, the way the big sites draw it:

- Flat squares, no texture. Green (#ebecd0 and #739552) by default; Brown, Blue, Grey, Stone and Rosewood in Settings.
- The last move and a picked-up piece: the standard yellow tint, rgb(255 255 51 / 0.5), on both squares.
- Legal moves: small dark dots; captures: a ring around the target. A king in check: a red radial glow.
- Coordinates inside the corner squares (ranks top-left, files bottom-right) in the opposite square's colour.
- While dragging, the square under the piece gets a light inner frame.
- A 6px corner radius and a soft shadow; no effects on the board. The app's personality lives around it, never on it.

## Shell

- **Desktop:** a 248px rail (84px icon rail under 1180px): Knox, the wordmark and the motto; Today; Train (the group label links to the Train hub): Free Stuff, Puzzles, Openings, Endgames; Play and review: Play, Games; You: Climb, Report, Settings. Active item is a volt pill.
- **Phones (≤760px):** a translucent top bar with Knox and the sound and theme toggles, and a floating tab bar in inverted ink with five tabs: Today, Train, Play, Games, You. The active tab is volt. Training and review boards hide the tab bar (focus mode).
- Safe areas are respected for the installed app (`viewport-fit=cover`).

## Accessibility

44px touch targets on phones, visible focus rings in ink, `prefers-reduced-motion` stops Knox's bob and the entrance animations, `prefers-contrast: more` strengthens hairlines. Knox is decorative (`aria-hidden`); what he says is text, and live feedback uses `role="status"`. The Free Stuff board is a group of labelled buttons, with N as the keyboard shortcut for "nothing is free".

# Blunderless design system: Felt and red pen

**Elo up. Ego down.** Knox is a coach marking your game sheet. The pages are a scoresheet: ink on chalky paper by day, chalk on tournament felt at night, ruled rather than boxed. Knox writes in the margin in red pen. Brass is for what you earned. The board is the one loud thing.

Source of truth: `src/styles/tokens.css` (tokens) and `src/styles/knox.css` (the Felt layer, loaded last; it restyles the older structural sheets `legacy.css`, `base.css`, `shell.css`, `components.css`, `board.css`, `polish.css`, `system.css`). Components: `src/components/Knox.tsx`, `ThemeToggle.tsx`, `RoastPicker.tsx`, `InstallCard.tsx`, `ClimbMeter.tsx`, `confetti.ts`, `src/chess/fx.ts`.

## Why this, and not the first version

The first redesign (near-black with an acid-lime accent, uppercase mono eyebrows, a wall of rounded cards) was audited against the frontend-design skill and matched its list of generated-design defaults almost point for point. This version takes every choice from chess itself: baize tables, scoresheets, annotation marks, red and green arrows, brass trophies, the tournament clock.

## Palette

| Name | Hex | Role |
|---|---|---|
| Felt | `#142a20` | Dark ground; the board's tray; slabs that matter (Free Stuff, the Climb card) |
| Chalk | `#edf0e9` | Light ground: cool scoresheet paper, not warm cream |
| Ink | `#16201a` | Text and primary actions in light mode (felt, darkened) |
| Baize | `#5e7f55` / board tiles `#7e9a6f` | The board's dark tiles |
| Red pen | `#e5432f` | Knox only: his disc, his margin notes, `??`, due counts, focus rings |
| Brass | `#d2a33a` | Earned: streaks, bests, solid habits, `!`, the last move on the board |

Primary actions are ink (chalk at night), never the pen: red means Knox has something to say, not "press me".

## Type

One family, **Archivo** (variable, `wght` and `wdth`), with the width axis as the voice:

- Headlines and big numbers: `font-stretch: 64%`, weight 820-900, tight line height. A scoreboard, not a blog.
- Labels, buttons, small headings: `80%`, weight 600-750.
- Reading text: normal width, weight 400-560.
- Mono (Geist Mono) only for move notation, where columns must line up.

Scale (major third): 12 / 14 / 16 / 20 / 25 / 31 / 39 / 49 / 61 / 76. Labels are sentence case. No uppercase eyebrows, no letter-spaced mono labels, no "A · B · C" meta strings, no arrows appended to buttons.

## Structure

- **Rules over boxes.** Plans, lists, stats and links are ruled rows (a 3px ink rule opens a major section, 1px hairlines between rows). Cards are kept for things you pick (roast level, install) and slabs for the one thing per page that matters.
- **Annotation marks as labels** (`.glyph`): `!` solid (brass), `?!` getting there, `??` leaking (red pen), `…` unknown. The day's plan is numbered because it is a sequence; a done step becomes `!`.
- **Radius hierarchy**: 6 / 10 / 14 / 20 / 28px by size and importance, pills for buttons. Not one radius for everything.

## The board

Tiles in a felt tray (`knox.css`, "THE BOARD"):

- Every square is a rounded tile (an SVG mask over the checker), lit from above with a soft gradient; the tray colour shows in the seams and in a 5px frame around the board.
- Squares are shaped like their tiles, so highlights are too: the last move is a brass tile, a picked-up piece's square gets a chalk ring, legal moves are felt dots, a king in check gets a pulsing red-pen ring.
- Pieces sit on the tiles with a small shadow and lift when dragged.
- Effects (`src/chess/fx.ts`) only for a real move forward: red-pen shards on a capture, a ring on check, a shockwave and shake on mate, brass sparkles on promotion.
- Boards: Felt (default), Chalk, Walnut, Ocean, Rosewood, Club green. Each defines light tile, dark tile and tray (`--board-gap`). Free Stuff's tap board uses the same tiles.

## Knox

- Avatar: a red disc, an ink knight, chalk shades. Moods move the features (`smug`, `impressed`, `disappointed`, `shocked`), so mood changes animate.
- Speech: a margin note with a red-pen rule, not a chat bubble. `sm` for live feedback, `md` for page intros, `lg` for the daily headline.
- Feedback lines, live move grades and the review narration carry his face as generated data images (colours fixed; regenerate if the palette changes).

## Motion

One orchestrated entrance: Knox arriving on the welcome screen. Everything else answers the player: the theme reveal from the click, the sliding tab pill, board effects, Free Stuff's juice, confetti for a new best, a win or a finished plan. No entrance animations on page sections. Reduced motion turns all of it off.

## Voice

All copy in `src/copy.ts`, per roast level (`r(gentle, cheeky, savage)`); see the README.

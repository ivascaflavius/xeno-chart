# Xeno-Voyage — build spec for Claude Code

You are building **Xeno-Voyage**, a single-player, browser-based space exploration
game. It is a self-contained HTML5/CSS3/ES6+ web app — vanilla JS, no build step,
no backend, deployable as a static site (GitHub Pages). It must work correctly on
both desktop (mouse) and mobile (touch) from the first build.

Read this whole spec before writing code. Build in the phases given at the bottom —
do not jump ahead to Phase 2/3 mechanics before Phase 1 is solid and playable.

**Name.** The game was called Xeno-Chart until December 2026. Saves
from then are moved to the new storage keys the first time they are read
(`read()` in `js/save/saveManager.js`). Always go through its `read`, `write` and
`remove`, never `localStorage` directly.

**Wording.** The view of the galaxy is "the map" everywhere a player can read it
("Daily map", "Back to map"). "Chart" stays as a verb ("a survey charts the
stars") and in story text. Code and the rest of this spec still say chart.

## 00000. Fifth pass (December 2026) — read this first

Screens, speed and tuning. No rules or save changes: `SAVE_VERSION` stays 4.
`global` gains `graphics` and `installDismissed`. Where this disagrees with
anything below, this wins.

**Loading.** `index.html` holds a loading screen that needs no other file, and
preloads every script (`npm test` checks the list). Shaders are started together
and polled with `KHR_parallel_shader_compile` (`renderer.poll()`), never waited
for: on Windows each one is translated for Direct3D, which is slow. The screen
lifts on the first full frame. Offline storage starts a moment later.

**One WebGL context.** Thumbnails and portraits come from `renderer.shoot()`, which
draws off screen with the scene's own shaders. Do not create a second renderer.

**Quality.** `render/quality.js`. Auto starts high and drops a level when a
typical frame takes over 21.5 ms twice running. It remembers what worked for
that window size, and tries a step up after a week. Levels cap the WebGL
canvas by pixel count, not only by pixel ratio, so ultrawides are covered. Chart
text never goes below one pixel per CSS pixel. Low also drops dust and bloom.

**Resting.** `stage.cover(true)` when a page is up: moving things finish, one
frame is kept as a small soft picture (`#still`), and the loop stops. Do not use
`backdrop-filter` over the scene.

**Galaxy pictures** are painted about 3 ms per frame after launch
(`paintPictures`), not on the first zoom out.

**Tuning.** Always says warmer or colder: colour, a heat bar, a word, ticks that
speed up (vibration and sound), and the trend of the last movement. It never says
which direction. At a good match the pad closes in three times and a drag
moves the point a third as far. Bands have a little slack on the way down
(`systems/tuning.js`). **The panel must not change height while tuning**: the
pad would move under the finger and change the match.

**Dock.** `dock-top` (name), `dock-body` (scrolls), `dock-foot` (actions). A card is
a list of nodes: the first is the title, and a trailing `.actions` is the foot. On
phones it is a sheet with three heights (`peek`, `half`, `full`), pulled by the
grip. `.desk-only` hides on phones, and `short` labels take over there. Touch
screens have no + and − buttons.

**Icons.** A resource is always drawn with `badge()` (`ui/components/icons.js`): its
glyph in its own colour on a dark ringed disc, on gold buttons too. Glyphs fill
about 20 of their 24 units, centred, so they look the same size. Icons for
actions use `icon()` and take the colour of their label.

**Wide screens.** Pages marked `broad` spread out from 1200 px, and again from
2200 px. The codex shows entries in a side pane instead of a dialog.

**Still canvases** (charts, the route) redraw through `redrawOnResize()`, so
turning a phone never stretches them. `index.html` carries `darkreader-lock`:
the game is dark already, and that extension recolours it badly.

**Title screen.** Every entry has an icon. Installing is offered in the top right
corner until it is dismissed, and always in Settings. Both vanish once the game
is installed (`installWay()` in `pwa.js`). The manifest has no `id` on purpose:
it then defaults to `start_url`, where `"./"` would name the whole domain. If the
site moves, update `related_applications`.

## 0000. Fourth pass (December 2026)

Where this disagrees with anything below, this wins. `SAVE_VERSION` is 4. A run
carries `rules`: runs started before this pass keep `rules: 3` and finish under
the old rules (automatic Origin, old jump costs, no veins, clues are display
only). Everything marked (r4) applies to `rules >= 4`.

**The player finds the Origin (r4, Expedition).** Three bearings no longer
reveal it. `systems/origin.js` keeps `candidates()`: every star that fits all
the evidence. A star is ruled out by lying outside a wedge, by being further
than `ORIGIN_MAX_FROM_START_LY` (126) from the start, and, once surveyed, by a
dead star or a planet count other than three, and by having been scanned. These
facts are true of every chart and are tested. A carbon genome also has an age:
ancient (Origin within 45 ly) or young (further), which gives wedges a near or a
far edge. When one star is left, it is marked. A scan at any Origin always
counts as at least good. Relaxed mode still marks the Origin at three bearings,
and the three side Origins are marked at two in both modes.

**Survey clues.** `systems/clues.js`: oxygen (life, with misses and about 9%
false alarms), odd chemistry, radio, water, metals, hydrogen. Pure functions of
the seed. An open green ring marks a hint of life on the chart.

**Economy (r4).** Jumps cost 1 more oxygen per 7 ly and 1 more food per 12 ly,
and fuel per light-year doubles past `LONG_JUMP_LY` (14). Five hydrogen burns
into five fuel; four repairs a module. "Fill the hold" (`planFill`, `fillHold`)
works sites with passes at or under 8% risk, under the same rules as by hand,
going round until no site is worth 5 units or oxygen reaches 9. The plan runs the
modules as it goes, so the button shows what one tap really brings. 22% of sites hide a rich vein on pass 3-5: 2.2 times the
yield, 12 points more risk.

**Special stars (r4).** `data/starActions.js`, once per star. Jumps from a black
hole use half the fuel. Pulsars narrow every bearing by 30%, three times at most.

**Lone stars (r4).** A system with no planets needs no scan: `logLoneStar` records
it on arrival, free. A living one offers the long look once: 10 charge, and every
star within `LONG_LOOK_LY` (26) charted.

**After the Origin.** Finding the carbon Origin is the win. `stats.originJump`
fixes the speed bonus at that moment, and a run that later ends badly still ends
as a win (`endingOf`). What follows is optional and works in any order:

- *The question.* `data/question.js`: each Origin found adds a fragment to "Why
  did life begin four times?". The fourth shows the truth, with all four trees
  joined to the starting star, and a true ending (`gameOverReason: 'convergence'`).
  Nothing hints at this before the first find. It is worth `ALL_ORIGINS_SCORE` (400).
- *Gifts (r4).* `systems/perks.js`, one lasting perk per family for the run.
- *Bearings (r4).* An Origin found gives one bearing on each of the others, so
  two found mark the rest.
- *The old roads (r4).* `systems/roads.js`: from any Origin found, a crossing to
  a safe system 34 to 52 ly from each one still missing, for the price of a
  wormhole. They do not count as wormholes for records or commissions.

Simulated careful players who play on find all four about 85% of the time, in
about 25 jumps in all.

**Finished runs.** The Codex opens from the ending and from Saves, read-only.

**Encounters.** Most free gains now cost something. Eleven follow-ups
(`FOLLOW_UPS`) return at least three jumps after the choice that set their flag.
Three `APPROACH` scenes play in order within 45, 30 and 16 ly of the Origin.
Every encounter has a free way out. The sky turns green and the music gains a
motif within 35 ly (`nearness`).

**Commissions (r4).** Three on offer until the first jump, none required, worth
`COMMISSION_SCORE` (150).

**Temperature** now follows distance from the star (`setTemperatures`), so
planets always get colder outward. Lifetime temperature records set before this
pass may be out of reach.

**Look.** Coloured uncharted space, spiral arms glowing behind the chart, dust,
meteors, comets, an entrance for each special star, a probe that lands to take
samples, a camp at worked sites, and a finale that joins every sampled species
into one tree, which can be saved as a picture (`render/finaleArt.js`).

**Interface.** Scan from the chart. Previous and next on planets. Hold contents
under the tanks. Codex and Journal on the main screen on phones. Pinch zoom is
allowed on pages. "?" buttons open single help topics.

**Guided first flight.** `ui/tutorial.js`. Prompts are worked out from the save,
so steps can be done early or out of order. It starts on a first-ever run and
can be started again from How to play. This replaces §13's static-only help.

**Codex and Journal.** Entries open with a large portrait, real science, rarity
and a hint if missing (`data/lore.js`). A Statistics tab holds the charts, the
route map and past runs (`global.runs`, last 60). Journal stops are titled
chapters, encounters record their outcome, and the voyage can be replayed.

**App.** `manifest.webmanifest`, icons, and a network-first `sw.js`. Someone with
the game open for a while is offered an update when files on the server change.
This is still in line with §19: the only requests are for the game's own files.

**Tests.** `npm test` and `npm run balance`. Simulated Expedition players reach
the Origin in roughly 87 to 94% of runs, usually in 11 or 12 jumps.

## 000. Third pass (December 2026) — read with §00

Additions on top of the second pass. No save changes; `SAVE_VERSION` stays 3.

- **Collapse and haul animations.** `drillPass` on a collapse returns `lost`
  (`hopper × (1 − keep)`) next to `hauled`. `stage.collapse(lost, saved, done)`
  plays a screen shake, a coral flash, a sinkhole with glowing cracks clipped to
  the planet, thrown rock, crates flung up and swallowed, and a "−N ore" tag.
  `stage.haul(saved, done)` plays a tractor beam with sparks and crates rising
  into the ship, then a ring flash and a "+N" tag. Both scale with the planet's
  on-screen radius, skip under reduced motion, and count as `busy()`. The
  haul report lists lost amounts in coral.
- **Planet view:** moon orbits drawn as faint dashed ellipses (back half behind
  the planet, front half over it), fainter than system-view orbits.
- **System view:** the habitable zone is a shaded, labelled annulus with dashed
  edges, drawn only for stable stars with a zone.
- **Upgrade notice.** When offers are available the HUD shows a brass
  "N upgrades ready" pill that opens SHIP (on phones a compact icon-and-count
  chip beside the bearings bar). When a jump raises the count, a toast and a
  stinger play once (`gs.offersAnnounced`, reset per expedition).
- **Codex tabs are Catalogue / Lineage / Records.** Catalogue folds stars,
  planets and life into collapsible sections; life is one row per chemistry
  with its four stages. Lineage draws one tree per life family: root = that
  family's Origin (dashed "?" until found), clades grouped by genesis marker and
  ordered by distance to the Origin, sampled species as leaves, detected-but-
  unsampled life as dashed "?" leaves, and a ghost "Still to find" branch.
- **Journal** is grouped into stops (split at jump entries), newest first, each
  headed by its star with a one-line arrival note, a run summary sentence on top,
  filter chips (All, Discoveries, Travel, Mining and refits, Encounters) and
  colour-coded rows; collapses are flagged as danger; sample rows show the life
  thumbnail. The game-over screen uses the same journal.

## 00. Second pass (December 2026) — read this before §0

Where this disagrees with §0 or anything later, this wins.

**Four Origins, one per family of life.** Carbon life (DNA and RNA) shares
the main Origin; finding it wins the run and needs 3 bearings. Silicon,
mirror and polymer life each began elsewhere (`procgen/origins.js`): silicon
near the core, mirror one arm over, polymer at the rim. Each needs 2
bearings, scores `SIDE_ORIGIN_SCORE` and is optional. Life near a family's
Origin is likelier to belong to that family. Bearings and cones are coloured
by family (`LIFE_FAMILIES`). RNA life, and samples from a hand-tuned scan,
give narrower cones (`TUNED_SPREAD`).

**Spiral galaxy.** New charts (save `galaxyModel: 'spiral'`) place systems by
a seeded spiral density field (`procgen/shape.js`): dense core and arms,
sparse gaps, an empty rim. The core has more hazards. Runs start partway out
on an arm. Zooming all the way out shows the whole spiral. Saves made before
version 3 load as `'flat'` and keep their exact maps.

**Scale.** Star and planet sizes come from their real radii, softened
(`render/looks.js`): about radius^0.42 for stars and ^0.55 for planets.

**Scanning.** One drag on a 2D pad (pitch × phase) replaces the three
sliders. A clean lock by hand returns 4 charge and 3 hydrogen, and builds a
streak. Auto-tune costs `AUTO_TUNE_EXTRA_CHARGE` more and never sharpens bearings.

**Drilling UX.** Every deposit shows the room left in the hold. Planets with
nothing you can store are dimmed. After a haul the dock says what the
mineral becomes and offers the next planet with room. "Drill safe passes"
repeats passes while the next one's risk stays at or under 20%.

**Codex Records.** Superlatives from scanned systems (largest, most
Earth-like by Earth Similarity Index, hottest, …) and the run's feats
(longest jump, biggest haul, closest call). Each flies to its object. Best
values across runs live in the global save. There are three charts: size
against temperature, star types, and tanks over time.

**Interface.** Zoom buttons (in, out, back to ship, whole galaxy). Pages
keep their header fixed and scroll only the body. Each button colour has
its own hover. The title screen carries the subtitle "The search for the
first life".

**Look.** Stars bloom. Binary stars trade gas. Gas giants flash with storms
and Earth-like worlds show auroras. Drilling throws debris, and your last
jump leaves a trail. The ship has engine bells, panel lines and a cockpit,
is lit from the star, and shows scorch marks when a module is offline.

**Balance check.** Simulated sensible players reach the carbon Origin in
about 8-9 runs out of 10, in about 16 jumps.

## 0. The overhaul (December 2026)

This section describes the game as it stands. **Where it disagrees with
anything below, this section wins.** The rest is kept for the data model,
procedural generation and the reasoning behind older decisions.

**Goal.** Every species in a galaxy descends from one world, the Origin: one
system, 15-19 grid cells from the start (`getOriginSystemId`). Each sampled
species adds a bearing, a cone that always contains it. Advanced life gives a
narrower cone. Three bearings mark it on the chart. Sampling it wins; the
player can then end the run or keep exploring. Bearings are derived from
`lifeDiscoveries` alone (`systems/origin.js`).

**Close scan = tuning.** Three sliders match a wave to a signal
(`ui/tuner.js`). Rough shows planets and deposits, good adds life and
wormholes, clean adds 25% richer drilling and 4 charge back. Auto-tune always
lands good. This replaces the one-tap scan in §2.

**Harvest = drilling.** One session per planet, pass by pass. Later passes
yield more and risk a collapse that spills most of the hopper
(`systems/drill.js`). Each pass is one cycle and one oxygen, always shown
first. No action ever runs hidden cycles. The starting system's first three
passes are safe.

**Economy rules.** A module never runs when the tank it fills is full.
Hydroponics makes food and a little oxygen from water and consumes no oxygen.
The reactor leaves 10 fuel in the tank unless charge is nearly gone. Drifting
waits one cycle. Gas and ice giants yield hydrogen, which pays for upgrades.

**Upgrades.** Sixteen (`data/upgrades.js`), offered three at a time at the
system counts in `UPGRADE_MILESTONES`.

**Encounters.** Thirty (`data/events.js`), rolled at 42% on first arrival.
Costs are shown, and a choice that can go wrong says so.

**Rarity.** Wormholes about 1 system in 16, intelligent life about 1 in 27.
The first system always has a sample.

**Sharing.** `?seed=` opens a shared chart. The daily chart's seed is
`daily-YYYY-MM-DD`; the best score per day is kept in the global save.

**Seeded luck.** Collapses, encounters and offers all derive from the seed,
so reloading never rerolls them.

**Presentation.** One live stage (`render/stage.js`) sits behind everything:
a WebGL canvas for sky, stars and worlds, and a 2D canvas for chart lines.
Galaxy, system and planet are one continuous zoom. This replaces the SVG art
of §7 and §15a, the four stacked gameplay screens of §16d, the menu scene of
§15b and the separate map, system and scan screens in §4. Without WebGL, worlds
fall back to shaded discs and the game stays playable. Resolution drops by
itself when frames run long.

**Interface.** Four gauges, a quest strip and one dock holding the actions for
whatever the camera is on (`ui/screens/flight.js`). Mint means life, coral means
danger, brass means something you can do. Type is Forum and Albert Sans,
self-hosted in `assets/fonts`. `prefers-reduced-motion` is respected.

**Music.** A generative score (`audio/music.js`) follows the star you are at
and darkens when life support fails. It has its own switch.

**Structure.** `state/gameState.js` never touches the DOM. It performs actions,
returns plain results and calls listeners, so the rules run headless. `main.js`
connects it to the stage, screens and sound.

**Saves.** `SAVE_VERSION` is 2. Version 1 saves and exports are upgraded on load
(`normalizeSave`). Positions, stars and planets of existing seeds are unchanged;
wormholes, some life and hydrogen deposits are new.

**Balance check.** Simulated players who drill sensibly reach the Origin in
about 9 runs out of 10, usually in about 15 jumps. Careless ones make it in
fewer than half.

## 1. One-line pitch

A lone ship drifts through a procedurally generated galaxy, scanning stars and
planets for minerals and — rarely — life, while managing a fuel/power/life-support
economy that makes every jump a real decision.

## 2. Core loop

1. Player is at a system. **Long-range scan** (cheap) reveals rough info about
   nearby systems within sensor range.
2. Player opens **jump planning** for a candidate system: sees distance, estimated
   fuel/life-support cost, and whatever long-range info is known.
3. Player commits to a **jump** (instant resolution, no real-time wait — a short
   transition beat only, 1-3 seconds max).
4. On arrival, player can **close-range scan** the system (costs charge) to reveal
   full planet detail, minerals, and roll for biosignatures.
5. Player can **harvest** minerals if present. Automated ship modules convert raw
   inputs into fuel/power/food/oxygen over time (see §5).
6. Repeat. Manage the tension between pushing further out (more discovery, more
   risk) and staying near known refuel points.

**Nothing runs in real time or in the background.** The simulation only advances
on explicit player actions (jump, scan, harvest). If the player closes the tab,
nothing decays — resuming later is just rehydrating the exact saved state. Do not
implement wall-clock-based decay of any resource.

## 2a. Starting conditions

- **Starting position**: derive a starting system deterministically from the
  seed — not the literal geometric center of the galaxy (an arbitrary coordinate
  with no gameplay meaning), but placed with roughly comparable unexplored space
  in most directions, so the player has a genuine choice of where to head first.
- **Starting system is a guaranteed safe harbor**: generate it specially rather
  than through the normal random roll — a stable star, at least one
  mineral-bearing planet nearby, no hazard flags. This gives new players a
  forgiving first few actions to learn scanning/jumping before real risk enters,
  without needing a scripted tutorial level.
- **Starting resources — partial, not full**: enough fuel for roughly 3-5 modest
  jumps and enough charge for a similar handful of scans, but not indefinite
  runway. Oxygen and food reserves start comfortably full — these are the
  failure-condition resources (§5), so there's no reason for the opening minutes
  to be tense on life support specifically.
- **Module buffers start empty.** Minerals haven't been harvested yet, so the
  player learns within the first couple of jumps that fuel/charge need to be
  replenished through the module economy, not just carried as a big starting
  tank.
- Apply the same starting conditions regardless of difficulty mode (§9) — the
  Relaxed/Expedition distinction is about failure consequences, not about
  making the opening easier or harder.

## 3. Explicit simplifications (read this before designing systems)

We discussed a lot of rich mechanics. For buildability and clarity, this spec
deliberately trims scope. Follow these simplifications unless told otherwise:

- **Biochemistry axis**: shipped with 3 types for v1 — `carbon-dna` (common),
  `carbon-rna` (rare), `silicon` (very rare) — with `mirror-chirality` and
  `invented-polymer` added later as planned, once Phase 3 landed. All five are
  now implemented (`data/constants.js` `BIOCHEMISTRY_TYPES`). Carbon-DNA and
  carbon-RNA use distinct short captions (`Carbon-DNA` / `Carbon-RNA`) in the
  codex grid and tooltips — they used to share the single word `Carbon`,
  making the two indistinguishable at a glance.
- **Genesis lineage web** (the panspermia mystery): this is a **Phase 3** feature.
  Build the underlying data (each life discovery gets a hidden `genesisMarkerId`)
  in Phase 1 so it's cheap to visualize later, but do not build the lineage-web
  codex view or naming UI until Phase 3. *(Implemented — see §11.)*
- **Wormholes**: v1 wormholes are simple — fixed low cost, always two-way, always
  fully revealed once close-scanned. Skip "unstable/one-way/uncertain-exit"
  variants until Phase 3.
- **Intelligent life / malevolent encounters**: v1 supports discovering
  intelligent life as a codex/achievement moment with a simple tech-tier field
  (`pre-industrial | industrial | post-industrial | silent`) and, optionally, one
  of two outcomes on discovery: a flavor-only "peaceful" result, or a "hostile"
  result that disables one random module for a set number of cycles (reusing the
  existing module-failure system — no new combat mechanics). Nothing more
  elaborate than that in v1.
- **Species naming**: auto-generate a Latin-sounding binomial for every discovery
  (cheap, procedural, no player input required for v1). Player-naming of species
  or lineages is a Phase 3 nice-to-have, not required for launch.
- **No multiplayer, no combat, no real-time simulation.** These are explicit
  non-goals — do not add netcode, WebRTC, or a tick-based background simulation.

## 3a. Project structure & architecture

No bundler, no build step. Use native ES modules loaded directly by the browser
(`<script type="module" src="js/main.js">` in `index.html`) — this works fine on
GitHub Pages and keeps the project debuggable without build tooling. Do not
introduce webpack/vite/rollup/etc.

**Local development**: `<script type="module">` is blocked by CORS when opened
via `file://`, so index.html cannot just be double-clicked. Run a trivial local
static server during development instead, e.g. `python -m http.server` or
`npx serve`, and open the localhost URL it prints.

**GitHub Pages deployment**: the site will be served from
`https://<user>.github.io/<repo-name>/`, not the domain root. Use relative paths
for every asset and internal reference (`./js/main.js`, `css/styles.css`) —
never root-absolute paths (`/js/main.js`) — or asset loading will break once
deployed even though it works fine locally.

Suggested folder layout:

```
repo-root/
├── index.html
├── CLAUDE.md
├── specs/
│   └── specs.md
├── css/
│   └── styles.css
├── assets/
│   └── fonts/            (only if a self-hosted font is used — no external CDN)
└── js/
    ├── main.js            entry point: boots the app, owns the FSM
    ├── state/
    │   └── gameState.js   the state machine (§8) + current expedition state
    ├── data/
    │   ├── constants.js   tuning values (costPerLy, base costs, sensor range…)
    │   ├── wordBanks.js   name-generation root/prefix/suffix lists (§7, §11)
    │   └── schema.js      shape of the save object (§14) — single source of truth
    ├── procgen/
    │   ├── prng.js        mulberry32/sfc32 seeded RNG
    │   ├── galaxy.js       lazy per-system generation from the seed
    │   ├── stars.js        star class + stats generation
    │   ├── planets.js      planet class + minerals + hazard-flag generation
    │   ├── life.js         biosignature roll, stage, biochemistry, genesisMarkerId
    │   └── names.js        galaxy name + species binomial generation
    ├── systems/
    │   ├── resources.js    fuel/charge/oxygen/food state + module buffers
    │   ├── modules.js      refinery/electrolysis/hydroponics/reactor logic (§5)
    │   ├── travel.js       distance/cost calc, wormhole routing (§2, §5)
    │   └── hazards.js      hazard flags and their effects (§10)
    ├── render/
    │   ├── portraits.js    SVG generator functions for stars/planets/life (§7),
    │   │                   with an in-memory cache keyed by object id
    │   ├── starmap.js      pan/zoom starmap rendering + fog-of-war tiers (§6)
    │   └── nebula.js       Phase 3 — cached decorative nebula backgrounds (§15a)
    ├── ui/
    │   ├── screens/        one file per screen in §4 (mainMenu.js, starmap.js,
    │   │                   shipSystems.js, codex.js, jumpPlanning.js, credits.js…)
    │   └── components/     small reusable pieces (progressBar.js, modal.js,
    │                       celebration.js — see §11a)
    ├── save/
    │   └── saveManager.js  slot read/write, export/import (§14), uses schema.js
    └── audio/
        ├── audioManager.js   ambient loop + stingers (§15), Phase 2+
        └── hapticsManager.js mobile vibration wrapper (§15c), Phase 2+
```

Guiding rules for how these pieces talk to each other:

- **`state/gameState.js` is the only place screens get shown/hidden from.**
  Screens don't reach into each other directly; they read from and dispatch
  actions through game state.
- **`data/schema.js` defines the save shape once.** Every module that reads or
  writes persisted data (ship resources, discovered systems, codex, achievements)
  should conform to it — don't let individual screens invent their own local
  copies of state shape.
- **`procgen/` modules are pure functions of `(seed, id)`.** Given the same
  inputs they must always produce the same output — no hidden mutable state, no
  `Math.random()` anywhere in this folder. This is what makes seeds reproducible
  and saves lightweight (you store the seed + discovery flags, not the generated
  content itself).
- **`render/portraits.js` caches generated SVG strings by object id** the first
  time they're rendered, so re-opening a detail panel doesn't regenerate the art.
- **One file per screen** under `ui/screens/` — keeps each screen small enough
  for Claude Code to work on independently without large merge conflicts across
  phases.
- Keep `js/main.js` thin: it wires the modules together and starts the FSM, it
  should not contain gameplay logic itself.

## 4. Screens

Build these as distinct states in one finite-state-machine (see the
responsive-webapp conventions in §8). Use real `<button>` elements throughout.

1. **Main menu** — New expedition / Continue / Saved Slots / How to fly /
   Settings. Continue always resumes the most-recently-played slot directly
   (no picker); Saved Slots opens the full slot picker (§14a) for choosing a
   different one.
2. **New expedition setup** — choose difficulty (Relaxed / Expedition), optionally
   enter a seed code, optionally pick a save slot
3. **Starmap** (primary hub) — pan/zoom view, fog-of-war tiers (§6), fuel-range
   ring, tap a system to open its detail/jump-planning panel
4. **Jump planning panel** — distance, route (direct or via known wormhole), cost
   preview, known prospects, commit button
5. **System view** — planets in the current system, tap to close-scan
6. **Scan/detail panel** — object portrait (locked silhouette or full art per §7),
   type info, minerals, biosignature result if any
7. **Ship systems dashboard** — module status rows with progress bars (§5),
   life-support warning banner when critical
8. **Codex** — tabs for stellar / planetary / biological, grid of discovered +
   locked (silhouette) entries, achievements list. Scoped to an active expedition:
   reachable from the starmap's action row (§6, in-run only), not from the main
   menu — the codex is about the galaxy you're currently charting, so it shouldn't
   be browsable before you've started (or outside of) a run. Progress itself is
   still stored globally (§11), not per-slot, so it persists across expeditions.
9. **How to fly** — static help/reference screen (see §9), reachable from main
   menu and in-run pause menu
10. **Settings** — commander name (§12a), audio on/off, audio volume, haptics
    toggle on mobile (§15c). Reduced motion and colorblind-safe palette are
    deferred — not required for v1/v2, see §15c note.
11. **Credits** — see §9a
12. **Pause menu** — Resume / How to fly / Settings / Main menu
13. **Expedition summary / game over** — shown on life-support failure or on
    being irrecoverably stranded (§5, §16b). A short title + one-line subtitle
    up top (always a summary of, never identical to, the longer Details
    explanation below), then three tabs: **Details** (a full retrospective
    paragraph naming the specific resource/route that ran out, plus run stats:
    galaxy, seed, systems visited, life found, distance traveled, cycles
    survived), **Journal** (this run's event log, reusing the Journal screen's
    entry rendering), and **Codex** (discovered/total counts per track +
    achievements, with a button through to the full Codex). Bottom row: Start
    New Expedition / Copy Seed / Main Menu.
14. **Journal** — a reverse-chronological log of this expedition's notable
    events (scans, jumps, harvests, biosignature discoveries), each entry
    icon-tagged and cycle-stamped; filter tabs for All/Scans/Jumps/Harvests/
    Biosignatures. Reachable from the Galactic View header and reused (in a
    trimmed form) as a tab on the Game Over screen. Per-save, not global.

### 9a. Credits screen content

Static screen, reachable from the main menu. Keep it short and plain — a couple
of sentences plus a link, not a scrolling wall of text:

- A short line noting that Xeno-Voyage is an original concept, designed and
  refined through, and built with the assistance of, Claude Code (Anthropic).
- A link to the author's GitHub profile: `https://github.com/ivascaflavius`
  (open in a new tab; use a real `<a href>` per the linking conventions in the
  design system, not a JS-only click handler).
- Optionally, a line noting the game is open source / a personal project, if
  that ends up being true once the repo is public.

## 5. Ship systems & resource economy

Four resources: **fuel**, **charge** (instrument power), **oxygen**, **food**.
Oxygen and food are **reserve buffers** (see life-support failure below); fuel and
charge are simple depleting/refillable stocks.

Automated modules, each with an input buffer, a per-action processing amount, and
an output buffer. No manual crafting UI — modules just run whenever their input
is available and report status:

| Module | Input | Output | Status colors |
|---|---|---|---|
| Refinery | ore | fuel | green (has input) / amber (low) / red (empty) |
| Electrolysis unit | ice | oxygen + hydrogen | same |
| Hydroponics bay | water + oxygen | food | same |
| Reactor | fuel (trickle) | charge | same |

Ship systems dashboard shows each module as: icon, label, a progress bar for its
input buffer level, and a status dot. When a buffer hits empty, downstream modules
that depend on its output also go amber/red — implement this as a simple
dependency chain, not a full simulation.

**Shared ship/cargo bar**: a single `cargoBar()` component (`ui/components/
cargoBar.js`) renders the four resources and the four mineral buffers as one
compact icon-row block — one line per resource (icon, current amount, and a
thin fullness bar all on that one line, colored green/amber/red per
`statusFor()`) — and is reused, identically, across every gameplay screen:
Galactic View, System View, Planetary View (Scan Detail), and Ship Systems.
Seeing the exact same panel everywhere means a resource sliding toward empty
is recognizable no matter which screen the player happens to be on, and
mining a planet's minerals is visibly "feeding" the same buffers shown
everywhere else.

**Early warnings**: the same amber threshold that colors an HUD icon also
fires a low-urgency banner (`ui/components/statusBanners.js`) naming the
specific resource, its current level, and which mineral/module would refill
it (e.g. "Oxygen running low — mine ice to keep the Electrolysis Unit topped
up"), well before that resource actually hits zero and the life-support-
critical/stranded banners take over. These banners — plus the life-support
countdown and stranded/distress-beacon banners — are shared across Galactic
View, System View, and Planetary View for the same reason as the cargo bar
above: a problem that starts while mining a planet shouldn't only become
visible once the player happens to navigate back to the Galactic View.

**Jump cost** = base cost scaled by distance (light-years). Implement as a simple
linear-with-minimum formula, e.g. `cost = baseCost + distance * costPerLy`, applied
separately to fuel and to a small oxygen/food draw. Wormhole jumps use a flat low
cost regardless of the real-space distance they span.

**Life-support failure**: when the oxygen or food reserve buffer hits zero, start
a visible countdown (a fixed number of cycles, escalating warning banners). If it
reaches zero before the reserve is replenished, trigger the expedition summary /
game-over screen (reason: `life-support`).

**Stranding & the distress beacon**: running out of fuel is first a **setback**,
not an immediate failure — the ship is "stranded" (can still scan/harvest, just
can't jump) until refueled. A distress beacon grants emergency fuel and can be
used up to `DISTRESS_BEACON_MAX_USES` (3) times per expedition, tracked as
`save.distressBeaconsUsed` (a counter, not a one-time flag).

**Deadlock ending** (§16b): being stranded with beacons exhausted
used to be a silent, permanent freeze if every other action also happened to be
unavailable at once (nothing new in scan range or no charge to scan with, no
harvestable minerals left in the current system) — cycles, and with them life
support, only ever advance as a side effect of an action, so with zero actions
possible the run never actually resolved. `gameState.js`'s `isDeadlocked()` /
`maybeEndInDeadlock()` detect exactly that combination and trigger the
game-over screen instead (reason: `deadlock`), checked after every action that
could produce it (scan, harvest, jump, distress beacon) and once on loading an
already-stuck save. The check deliberately treats `fuel > 0` as "a jump might
still be reachable" without pricing every known system, to avoid a false
positive ending a run that wasn't really stuck.

## 6. Scanning & fog of war

Sensor range is a ship stat (upgradeable). Around the player's current position,
render four visibility tiers on the starmap:

1. **Unexplored** — nothing rendered
2. **Detected only** — within passive sensor range; render a dim point, no info
3. **Long-range scanned** — star type, rough planet count, anomaly flag if any;
   stays revealed permanently once scanned
4. **Close-range scanned** — full detail, portrait art unlocked, permanent

Detected-only status is recalculated from current ship position every time the
player moves; long-range and close-range status, once achieved for a system, is
permanent and stored in the save.

## 7. Procedural generation

Use a seeded PRNG (mulberry32 or sfc32) seeded from the expedition seed, so the
whole galaxy — and every object in it — is fully deterministic and reproducible
from the seed alone. Use it consistently: `hash(seed, systemId)` style derivation
so individual systems can be generated lazily on first visit rather than the whole
galaxy upfront.

**Galaxy name**: derive a Greek/Latin-sounding name from the seed the same way
species binomials are generated (§11) — a small root/prefix/suffix word bank plus
a catalog-style number or Roman numeral, e.g. `Xandros-7`, `Velorum IX`,
`Cassidon-3`. Show this as the primary display title on New Expedition, the save
slot picker (§14a), and the expedition summary screen — always alongside the raw
seed code, never replacing it, since the seed is what's actually needed to
reproduce the galaxy (e.g. for sharing).

**Star/planet/life "portraits"**: build small parameterized SVG-generating
functions, one per category (star classes, planet classes, life stage tiers).
Each function takes seed-derived parameters (hue, band/cloud/ring count, texture)
and produces a unique-looking but cheap SVG. Biochemistry type controls
color/texture layered on top of the life-stage shape template — do not build a
separate art asset per stage-per-biochemistry combination; compose the two.

Locked/undiscovered objects render as a generic gray dashed-circle silhouette with
a `?` — never the real portrait — until the appropriate scan tier is reached.

**Mobile performance**: cache generated SVG strings per object after first render
(don't regenerate on every re-render). On the starmap, only render full detail for
systems within/near the viewport; render distant systems as plain dots. Keep the
total number of simultaneously-rendered detailed SVG portraits low (cap it, e.g.
via viewport culling) — this is a real risk area, test on a real mobile device
early rather than late.

### 7a. Orbital zones, habitable-zone bias, and physical stats (implemented post-Phase-3)

The data model has no literal orbital-distance value — a planet's generation
`index` within its system (0 = innermost) stands in for it. From that:

- **Habitable zone**: `procgen/habitability.js` derives a target index band
  per system from the star's class (hot O/B stars push the zone outward and
  widen it slightly; cool M dwarfs pull it in tight, matching real habitable-
  zone behavior), typically covering exactly one planet slot. Life is far more
  likely to roll on a planet inside that band than outside it.
- **Zone-restricted planet classes**: each `PLANET_CLASSES` entry declares
  which zone(s) it can generate in — molten/rocky/gas-giant (as a "hot
  Jupiter") close in; rocky/earth-like/ocean/gas-giant in the habitable band;
  gas-giant/ice-giant/ice/barren further out. A planet is only ever rolled
  from the classes eligible for the zone it actually landed in, so (for
  example) an ice world can no longer generate inside the habitable zone.
- **`earth-like`** is an additional terrestrial class alongside `ocean` —
  the visibly "habitable-looking" world (blue base, green/brown continents).
  Only classes with surface water (`ocean`, `earth-like`, `ice`) can host
  complex/intelligent life; a planet without it clamps down to simple/microbial.
- **`ice-giant`** is a Neptune/Uranus-style outer-zone class distinct from
  `gas-giant` (fewer, fainter bands); a gas giant that lands in the inner
  zone is flagged as a "hot Jupiter" — rendered as a gas giant with the same
  banded texture but a reddish palette (`HOT_JUPITER_COLOR`), always closer to
  the star than the habitable zone, and never a ring (rings read as a cooler/
  further-out feature, which a scorched inner-zone giant shouldn't have).
- **`super-earth`**, **`iron`**, and **`dwarf`** round out the terrestrial
  variety: super-earth is a larger rocky/water-bearing world that can still
  sit in the habitable band; iron is a dense, ringless inner-zone world with
  no surface water; dwarf is a small, resource-sparse outer-zone body. All
  three follow the same `zones`/`hasSurfaceWater`/`minerals` contract as the
  original classes — no special-casing needed elsewhere.
- **Binary planets**: with a small chance (`BINARY_PLANET_CHANCE`) any
  eligible planet generates a companion body that mutually orbits it around a
  shared barycenter, mirroring binary star mechanics (§7b) at planet scale —
  both bodies visibly orbit a point between them in the orbit diagram rather
  than one orbiting the other.
- Hot Jupiter and binary planet are **modifiers layered on an existing
  class**, not classes of their own (a gas giant that migrated in close; any
  planet with a second body sharing its orbit) — but both get their own
  synthetic Codex entries (built in `codex.js`'s `buildItems()`) since they're
  meant to be separately discoverable, unlike the "young star" modifier below.
- **Moons**: each planet rolls a class-appropriate moon count (cosmetic only),
  shown as an animated orbit diagram in Scan Detail; System View shows a
  matching animated orbit diagram of the system's planets around its star,
  with the habitable-zone band shaded in.
- **Physical stats**: System View shows the star's temperature (K), radius
  (solar radii), and mass (solar masses); Scan Detail shows the planet's
  surface temperature (K), radius (Earth radii), and mass (Earth masses).
  All four are derived from the existing `massRoll`/`sizeRoll` fields via
  per-class realistic-ish ranges — no new RNG draws.
- **Naming**: every system gets a catalog-style name (e.g. `Kepler-437`),
  with planets designated off it (`Kepler-437 B`); ships default to a
  generated name (e.g. "Iron Pilgrim") when the player leaves the field blank
  at New Expedition. All deterministic from the seed.

### 7b. Stellar variety (implemented post-Phase-3)

`STAR_CLASSES` (`data/constants.js`) covers the ordinary main-sequence run
(O/B/A/F/G/K/M) plus white dwarfs, neutron stars, black holes, and magnetars
from earlier phases, extended with five more distinct, separately-discoverable
Codex entries:

- **Red giant (`RG`) / blue giant (`BG`)**: an aged, swollen star — rendered
  as a much larger portrait than a main-sequence star of the same color, using
  the existing size-scaling knobs rather than new art.
- **Binary system (`BIN`)**: two stars, varying but not identically sized,
  mutually orbiting a shared barycenter between them — visualized in the
  orbit diagram as two nested `.orbit-spin` groups with different
  `transform-origin` points riding the same rotation, so both bodies actually
  swing around the shared center instead of one looking like it orbits the
  other. Planets in a binary system orbit the pair as a whole, not either star
  individually. Codex icon shows two stars, not one.
- **Supernova remnant (`SNR`)**: a "young planetary nebula" left behind by a
  star that has already gone — planets can still be found orbiting it.
  Rendered as a diffuse glowing shell rather than a point source.
- **Rogue planet (`ROGUE`)**: technically listed among star classes because,
  like every other system, it orbits the galactic center directly rather than
  any parent star — appears dark/cold in the starmap and portraits (no
  star-glow halo), distinct from every other entry which reads as a light
  source.
- `youngEligible` (a boolean per class) gates which classes can additionally
  roll the pre-existing "young star" flag (§15a) — giants, remnants, and
  rogue planets are never "young," since that flag specifically means
  "still in its star-forming cloud," which doesn't apply to an aged, dead, or
  star-less object.

## 8. Technical conventions (follow the responsive-webapp skill)

- `100dvh`, not `100vh`, for full-height layout; lock scroll/bounce at the root
- One explicit state machine driving all screens (`MAIN_MENU`, `PLAYING`,
  `PAUSED`, `GAME_OVER`, etc.) — no scattered boolean flags
- Auto-pause on `visibilitychange`/`blur` — but since simulation is action-based
  anyway, this mainly matters for pausing any ambient audio/animation loops, not
  for resource decay (there is none)
- Real `<button>` elements, 44×44px minimum touch targets, `touch-action: none`
  on gesture surfaces (starmap pan/zoom), Pointer Events API for unified
  mouse/touch input
- No keyboard dependency anywhere

## 9. Difficulty modes

- **Relaxed**: life-support failure never ends the game — instead, systems
  degrade (scan range reduced, jump cost increased) as a soft penalty. Good
  default for players who want pure exploration.
- **Expedition**: full stakes as described in §5 — life-support failure ends the
  run.

Store the chosen mode in the save; it can be shown but not changed mid-run.

## 10. Hazards (in addition to life/minerals/wormholes)

Implement 2-3 for v1, expandable later:
- **Solar flare**: temporarily reduces scan range in the affected system
- **Radiation zone**: increases charge drain for close-scans in that system
- **Asteroid field**: increases fuel cost to transit, or small hull-integrity
  cost if you implement hull as a stat

Surface these as a flag on the system, discoverable via long-range scan (so
players can factor them into jump planning), not as surprise ambushes.

## 11. Achievements & codex

- Three codex tracks: stellar, planetary, biological — each a grid of
  discovered (full art) vs. locked (silhouette) entries
- Achievements list is a simple flat list with unlocked/locked state, no tiers
  needed for v1 — e.g. "first pulsar," "first intelligent life," "10 systems
  mapped," "survive a stranding," "discover a wormhole". Each entry
  (`data/constants.js` `ACHIEVEMENTS`) also carries an `iconName` — a themed
  icon shown in green once unlocked, or a plain "?" glyph (same "don't spoil
  the locked entry" convention as the codex grid's silhouette) while locked.
- Store achievement + codex progress **globally** (across all saves/expeditions),
  separate from per-expedition save state, so completionist progress persists
  even if a run ends
- **Lineage tab** (Phase 3, implemented): a fourth codex track grouping this
  expedition's life discoveries by their hidden `genesisMarkerId` into named
  clades (e.g. "Clade Hydroix VIII"), tracked per-save in `lifeDiscoveries`
  since a genesis marker is only meaningful within one seed's galaxy
- **Take a Sample** (implemented, refines §3's "no player input required for
  v1" note): a close-range scan reveals that a biosignature is present, but
  identifying it — and crediting the codex/achievements/lineage tab, and (for
  intelligent life) triggering the first-contact encounter — waits for a
  separate, deliberate "Take Sample" action in Scan Detail

## 11a. Discovery & achievement feedback (toasts, confetti)

Every new discovery deserves *some* acknowledgment, but the intensity should
scale with rarity — a common mineral shouldn't get the same treatment as first
contact. Use a single reusable "celebration" component (`ui/components/
celebration.js`) driven by a rarity tier, not one-off effects hand-built per
event:

| Tier | Example trigger | Visual | Audio |
|---|---|---|---|
| `minor` | new mineral type, routine scan | Small toast, slides in at the top-right corner, auto-dismisses in ~2s, no motion beyond the slide | Soft, short blip (§15) |
| `notable` | first of a common star/planet class, small achievement | Same top-right toast + a brief icon flourish (e.g. the codex-entry icon scales up and settles), stays ~3-4s | Distinct short chime |
| `rare` | first life discovery, wormhole found, larger achievement | Same top-right slot, a bigger card, light confetti burst (a couple dozen particles, short-lived) bursting from that corner, stays until dismissed or ~5s | Rare-discovery stinger (§15) |
| `landmark` | intelligent life, a Phase 3 lineage-cluster resolution, "point of origin" | Same top-right slot again, biggest card with the specimen/system portrait, a longer confetti burst from that corner | Landmark stinger, longer/more distinct |

*(Revised from the original design.)* `rare`/`landmark` originally popped up
as a centered, full-width banner with a dimmed background — in practice this
read as a jarring modal interruption rather than a bigger notification, and
its confetti burst (centered on the whole screen) didn't read as connected to
the toast. All four tiers now land in the exact same top-right corner as
`minor`/`notable`, just with a progressively bigger card and a bigger/longer
confetti burst anchored to that same corner — a "bigger notification," not a
different kind of UI, and no interruption to input at any tier.

Implementation notes:

- **Confetti**: implement as a lightweight, self-contained particle burst (plain
  divs or a small canvas overlay animated with CSS/JS) — do not pull in an
  external confetti library, keep it dependency-free and small.
- Reduced-motion handling for this is deferred (§15c) — not required for
  v1/v2. If added later, it should skip confetti/icon-scale animation while
  still showing the toast/banner and text, never hiding the achievement itself.
- **Never block input.** Celebrations are overlays that auto-dismiss or can be
  tapped away; they must not pause the game or require acknowledgment to
  continue playing (the one exception is fine to keep brief for `landmark` tier,
  but even then keep it skippable).
- **Queue, don't stack.** If multiple discoveries happen in quick succession
  (e.g. a close-scan reveals a mineral *and* a biosignature at once), queue
  celebrations one after another rather than overlapping them.
- Tie the rarity tier directly to the same data already driving the codex/
  achievement system — don't maintain a second parallel list of "what's exciting."

## 12. Ship identity & customization

- Player names their ship at expedition start (text input, no validation needed
  beyond length limit); leaving it blank generates a name (e.g. "Iron Pilgrim")
  deterministically from the seed rather than falling back to a placeholder
- A small set of cosmetic hull-color/pattern options, unlocked via achievements,
  purely visual, no mechanical effect
- Ship "classes" selectable at New Expedition (implemented, Phase 3): Standard
  (no bonus/penalty), Scanner-Focused (+25% sensor range), and Fuel-Efficient
  (-20% jump fuel cost) — a mechanical multiplier pair only, no new subsystems

### 12a. Commander name

Separate from the ship name above — this identifies the *player*, not the
expedition. A "commander name" text field in Settings, optional, free text,
defaulting to something generic (e.g. "Commander") if left blank. Store it
**globally** (alongside achievement/codex progress, §11), not per save slot,
since it belongs to the person playing, not any one run.

Show it as a small, quiet greeting line on the main menu (e.g. "Welcome back,
[name]") rather than a prominent title — keep the main menu's uncluttered tone.
Optionally also surface it on the expedition summary/game-over screen and the
credits screen, since both are already personal, reflective moments. Purely
cosmetic — no gameplay effect.

## 13. Tutorial / help

Build this as a **static reference screen**, not a scripted interactive
tutorial: a "How to fly" screen reachable from the main menu and in-run pause
menu, with short sections (controls, resource icons explained, how scanning
works, how jumping works). This is much cheaper to build and maintain than a
guided walkthrough and fits a game this systems-driven.

## 14. Saves

- **Multiple save slots** (e.g. 3), each an independent expedition
- **Export/import**: a button to download the current save as a JSON file, and
  an import button to load one back in — this is the safety net against
  localStorage getting cleared, and should be treated as required, not optional
- **Import validation**: an imported file may be corrupted, hand-edited, or from
  an incompatible schema version. `data/schema.js` must include an explicit
  `version` number in the save shape from the very first implementation — even
  before there's more than one version in existence — so import validation has
  something concrete to check against rather than retrofitting it later.
  Validate against the schema before accepting an import; on failure show a
  clear "couldn't read that save file" message and leave existing slots
  untouched — never let a bad import crash the app or silently overwrite a slot
  with partial data
- **Reset/clear data**: each slot's Delete action (§14a) should fully clear that
  slot's stored data, and Settings should offer a separate "reset all data"
  option (with a confirmation step) that clears every slot plus global
  achievement/codex progress — players should never need dev tools to start over
- Global achievement/codex progress (§11) is stored separately from per-slot
  expedition state

### 14a. Resume flow

Originally "Continue expedition" on the main menu always opened a **save slot
picker**, even with only one slot in use. Once multiple slots were in regular
use this became one extra tap for the common case of just picking up where
you left off, so the main menu now offers two distinct entry points instead:

- **Continue** — resumes the most-recently-played slot directly (by
  last-played timestamp), no picker shown, exactly like there was only ever
  one slot. Disabled if no slot has any save data.
- **Saved Slots** — opens the full slot picker (renamed from "Continue
  Expedition") for choosing a specific slot, e.g. to resume an older
  expedition instead of the latest one, or to Export/Delete a slot.

Each slot in the picker shows:

- The galaxy name (§7) and difficulty mode
- A brief snapshot: current ship name, systems visited, cycle count, last-played
  timestamp
- Buttons: Resume / Export / Delete

Selecting Resume (from either entry point) loads that slot's exact saved state
and drops the player straight into the Galactic View — no re-simulation, no
catch-up logic, since nothing decays while the game is closed (§2). An empty
slot shows a "start new expedition into this slot" prompt instead of a
snapshot.

## 15. Audio

- A low ambient soundscape loop (simple, can be a short generated/looped tone —
  do not attempt to source external audio files)
- Distinct short "stinger" cues for: standard discovery, rare discovery (life,
  wormhole, intelligent life), and warning states (life-support critical)
- Settings provides both an **audio on/off toggle** (instant mute, independent
  of volume) and a **volume slider** — the toggle is for a quick one-tap mute,
  the slider is for tuning level while audio is on. Persist both globally.
- Pause all audio on `visibilitychange` regardless of the on/off setting, so
  nothing keeps playing from a backgrounded tab.

## 15a. Visual polish (nebula backgrounds, special-object rendering)

Dark theme only (see §17a). Once the flat/functional version of the starmap and
system views is working, layer in:

- **Nebula backgrounds**: 2-3 overlapping soft-edged color blobs per galactic
  region, seeded and tinted per region (gives regions a distinct visual mood and
  doubles as a wayfinding cue). Generate once per region and cache as a static
  background layer — do not recompute per frame. Keep opacity low enough that it
  never competes with foreground readability (fog-of-war dots, HUD text, portrait
  art). The real build can use CSS radial-gradient/blur for this (unlike the flat
  shapes used in early design mockups).
- **Black holes**: dark core + banded accretion-disk ellipse (a few concentric
  rings from dim/wide to bright/thin reads convincingly even without true
  gradients), optionally a subtle lensing effect on nearby background dots.
- **Pulsars**: bright core + two opposing beam cones, slow pulse/rotate animation.
- **Magnetars**: bright core + curved field-line arcs instead of straight beams.
- **Young/star-forming systems**: soft surrounding cloud motif, visually
  distinguishing likely mineral-rich systems from old quiet (likely
  life-bearing) ones — reinforces the long-range-scan heuristic in §6.

Treat this as **Phase 3 work**: it must not block or complicate getting the flat
functional version of Phase 1 working and playable first.

*(Implemented.)* Nebula backgrounds, black holes/pulsars/magnetars/young-star
motifs, planet self-rotation (a horizontal texture scroll clipped to the
disc, reading as a globe spinning about a vertical axis, with a small
deterministic minority spinning face-on instead), and star flicker are all
in place — see `render/nebula.js`, `render/portraits.js`, `render/orbitDiagram.js`.

## 15b. Visual identity — logo, favicon, main menu scene

**Logo/favicon**: a stylized ringed planet mark (a filled circle with a tilted
elliptical ring, Saturn-like) as the single consistent brand mark across
favicon, main menu, and any future promotional use. Keep it to two flat shapes
(planet body + ring) so it stays legible at 16×16 favicon scale — do not add
fine detail (surface texture, multiple rings, moons) that will disappear at
small sizes. Generate the favicon as a static SVG (`favicon.svg`, referenced
from `index.html`) rather than a rasterized PNG, consistent with the rest of
the project's SVG-based art approach.

**Main menu ambient scene**: a small looping animation behind the main menu
buttons — a ship anchored in place (a subtle idle bob only, it never actually
moves across the screen) with a flickering exhaust trail, in front of a
two-layer parallax starfield (a slower "far" layer and a faster "near" layer,
each scrolling continuously and wrapping seamlessly) and a fixed ringed planet
in the distance with a slow ring-shimmer animation. The ship perpetually
"chases" the planet without ever reaching it — motion is conveyed entirely by
the starfield scrolling past and the exhaust flicker, not by the ship or planet
actually changing position relative to each other. This avoids the visible seam
a literal approach-then-reset animation would have, and is much cheaper to keep
smooth on mobile.

- Build as `render/mainMenuScene.js`, using CSS transforms/animations or
  lightweight SVG `<animateTransform>` — no canvas particle system needed
- Reduced-motion handling for this scene is deferred (§15c) — not required for
  v1/v2. If added later, it should freeze to a static single frame (ship,
  starfield, and planet all visible but still) rather than removing the scene.
- The logo/favicon mark itself is cheap and static — add it during Phase 0/1
  setup, no need to wait. Only the animated main menu scene is Phase 3 polish;
  Phase 1's main menu can show the same ship/planet composition as a static
  image until the animation is built.

*(Implemented — see `render/mainMenuScene.js`.)* The main menu also carries a
visible "Experimental build — still in active development" line, since the
game has not reached a finished/1.0 state.

## 15c. Haptics (mobile)

A **haptics on/off toggle** in Settings, persisted globally, triggering short
vibration pulses on mobile for key moments — discovery celebrations (§11a,
scaled by tier: a light tap for `minor`, a stronger pulse for `rare`/
`landmark`), life-support warnings, and module status changes (e.g. going
red). Use the Vibration API (`navigator.vibrate(...)`) behind a small wrapper
(`audio/hapticsManager.js` or similar) that no-ops silently if unsupported.

Note: **iOS Safari does not support the Vibration API for web content** — only
Android/Chromium-based mobile browsers do. Detect support at startup and either
hide the toggle or show it disabled with a brief note, rather than presenting a
setting that silently does nothing on iOS. Do not build any mechanic that
*requires* haptics to convey information — it must always be a redundant,
optional layer on top of the visual/audio feedback already in place.

Reduced-motion and colorblind-safe palette settings are **deferred** — not
required for v1/v2. The spec still describes how celebrations (§11a) and the
main menu scene (§15b) *would* respect a reduced-motion setting, but that
branch simply doesn't need to exist yet; treat those mentions as guidance for
if/when it's added later, not a current requirement.

## 16. Build phases — follow in order

**Phase 0 (repo setup, before any gameplay code):**
Repo scaffolding per §18 (README, LICENSE, .gitignore), the file/folder
structure in §3a, a working local dev server workflow (§3a), the top-level
error handling wrapper (§20), and the logo/favicon mark (§15b) — cheap and
worth having in place from the start rather than a placeholder tab icon.

**Phase 1 (MVP — get this fully working and playable first):**
Main menu, new expedition (seed + difficulty only, skip ship class selection),
starmap with fog-of-war tiers, jump planning + instant jump, system view +
close-scan, ship systems dashboard with the 4 modules and progress bars, basic
life-support failure → game-over screen, basic codex (3 tracks, locked/unlocked
grid, no lineage web), procedural star/planet/life portrait generation with
locked-silhouette gating, single save slot with import validation and a reset
option, static "How to fly" screen, pause menu. No hazards, no wormholes, no
intelligent life, no audio beyond silence.

**Phase 2:**
Wormholes (simple version per §3), hazards (2-3 types), difficulty modes
(Relaxed vs Expedition), achievements list, discovery/achievement celebration
system with tiered toasts and confetti (§11a), multiple save slots +
export/import, ship naming + cosmetic customization, basic audio (ambient +
stingers), settings screen (commander name, audio on/off + volume, haptics
toggle on mobile).

**Phase 3 (only after Phase 1 and 2 are solid):**
Intelligent life tiers + simple hostile-encounter consequence, genesis-lineage
data → lineage-web codex view + clade naming, expanded biochemistry types if
still desired, ship class selection at New Expedition, nebula backgrounds and
special-object rendering (§15a), animated main menu scene (§15b).

**Status: Phases 0-3 are all implemented.** Do not skip ahead to Phase 2/3
content while Phase 1 has rough edges — a small, fully-working core loop is
more valuable than a large, half-working one.

### 16b. Post-Phase-3 polish (implemented, beyond the original phase list)

Once Phase 3 landed, several rounds of player-facing polish followed. These
weren't part of the original phase plan but are now part of the shipped
build; each is documented in more detail at its relevant section above:

- **Take a Sample** action gating biosignature codex/achievement crediting
  and first-contact resolution, separate from the close-range scan itself (§11)
- **Lineage tab** in the Codex, grouping discoveries into named clades (§11)
- **Orbital zones**: planet class now depends on where it sits relative to a
  star-class-driven habitable zone, which is also visualized in System View;
  a new `ice-giant` class and "hot Jupiter" flag round out the giant-planet
  variety (§7a)
- **Moons + animated orbit diagrams** in both System View (planets around
  the star) and Scan Detail (moons around the planet) (§7a)
- **Physical stats** (temperature, radius, mass) for stars and planets (§7a)
- **Procedural naming** for systems, planets, and (when left blank) ships (§7a, §12)
- Planet self-rotation, star flicker, and a fixed tooltip-cleanup bug on fast
  screen transitions (a stray hover tooltip could survive a screen change)
- An **"Experimental build"** notice on the main menu, since the game is not
  yet a finished/1.0 release (§15b)
- **Multiple distress beacons** (up to `DISTRESS_BEACON_MAX_USES`, 3, per
  expedition) and a **deadlock ending**: being stranded with beacons
  exhausted and no scan/harvest options left now resolves into its own
  game-over screen instead of silently freezing with no legal action left (§5)

### 16c. Second post-Phase-3 polish wave (implemented)

A further round of player-facing polish followed 16b, again documented in
more detail at its relevant section above:

- **Saved Slots / Continue-latest split** (§14a): Continue now resumes the
  most-recently-played slot directly; a separate Saved Slots entry opens the
  full picker for choosing a different slot
- **Game Over screen redesign** (§4 item 13): tabbed into Details/Journal/
  Codex, with per-icon stat rows, a full retrospective explanation naming the
  specific resource/route that failed (instead of the ending arriving "out of
  nowhere"), a subtitle that's always a short summary of (never identical to)
  that explanation, and Copy Seed / Main Menu buttons alongside Start New
  Expedition
- **Journal screen** (§4 item 14): reverse-chronological event log with
  filter tabs, reachable from the Galactic View header and reused as a Game
  Over tab
- **Galactic View header restructuring**: menu button / title / journal
  button in one header row (matching every other screen's header), a galaxy
  info panel (icon + galaxy name + mode/cycle + ship/system, mirroring the
  System View star panel and Scan Detail planet panel), and the shared
  `cargoBar()` below it (§5) — replacing the older separate HUD-chip row
- **Early warnings + shared status banners** (§5): low-urgency "resource
  running low, mine X to fix it" banners, plus the life-support-critical and
  stranded/beacon banners, now appear identically on Galactic View, System
  View, and Planetary View, not just the Galactic View
- **Stellar variety** (§7b): red/blue giants, binary star systems (mutual
  orbit around a shared barycenter, two-star codex icon), supernova remnants,
  and rogue planets (dark, no star-glow, still orbit the galactic center
  directly)
- **Exo-planetary variety** (§7a): hot Jupiter (now a proper reddish
  banded-gas-giant look, always inner-zone, no ring, and a fixed rendering bug
  where a stray halo/glow used to bleed onto *other*, non-hot-Jupiter gas
  giants), super-earth, iron, dwarf, and binary planet (mutual orbit around a
  shared barycenter, mirroring binary stars at planet scale) classes
- **Codex mobile layout fix**: the Lineage tab's species-name row no longer
  misaligns when a generated name is long enough to wrap on a narrow viewport
- **Carbon-DNA/Carbon-RNA distinction** (§3): the two used to share the
  caption "Carbon" in the Biological codex grid, making them indistinguishable
  at a glance; they now read "Carbon-DNA"/"Carbon-RNA"
- **Achievement icons** (§11): each achievement now has a themed icon instead
  of a plain colored dot
- **Celebration toast repositioning** (§11a): `rare`/`landmark` tiers moved
  from a centered, dimmed full-screen modal to the same top-right corner as
  `minor`/`notable`, just bigger — confetti now bursts from that corner too
- **Compact resource/cargo bars** (§5): each resource/mineral entry is now a
  single line (icon + number + thin bar) instead of three stacked sub-rows,
  and the combined Ship+Cargo panel is now shown on every gameplay screen
  including Ship Systems (previously resources-only there) and Galactic View
  (previously ship-only there) — the exact same panel everywhere, per §5

### 16d. Gameplay screen navigation & action-bar conventions (implemented)

A further round of polish restructured how the four gameplay screens
(Galactic View, System View, Planetary View, Ship Systems) organize their
actions and navigation, cutting how often the player has to reach the bottom
of the screen for anything routine. This is now the standing convention for
any future gameplay screen, not a one-off layout:

- **Header**: back (or, for Galactic View, menu) icon + title, plus an
  optional right-side action (`ui/components/screenHeader.js`'s `rightAction`
  param) — the title's own `flex:1` pushes it to the far edge, no separate
  spacer needed. All four gameplay screens use this slot for the Distress
  Beacon (`beacon` icon, §5), since it's an emergency action, not a routine
  one: grayed out until the ship is actually stranded and a beacon is still
  available, same logic as the health strip's stranded chip.
- **Bottom action bar**: pure navigation, identical 3-button shape on every
  gameplay screen — Galactic View is Menu/Codex/Journal, the other three are
  Back/Codex/Journal. Uses `action-bar-labeled` (labels visible even on
  mobile) since three buttons is few enough to not crowd a narrow phone.
- **Per-screen top action bar**: inserted into the scroll body directly after
  the info panel + shared `shipStatusPanel()` (Health/Ship/Cargo, §5), holding
  that screen's routine actions — the ones a player actually reaches for
  mid-play, as opposed to navigation:
  - Galactic View: Scan, System, Ship
  - System View: **Galaxy** (a second, labeled back button to the Galactic
    View — quicker to reach here than scrolling to the bottom bar or using
    the header's icon-only Back), Scan, Jump (lit only once a wormhole has
    been detected this system)
  - Planetary View: **Star** (a second labeled back button to the System
    View, same reachability rationale), Harvest/Harvested (or Cargo Full/No
    Minerals, depending on state), Sample/Sampled
  - Ship Systems: unaffected — it has no per-screen routine actions, only the
    header/bottom-bar changes above apply
- **Info panel row order**: name, then a type-and-count row (star class ·
  planet count, or planet class · moon count), then a physical-stats row
  (temperature · radius · mass) — kept consistent between System View's star
  panel and Planetary View's planet panel, so the same row always holds the
  same *kind* of information across both screens.
- **System View's wormhole row** is info-only (status text, no button) now
  that Jump lives in the top action bar — its three states (unknown /
  present / absent) are unchanged, just without a trailing button.
- **`surface-block`** (`css/styles.css`) groups System View's planet grid +
  wormhole row, or Planetary View's Minerals + Biosignature rows, into one
  block sized to its own natural content — no forced min-height. The
  orbit/moon diagram panel right below it already has `flex:1`, so it's the
  one that grows to fill whatever room the block above didn't need, instead
  of that room sitting empty between the two.
- **Orbit/moon diagram sizing** (`scanDetail.js`): a planet's portrait
  normally occupies only 50% of its diagram box, leaving room for moon-orbit
  rings around it — but a planet with zero moons has nothing to fill that
  reserved space, so it renders at 100% instead, filling the box edge to edge
  the same way a moonless planet's still portrait does everywhere else in
  the game.

### 16a. Phase 1 definition of done

Before moving on to Phase 2, confirm all of the following:

- A full session works end to end: main menu → new expedition → several jumps
  with scans and harvesting → ship systems dashboard reflects real state changes
  → a life-support failure actually reaches the game-over screen
- Save/reload round-trips correctly (close and reopen the browser tab, resume
  from the slot picker, state matches exactly what was there before)
- No crashes or console errors during a normal 20+ jump session
- Tested on both desktop and a real mobile device (not just a resized desktop
  browser window) — pan/zoom, tap targets, and viewport sizing all behave
- Procedural generation is confirmed deterministic: the same seed regenerates
  the same starting system and galaxy name on a fresh load

If any of these aren't true yet, that's Phase 1 work still outstanding —
finish it before adding Phase 2 features.

## 17a. Theme

Dark theme only — do not build a light mode. The void being dark is load-bearing
for readability of fog-of-war, sensor rings, and glow-based special-object
rendering (§15a), not just an aesthetic choice. Colorblind-safe palette and
reduced-motion settings are deferred (§15c) rather than required for v1/v2 —
if added later, they'd be the accessibility levers to reach for instead of a
light theme.

## 18. Repo hygiene

- `README.md` at the repo root: what the game is, a link to the live GitHub
  Pages URL once deployed, a screenshot or two, and a short credits line
  (mirroring the in-game credits screen, §9a)
- `LICENSE` — choose one (e.g. MIT) before the first public push
- `.gitignore` — minimal is fine (OS files, editor folders); there's no build
  output to ignore since there's no build step
- Keep `specs/specs.md` in sync as the design evolves — if a decision made
  during coding contradicts the spec, update the spec rather than letting it
  drift out of date silently

## 19. Browser support & privacy

- Target the current versions of Chrome, Firefox, Edge, and — importantly —
  iOS Safari specifically, since it's typically the strictest on viewport units
  and touch behavior. Test on a real iOS device before considering a phase done,
  not just desktop responsive-mode emulation.
- No analytics, no telemetry, no external network calls of any kind. All state
  lives in the browser's own storage (localStorage/IndexedDB). This should hold
  for the entire project, not just early phases — don't add a tracking script
  later without revisiting this decision deliberately.

## 20. Top-level error handling

Wrap app initialization and the main state-machine dispatch in a top-level
try/catch. On an unexpected error, show a simple fallback screen ("something
went wrong — reload") rather than leaving a blank white page. This is cheap
insurance for a project without a dedicated QA process behind it.

## 21. Non-goals

No multiplayer, no combat system, no real-time/background simulation, no server
backend, no external asset dependencies (all art is generated SVG, all audio is
generated/synthesized or omitted rather than fetched from a URL).
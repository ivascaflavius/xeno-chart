# Xeno-Voyage: the design

This describes the game as it stands (rules 5, December 2026). It is one
document with one answer to each question. When a decision changes, change the
text here; do not add a section on top that overrides it. How it got here is in
the git history.

Every tunable number is in `js/data/constants.js`. Numbers quoted below are there
to explain the design, and the code wins if they differ.

## 1. The idea

Every living thing in the galaxy descends from one world, the Origin. You chart
stars, sample life, follow its genes, and work out which star it was before your
air runs out.

- Single player, one page, phone, tablet and desktop, mouse and touch.
- Vanilla HTML, CSS and ES modules. No build step, no runtime dependencies, no
  backend, no accounts, no tracking, no network calls beyond the site itself.
- Served by GitHub Pages under a sub-path, so every path is relative.
- Nothing happens in real time. The world moves only when the player acts, so a
  closed tab loses nothing.

**Not planned:** multiplayer, combat, background simulation, a server, a light
theme, art or sound fetched from elsewhere.

## 2. A run

Scan, sample, drill, jump, until only one star could be the Origin.

- **Start.** A safe system partway out on a spiral arm, always with life to
  sample. Drilling there is safe for three passes. Fuel for a few jumps, full air
  and food.
- **Win.** Sample the carbon Origin. That locks the win in: a later death changes
  nothing. The player can stop there or play on (§9).
- **Lose.** Oxygen or food at zero for 5 cycles, or adrift with no fuel, ore,
  hydrogen or beacons (`isDeadlocked`).
- **Expedition** ends the run on failure. **Relaxed** wears the ship down instead
  and marks the Origin at three bearings.

### Rules versions

A run keeps the rules it was launched under, in `save.rules`. Never change what an
older number means; check `save.rules >= n`.

| rules | Adds |
|---|---|
| 3 | Bearings mark the Origin. Loaded for anything older too |
| 4 | Deduction, distance costs for air, veins, star work, commissions, gifts, old roads |
| 5 | Air costs more far from home, ship traits, conditions |

## 3. Finding the Origin

`systems/origin.js`. Everything derives from `lifeDiscoveries`.

- Each sample draws a wedge that always contains the Origin of its family of life.
  Advanced life, RNA life and hand-tuned scans draw narrower ones.
- A carbon genome is ancient (home within 45 ly) or young (further), which gives
  the wedge a far or a near edge.
- In Expedition the map never hands the Origin over. `candidates()` lists every
  star that fits: inside every wedge, within 126 ly of the start, a living star,
  exactly three planets, not already scanned. One left means it is marked.
- These facts must be true of every galaxy. The tests check hundreds.
- **Notes.** The player can pin a star or cross it out (`save.marks`). Notes change
  how a star is drawn and nothing else. They never feed `candidates()`.

**Four families.** Carbon wins the run. Silicon, mirror and polymer life began
elsewhere, need two bearings each and are optional.

**Clues** (`systems/clues.js`). A survey hints at oxygen, odd chemistry, radio,
water, metals and hydrogen. Oxygen is wrong now and then, on purpose. Always ask
`gs.clues()`, which knows about conditions.

## 4. The ship

Four tanks (fuel, charge, oxygen, food) and four bays (ore, ice, water, hydrogen).
Modules turn one into the other, a little each cycle, and rest when their tank is
full: ore to fuel, ice to oxygen and hydrogen, water to food and oxygen, fuel to
charge.

**Jumps** cost fuel by distance, double per light-year past 14, and oxygen and
food by distance.

**Far from home** (rules 5). Beyond 20 ly from the start, every jump also costs
oxygen and food for how far out it ends (`DEEP_OXYGEN_PER_LY`). It makes the last
third of a search tense: air has to be planned for. Wormholes and old roads are
exempt. It ends when any Origin is found.

**The jump card** shows the tanks as they will be on arrival, modules included
(`arrivalAfter`), warns below 6, and asks first when one would hit zero.

**Ships** (`SHIP_CLASSES`, read through `systems/setup.js`):

| Ship | Its own rule | Its price |
|---|---|---|
| Standard | Starts with ore, ice and water. Repairs are free | None |
| Scanner | Surveys reach 25% further and count planets out to twice that, which rules stars out unseen | Small bays |
| Long-hauler | 20% less fuel, and long jumps do not cost double | Oxygen and food tanks 2 smaller |

**Trouble.** Drift a cycle, burn 5 hydrogen for 5 fuel, repair a module for 4, or
call for help up to three times.

**Upgrades** (`data/upgrades.js`): sixteen, three offered at a time as new systems
are visited, paid in hydrogen. Offers are seeded, so reloading never rerolls.

## 5. Scanning

A **survey** charts the stars in range. A **scan** reads the system you are in.

The scan is a tuning pad (`ui/tuner.js`): one point, pitch across and phase down.
It always says warmer or colder, through colour, a heat bar, a word, sound and
vibration, and never which way. At a good match the pad closes in three times.

- Rough shows planets and deposits. Good adds life and wormholes. Clean adds
  richer deposits, sharper bearings, and gives charge and hydrogen back.
- Bands are lost a little below where they were won.
- **The panel must not change height while tuning.** The pad would move under the
  finger and change the match.
- Auto-tune costs extra charge and stops at good.

A star with no planets logs itself on arrival.

## 6. Drilling

Push your luck, once per planet (`systems/drill.js`). Each pass brings up more
and is likelier to collapse the shaft, which spills most of the hopper. Every pass
is one cycle and one oxygen, always shown first. Some sites hide a rich vein.

"Drill safe passes" stops at 20% risk. "Fill the hold" works every site in the
system with passes at or under 8%, by the same rules as by hand, and its button
shows exactly what one tap brings.

## 7. Things along the way

- **Encounters** (`data/events.js`): costs shown up front, gambles say so, and
  every one has a free way out. Some come back three or more jumps later.
  Three scenes play only near the Origin.
- **Special stars** (`data/starActions.js`): each does one thing, once.
- **Hazards:** flares shorten surveys, radiation makes scans dearer, asteroids
  make jumps dearer. Shown by a survey, never an ambush.
- **Commissions:** one optional goal, chosen before the first jump.
- **Achievements** are kept across runs. Codex and journal belong to a run.

## 8. Reasons to come back

`systems/calendar.js`, `data/twists.js`.

- **Daily map**, seed `daily-YYYY-MM-DD`. A streak counts days on which that day's
  map was finished (`global.playedOn`).
- **Weekly galaxy**, seed `weekly-YYYY-Www` (ISO week, new on Monday). It flies
  under a condition that follows from the seed.
- **Conditions:** thin air, radio silence, quiet sky, rich ground, old charts. Each
  opens for custom launches with an achievement. Harder ones add points for
  reaching the Origin.
- **Links.** `?seed=` opens a galaxy, `&twist=` its condition.

## 9. After the Origin

Optional, in any order. Each Origin found adds a fragment to one question
(`data/question.js`), gives a lasting gift, points at the others, and opens old
roads that come out a few jumps short of them. The fourth shows the answer.
Nothing hints at this before the first find.

## 10. The galaxy

`procgen/` holds pure functions of the seed: same seed, same galaxy, for ever.
**Changing what an existing seed generates breaks every shared link and every save.**
No `Math.random()` there. Luck during play (collapses, encounters, offers) is
seeded too, so reloading never rerolls it.

- A spiral with a crowded core. Saves from before version 3 keep a flat one.
- 16 kinds of star, 13 kinds of planet. A planet's class follows its orbital zone,
  and planets get colder outward.
- Life is likeliest in the habitable zone. Complex life needs water.
- Wormholes come in pairs, about 1 system in 16.

## 11. Code

```
js/main.js             wires everything together, no game logic
js/state/gameState.js  every action. Never touches the DOM
js/version.js          the version players see
js/pwa.js              installing and updating
js/data/               plain data and tuning values
js/procgen/            the galaxy
js/systems/            the rules, one topic a file
js/render/stage.js     the scene's loop and its public face
js/render/scene/       camera, sky, system, map, effects, input
js/render/gl/          WebGL renderer and shaders
js/ui/                 screens, dialogs, help, guided flight
js/audio/              synthesized sound, music, vibration
js/save/               the only place that touches localStorage for saves
```

- Actions return plain results and call listeners, so a whole game runs headless.
- Screens change only through `gs.show()` and `gs.back()`.
- **The scene.** `createStage()` makes `st`, the state its parts share. Each part
  adds its functions to it. Order matters: a part may take another's functions at
  once if that part was added earlier, and otherwise calls them through `st`.
- **One WebGL context.** Thumbnails come from `renderer.shoot()`.
- A new file in `js/` goes in `sw.js` and in the preload list of `index.html`. The
  tests say so if it is forgotten.
- Any unexpected error shows a page with a Reload button, the version and the
  message, never a blank screen.

## 12. Performance

- **Quality** (`render/quality.js`). Auto starts high, steps down when frames run
  long, and remembers what worked for that window size. A phone in low power mode
  holds every page to 30 frames a second. That is told apart from a heavy scene by
  stepping down and seeing no change, and then the quality goes back up.
- **Resting.** After four seconds with no input and nothing under way the scene
  draws about 30 times a second. Under a page it stops and leaves a soft still.
- Game code takes under a millisecond per frame. The GPU is what costs, so look at
  shaders and canvas size first.
- Shaders are compiled in parallel and polled, never waited for: Windows is slow at
  it. No early returns in GLSL, for the same reason.
- No `backdrop-filter` over the scene.

## 13. Interface

- **One view.** Galaxy, system and planet are one camera. Always a zoom, never a cut.
- **The dock** has a name on top, actions at the bottom, and only the middle scrolls.
  On phones it is a sheet with three heights. On a phone held sideways it is a
  310 px card, and the first action gets a row of its own.
- **Colour means something.** Mint is life, brass is something you can do, coral is
  danger. A resource is always drawn with `badge()`.
- **Fingers.** Every target is at least 44 px, if need be larger to the finger than
  to the eye. Browser tests check it.
- **Back** (`ui/back.js`). The phone's back gesture takes one step: dialog, page,
  planet, system, map, title. On the title screen it leaves the game. Escape does
  the same, except that on the map it pauses.
- **News** comes as one small card. Several finds at once share it as names only.
- `prefers-reduced-motion` is respected. Vibration and sound only repeat what the
  screen already says.
- Buttons with a `short` label show it on phones. Both must be readable by a screen
  reader.
- The map is "the map" wherever a player reads it. "Chart" is a verb, or story text.
- Type is Forum and Albert Sans, self-hosted. Dark only.

**What the scene shows.** Life that a scan has found stains its planet by day and
glows by night, stronger the more advanced it is. Moons cast shadows. Neither gives
away anything the player has not found.

## 14. Saves

- Three slots and one global record, in `localStorage`. Always go through
  `save/saveManager.js`, which also moves saves from the game's old name.
- `data/schema.js` is the shape. `normalizeSave()` fills in what older saves lack.
  Raise `SAVE_VERSION` when the shape changes, and keep old versions readable.
- Saved after every action. When that fails, the game says so and offers an export.
- Export and import are JSON files. A bad file changes nothing.

## 15. Offline and updates

`sw.js` asks the network first, so online players always get the live version, and
keeps every file for offline play. The manifest has no `id` on purpose: it then
defaults to `start_url`.

- **The version** is in `js/version.js`, and shown in Settings, Credits and on the
  error page. It is not the rules version (§2) or `SAVE_VERSION` (§14).
- **Noticing an update.** The game asks `sw.js` shortly after it starts, and at most
  every half hour when the player comes back to the tab or the title screen. A
  different live version is an update. So is any file whose contents differ, so a
  forgotten number does no harm. ETags alone prove nothing: GitHub Pages renews
  them all on every publish.
- **Offering it.** A bar during a run, once; a button on the title screen and in
  Settings for as long as it is true. Never by itself, and never while the run is
  not being saved. Updating stores the whole new version before it reloads.

## 16. Tests

| Command | What it checks |
|---|---|
| `npm test` | Rules, fairness, saves, file lists. No dependencies |
| `npm run balance:quick` | 40 simulated runs per kind of player, with limits |
| `npm run balance` | The same with 200 |
| `npm run test:browser` | The real page at five sizes, back, saving, a first turn |
| `npm run check` | All but the full balance |

GitHub runs everything but the full balance on each push, and publishes `main` only
when it all passes (`.github/workflows/pages.yml`). The balance check fails
when the share of wins or a winner's lowest oxygen leaves the range in
`tests/balance.mjs`. Aim for careful players winning about nine times in ten, and
running low on air on the way.

Run `npm test` and the balance after changing a number. Run the browser tests
after changing a screen.

# Xeno-Chart

**The search for the first life.**

Every living thing in this galaxy came from one world. Chart the stars, follow the genes, and work out which one it was before your air runs out.

**[Play it here](https://ivascaflavius.github.io/xeno-chart/)**

![A ringed planet, a small ship, and two green bearings crossing at one star](assets/share.png)

A single-player space exploration game for phone, tablet and desktop. It is vanilla HTML, CSS and JavaScript with no build step, no dependencies, no accounts and no tracking. It can be installed, and it plays offline.

## How it plays

```
        scan  →  sample  →  drill  →  jump
         ↑      (a bearing) (supplies)   │
         └───────────────────────────────┘
      until only one star could be the Origin
```

1. **Scan** the system you are in by tuning your wave to its signal. A cleaner match shows more.
2. **Sample** what lives there. Its genome draws a wedge on the chart, and the Origin is always inside it.
3. **Drill** pass by pass. Every pass brings up more, and is likelier to bring the shaft down.
4. **Jump**, choosing by cost, by what the survey hinted at, and by which stars still fit.

![Three wedges on the chart, with diamonds on the stars that still fit](assets/shots/chart.png)

Nobody marks the Origin for you. It circles a living star, it has exactly three planets, and it lies within 126 light-years of where you set out. The rest you work out. In Relaxed mode the chart does it for you after three bearings.

- **Four kinds of life, four Origins.** Finding your own wins the run. The other three are out there too, and so is the reason there are four.
- **A living galaxy.** 16 kinds of star, 13 kinds of planet and thousands of species, all from one seed and drawn with WebGL shaders.
- **44 encounters**, some of which remember what you did.
- **Stars worth a detour.** Slingshot round a black hole, set your clocks by a pulsar, skim fuel from a red giant, or take the long look from a star with no planets.
- **A codex and a journal** that turn each run into a catalogue, a family tree, a page of statistics and a story you can replay.
- **A daily chart**, the same for everyone, and any galaxy can be shared with `?seed=`.
- **A guided first flight** of about three minutes, and illustrated help.
- **Runs on modest hardware.** Graphics adjust themselves, or pick a level in Settings, where you can also show the frame rate.

| A system and its temperate zone | On a phone |
|---|---|
| ![Planets around a star, with the temperate zone shaded](assets/shots/system.png) | <img src="assets/shots/phone.png" alt="The chart on a phone" width="240"> |

## Run it locally

ES modules need a web server, so opening `index.html` as a file will not work.

```sh
python3 -m http.server 8000   # then open http://localhost:8000
```

## Tests

They run headless, need Node 20 or newer, and have no dependencies.

```sh
npm test            # rules, fairness, saves, offline file list
npm run balance     # how simulated players fare; pass a number of runs after --
```

The tests check, among other things, that the evidence never rules out the real Origin, that no encounter can trap a player, that the same seed and choices always give the same run, and that saves from older versions still load.

| Simulated player, Expedition mode | Reach the Origin | Jumps, median |
|---|---|---|
| Careful | 94% | 11 |
| Casual | 91% | 12 |
| Careless | 87% | 11 |

These players use only what the chart shows, but they never misread it. Expect to do a little worse.

## Deploy

The site is the repository root. On GitHub: **Settings → Pages → Deploy from a branch → `main`, `/ (root)`**. All paths are relative, so it also works under another name. If you fork it, change the `og:` addresses in `index.html`.

If you add a file to `js/`, `css/` or `assets/`, add it to the list in `sw.js` too, and scripts also to the `modulepreload` list in `index.html`. `npm test` tells you if you forget. There is no version number to change: players who are online always get the live version, and anyone with the game already open is offered the update.

## Project structure

```
index.html              page shell
sw.js                   offline play
manifest.webmanifest    installing
css/styles.css          all styles
js/main.js              wires everything together
js/state/gameState.js   every action, no DOM
js/data/                tuning values, encounters, commissions, codex texts, save shape
js/procgen/             the galaxy, as pure functions of the seed
js/systems/             economy, travel, drilling, clues, bearings, records
js/render/              the live scene, shaders, creatures, ship
js/ui/                  screens, help, guided flight, charts
js/audio/               synthesized sound and music
tests/                  headless tests and balance check
specs/specs.md          the design
```

Every tunable number is in [`js/data/constants.js`](js/data/constants.js). Run both test commands after changing one.

## Credits

Xeno-Chart is an original concept by [ivascaflavius](https://github.com/ivascaflavius), designed and refined through, and built with the assistance of, Claude Code (Anthropic).

## License

MIT, see [LICENSE](LICENSE). The bundled fonts, Forum and Albert Sans, are under the [SIL Open Font License](assets/fonts/OFL.txt).

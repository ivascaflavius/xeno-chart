# Xeno-Voyage

**The search for the first life.**

Every living thing in this galaxy came from one world. Chart the stars, follow the genes, and work out which one it was before your air runs out.

**[Play it here](https://ivascaflavius.github.io/xeno-voyage/)**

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
2. **Sample** what lives there. Its genome draws a wedge on the map, and the Origin is always inside it.
3. **Drill** pass by pass. Every pass brings up more, and is likelier to bring the shaft down.
4. **Jump**, choosing by cost, by what the survey hinted at, and by which stars still fit.

The further you are from where you set out, the more air every jump takes, so the last stretch has to be planned.

Nobody marks the Origin for you. It circles a living star, it has exactly three planets, and it lies within 126 light-years of where you set out. The rest you work out. In Relaxed mode the map does it for you after three bearings.

- **Four kinds of life, four Origins.** Finding your own wins the run. The other three are out there too, and so is the reason there are four.
- **A living galaxy.** 16 kinds of star, 13 kinds of planet and thousands of species, all from one seed and drawn with WebGL shaders.
- **44 encounters**, some of which remember what you did.
- **Stars worth a detour.** Slingshot round a black hole, set your clocks by a pulsar, skim fuel from a red giant, or take the long look from a star with no planets.
- **A codex and a journal** that turn each run into a catalogue, a family tree, a page of statistics and a story you can replay.
- **Three ships that play differently**: a stocked all-rounder, a scanner that counts planets from afar, and a long-hauler that crosses the map in half the jumps.
- **Your own notes on the map.** Pin a star, or cross it out.
- **A daily map** with streaks, and **a weekly galaxy** under a condition such as thinner air. Both are the same for everyone, and any galaxy can be shared with `?seed=`.
- **A guided first flight** of about three minutes, and illustrated help.
- **Runs on modest hardware.** Graphics adjust themselves, the scene slows down while you think, or pick a level in Settings, where you can also show the frame rate.

## Run it locally

ES modules need a web server, so opening `index.html` as a file will not work.

```sh
npm start              # then open http://localhost:8080
npm start -- --lan     # also from a phone on the same network
```

It needs Node 20 or newer and nothing else. In IntelliJ IDEA Ultimate or WebStorm, the run profiles in `.run/` appear by themselves: Play, Rules tests, Browser tests, Quick balance, Full balance and Everything.

## Tests

```sh
npm test                 # rules, fairness, saves, offline file list
npm run balance:quick    # 40 simulated runs per kind of player
npm run balance          # the same with 200
npm run test:browser     # the real page at five screen sizes
npm run check            # all but the full balance
```

The first three have no dependencies. The browser tests need Playwright, once: `npm install`, then `npx playwright install chromium`, or set `BROWSER=chrome` to use the Chrome you have. The game itself never uses it. GitHub runs all but the full balance on every push.

The tests check, among other things, that the evidence never rules out the real Origin, that no encounter can trap a player, that the same seed and choices always give the same run, and that saves from older versions still load.

| Simulated player, Expedition mode | Reach the Origin | Jumps, median |
|---|---|---|
| Careful | 89% | 11 |
| Careful, Scanner | 86% | 9 |
| Careful, Long-hauler | 87% | 6 |
| Casual | 82% | 12 |
| Careless | 80% | 11 |

These players use only what the map shows, but they never misread it. Expect to do a little worse.

## Deploy

A push to `main` is tested, and published only if everything passes (`.github/workflows/pages.yml`). It needs one setting on GitHub: **Settings → Pages → Source → GitHub Actions**. All paths are relative, so it also works under another name. If you fork it, change the `og:` addresses in `index.html`.

If you add a file to `js/`, `css/` or `assets/`, add it to the list in `sw.js` too, and scripts also to the `modulepreload` list in `index.html`. `npm test` tells you if you forget.

Players who are online always get the live version, and anyone with the game already open is offered the update. Raise the version in `js/version.js`, `package.json` and `package-lock.json` when a release is worth a number (`npm test` checks that they agree). An update without a new number is still noticed, only without a name.

## Project structure

```
index.html              page shell
sw.js                   offline play
manifest.webmanifest    installing
css/styles.css          all styles
js/main.js              wires everything together
js/version.js           the version players see
js/pwa.js               installing and updating
js/state/gameState.js   every action, no DOM
js/data/                tuning values, encounters, commissions, codex texts, save shape
js/procgen/             the galaxy, as pure functions of the seed
js/systems/             economy, travel, drilling, clues, bearings, records
js/render/              the live scene (its parts are in scene/), shaders, creatures, ship
js/ui/                  screens, help, guided flight, charts
js/audio/               synthesized sound and music
tests/                  rules, balance and browser tests
tools/serve.mjs         the local web server
.run/                   run profiles for JetBrains editors
.github/workflows/      tests and publishing
specs/specs.md          the design
```

Every tunable number is in [`js/data/constants.js`](js/data/constants.js). Run `npm test` and the balance check after changing one.

## Credits

Xeno-Voyage is an original concept by [Flavius Ivașca](https://github.com/ivascaflavius), designed and refined through, and built with the assistance of, Claude Code (Anthropic).

## License

MIT, see [LICENSE](LICENSE). The bundled fonts, Forum and Albert Sans, are under the [SIL Open Font License](assets/fonts/OFL.txt).

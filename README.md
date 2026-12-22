# Xeno-Chart

*The search for the first life.*

Every living thing in this galaxy came from one world. Chart the stars, follow
the genes, and find it before your air runs out.

Xeno-Chart is a single-player, browser-based space exploration game. It's a
self-contained HTML5/CSS3/ES6+ web app — vanilla JS, no build step, no backend.

Live build: [ivascaflavius.github.io/xeno-chart](https://ivascaflavius.github.io/xeno-chart/)

## Running locally

This project uses native ES modules, which browsers block from loading over
`file://` for CORS reasons. Serve the folder with any trivial static server
and open the printed localhost URL:

```
python -m http.server 8000
# or
npx serve
```

Then open `http://localhost:8000` (or whatever port is printed).

## How it plays

- **Survey** to chart nearby stars, then **jump**, spending fuel, oxygen and food.
- **Scan** a system by tuning your wave to its signal. A better match shows more.
- **Sample** life. Each species draws a cone on the chart that contains the
  Origin; where three cross, you'll find it.
- **Drill** pass by pass for ore, ice, water and hydrogen. Every pass brings up
  more and is likelier to bring the shaft down.
- **Refit** the ship with hydrogen, and decide what to do about whoever you meet.
- **Go further:** silicon, mirror and polymer life each began somewhere else in
  the spiral, so there are three more Origins to find.
- **Look back** at your records: the biggest, hottest and most Earth-like worlds
  you found, and how close you came to running dry.

There's a shared daily chart, and any galaxy can be sent as a link with `?seed=`.

Everything is generated from the seed. Worlds and stars are drawn with WebGL
shaders, sound is synthesized with Web Audio, and nothing is fetched from
elsewhere. See [specs/specs.md](specs/specs.md) for the design.

## Credits

Xeno-Chart is an original concept, designed and refined through, and built
with the assistance of, Claude Code (Anthropic).

## License

MIT, see [LICENSE](LICENSE). The bundled fonts, Forum and Albert Sans, are under
the [SIL Open Font License](assets/fonts/OFL.txt).

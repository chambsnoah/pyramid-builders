# Pyramid Builders

Two 3D simulations of building an Old Kingdom pyramid, in the browser with [three.js](https://threejs.org):

- **A small pyramid**: one work crew builds a small pyramid, from levelling the bedrock to a furnished tomb, with every worker, boat and stone simulated.
- **The Great Pyramid of Khufu**: the full monument, 230.3 m square and 146.6 m high, built from about 2.3 million blocks over 20 years. An event model runs the whole build, and the gangs near the camera are drawn hauling, levering and setting the stones.

Both are deterministic simulations. Nothing is scripted or keyframed, and every texture and model is generated in code.

**[Small pyramid](https://chambsnoah.github.io/pyramid-builders/)** · **[Great Pyramid of Khufu](https://chambsnoah.github.io/pyramid-builders/khufu.html)** · **[Small pyramid tour video (MP4)](media/pyramid-tour.mp4)**

![The whole build at 512× speed, with the camera circling the site](media/build-512x.gif)

*The small pyramid's whole build at 512× speed: 70 seconds from bare bedrock to the finished pyramid. ([MP4 version](media/build-512x.mp4))*

## The small pyramid

`index.html` follows one crew through the whole job.

- **Supply:** boats carry Tura limestone casing, Aswan granite, timber, gypsum and food up the Nile into a harbour basin. A harbour master orders cargo as stocks run low, and stevedores lever stones ashore.
- **Quarry:** pairs of quarrymen cut core blocks from a terraced quarry next to the site. Loaders move the blocks to a yard where masons dress the casing to the slope.
- **Hauling:** teams drag each stone on a sled up one of two rubble ramps while a water carrier wets the sand. Stones are pushed across the course and levered into place, farthest first, so no gap is walled in. Carpenters lay timber centering over the openings.
- **Underground:** diggers cut a descending stair, a passage and a burial chamber into the bedrock, and spoil carriers take the rubble to a heap.
- **Interior:** an entrance passage, an antechamber, an ascending stair and a granite-lined burial chamber. The sarcophagus is hauled in before the roof goes on.
- **Finish:** the ramps are taken down from the top, revealing the white casing. Porters then carry chests and statues into both chambers.

Workers find paths on a navigation grid with A*, step aside for each other and queue on the ramps, so they do not walk through walls, buildings or one another.

| Control | What it does |
| --- | --- |
| Timeline | Play, pause, set the speed from 1× to 1024×, jump a day either way, or drag to any point in the build. The random numbers are seeded, so every replay is the same build. |
| **X-ray** (X) | Shows the passages, chambers and rock-cut galleries through the masonry and the bedrock. |
| **Walk** (F) | First person: WASD to move, drag to look, Shift to run. Look at a stone, chest or statue to see what it is, and press E to open a chest. |
| **Tour** | A guided run from the first day to the finished tomb, with captions. |
| P | Pause and play. |

## The Great Pyramid of Khufu

`khufu.html` builds the Great Pyramid at full size: 215 courses and a gilded pyramidion, 2,295,833 blocks in 20 years of working time. You can scrub through the build, see through it in X-ray and walk through its interior.

| Entrance | Grand Gallery | King's Chamber |
| --- | --- | --- |
| ![Entrance stair on the north face](media/khufu/entrance.jpg) | ![Grand Gallery](media/khufu/gallery.jpg) | ![King's Chamber](media/khufu/kings.jpg) |

- **Timeline in years.** The clock shows the year of the build, the season and month (Akhet, Peret, Shemu), the day and the hour. Speeds run from 1× real working time to a year a second. Diamonds mark milestones, such as the Queen's and King's Chambers roofed, the Grand Gallery complete, the ramps switching to zigzags and the capstone set. Click one to jump there.
- **Course by course.** Finished courses are drawn as surfaces. The course being laid is drawn block by block, with the stones being levered into place shown in gold.
- **Statistics.** Blocks set, blocks per working day (with a chart of the whole build), workers on site by season, core crews and this month's levy, the sled gangs out, coming back or waiting, the stock in the quarry yard and on the quay, and the longest queues on the ramps, landings, berths and loading bays.
- **The sled gangs.** All 112 gangs of the event model are on the plateau. They load at the quarry or the quay, haul along the roads, queue at the ramp foot, climb the ramps, unload at the landings and walk back. Within about 120 m of the camera (up to 1,500 people) each gang is drawn as articulated workers on ropes, with water pourers and levermen. Farther out, up to 700 m, they are simple figures. Every sled and stone is always drawn.
- **Ramp theories.** Nobody knows how the stones went up, so the ramp is a setting. The default is straight ramps, then zigzags up the faces. `?ramp=spiral` and `?ramp=internal` load the other two. **Compare all theories** in the statistics panel runs every build in spare workers (about 3 s) and compares their years, blocks per day and ramp material.
- **Special works.** The Queen's Chamber, the Grand Gallery's corbelled courses, the King's Chamber and the five relieving chambers rise stone by stone, and their roof beams are levered across their openings. A crew tunnels down to the subterranean chamber and leaves it unfinished, as at Giza. Three granite plugs wait in the Grand Gallery and are slid down the ascending passage at the end.
- **Guided tour.** About two and a half minutes, milestone by milestone: the first course, the Queen's Chamber roofed, the ramps changing, the King's Chamber roofed and the capstone set. At each stop the camera closes in on a working gang and plays about ten seconds at 1×. The tour ends with a walk from the entrance up the Grand Gallery to the King's Chamber and a circle round the finished pyramid. Its own timeline lets you jump between stops.
- **Walking inside.** You crouch automatically in the low passages. Where one passage leaves through the roof of another, a "Space · climb up" prompt appears. Ledges you walk into are climbed after a moment.

Outside the tour, P, Space, ← / →, G and E work only when you are not walking, and Space climbs while you walk. During the tour, ← / → step between its parts, its walk included.

| Control | What it does |
| --- | --- |
| P or Space | Play and pause |
| ← / → | A day back or forward (with Shift, a month) |
| T | Start the tour. Esc or T ends it, and ← / → step between its parts |
| X | X-ray |
| F | Walk in first person (WASD, drag to look, Shift to run) |
| 1–6 | Walk to the north side, the entrance, the subterranean chamber, the Queen's Chamber, the Grand Gallery or the King's Chamber |
| G | **Follow** the working gang nearest the middle of the view |
| E | **Eyes**: watch at 1 min/s from the eyes of the man leading that gang. Esc or E hands the camera back |
| + / − or the mouse wheel | Zoom (the wheel zooms on the point under the mouse) |
| Double-click | Glide over to whatever was clicked and centre on it |

The page also reads a few URL parameters:

| Parameter | Effect |
| --- | --- |
| `?year=9`, `?day=1500` | Open at that time instead of the finished monument |
| `?play`, or `&play` after another parameter | Start playing |
| `?ramp=spiral`, `?ramp=internal` | Build with another ramp theory |
| `?tour` | Start the tour once the model has run |
| `?xray=1` | Open in X-ray |

### Sources

The course heights are pinned to Flinders Petrie's levels for the thick courses (*The Pyramids and Temples of Gizeh*, 1883, sec. 146). The rooms and passages are placed from Petrie's survey and standard plans. `src/khufu/data.js` lists the sources and marks which figures are approximate. The lifting stair for the top 30 m follows Herodotus's description of stones raised a step at a time with levers, and the internal ramp follows Jean-Pierre Houdin's theory.

### How it works

The build runs as a discrete-event model in a Web Worker (`src/khufu/sim/`). Quarry faces, road gangs, ramp lanes, landings and harbour berths are resources with queues, and each haul trip is a pair of timed events. The full 20-year build takes about 2.2 s when the page opens. The model saves its state every simulated month, so the timeline reaches any day, backward or forward, in about 10 ms (30 ms at worst). Every run with the same seed is identical.

The page draws each gang as a function of its trip and the time, so a gang stands in the same place whether it is drawn in detail or as a simple figure. With the detail bubble full (74 gangs, 1,480 articulated workers), a frame takes 11 ms (p95 16 ms) at 2048×1536 on an Apple M3.

With the default settings the model sets 38.2 blocks an hour, close to the 38.3 an hour that 2.3 million blocks in 20 years of 300 ten-hour working days need. The ramp theories compare like this:

| Ramp theory | Years | Blocks per working day | Ramp material |
| --- | --- | --- | --- |
| Straight ramps, then zigzags (default) | 20.01 | 382 | 1.63 million m³ |
| Spiral | 19.77 | 387 | 0.16 million m³ |
| Internal (Houdin) | 26.29 | 291 | 1.59 million m³ |

[docs/khufu-simulation.md](docs/khufu-simulation.md) has the full notes: the event model and its calibration, the flood calendar and levies, each ramp theory, how the detail bubble keeps gangs in step with the model, the ramps as drawn, the special works and the known limitations.

## Running it locally

You need Node.js 22 (the version CI uses).

```bash
npm install
npm run dev
```

Then open http://localhost:5174 for the small pyramid, or http://localhost:5174/khufu.html for Khufu. `npm run build` writes the production site to `dist/`.

The Khufu model also runs headless in Node:

```bash
npm run khufu:sim                                  # the full build, with a report in the terminal (~2.5 s)
npm run khufu:sim -- --seed 7 --set haul.gangs=80  # other seeds and settings
npm run khufu:theories                             # every ramp theory end to end, compared (~8 s)
```

## Tests

```bash
npm test             # all of it: unit tests, model checks, then the browser tests
npm run test:unit    # unit tests of the event model (~1 s)
npm run test:model   # khufu:check, seek, gangs, works and theories (12–20 min, nearly all of it khufu:gangs)
npm run test:e2e     # builds, then Playwright in headless Chromium (~6 min)
```

The first browser run needs `npx playwright install chromium`. Every pull request runs the suite in GitHub Actions (`.github/workflows/test.yml`), and merging into `main` also waits for the AI code reviews. [docs/testing.md](docs/testing.md) describes each layer of tests, the screenshot comparisons and the review gate.

## Project layout

| Path | What it holds |
| --- | --- |
| `index.html`, `src/*.js` | The small pyramid |
| `src/plan.js` | Pyramid grid, courses, voids, rock cells and setting order |
| `src/sim.js` | Simulation clock, sleds, ramps, dispatch of stones to crews |
| `src/crews.js` | Quarrymen, haulers, masons, water carriers, harbour officials |
| `src/works.js` | Tunnelling, spoil, ramp raising, furnishing the tomb |
| `src/boats.js` | Boats, harbour berths, stevedores and porters |
| `src/nav.js` | Occupancy grid, A* paths, sidestepping |
| `src/core.js` | Paths, cooperative behaviours (generators), seeded random |
| `src/pyramid.js` | Instanced stones, X-ray, rock and timber meshes |
| `src/world.js` | Terrain, river, harbour, quarry, storehouse, camp |
| `src/workers.js` | Instanced crowd with poses and carried items (also used for the Khufu gangs) |
| `src/fps.js` | First-person walking and collision |
| `src/tour.js` | Guided tour script and caption overlay |
| `src/main.js` | Renderer, HUD, timeline, inspect, tour recorder |
| `khufu.html`, `src/khufu/` | The Great Pyramid |
| `src/khufu/data.js` | Dimensions, course heights, rooms as volumes, sources |
| `src/khufu/monument.js` | Casing surfaces per course, cap, pyramidion, far hull |
| `src/khufu/rooms.js` | Room and passage linings, each room cut at the height it has reached and the tunnel at its face |
| `src/khufu/collision.js`, `walker.js` | Sparse column collision and first-person walking (which the tour can also drive) |
| `src/khufu/main.js` | Scene, X-ray, HUD, wiring of the timeline to the renderer |
| `src/khufu/timeline.js` | The worker client, timeline controls, milestones, historical clock |
| `src/khufu/statsPanel.js` | Statistics panel and blocks-per-day chart |
| `src/khufu/tour.js` | The guided tour: stops, camera moves, the walk inside and the captions |
| `src/khufu/working.js` | The course being laid, one instanced block per stone set, and how far each room has risen in it |
| `src/khufu/bubble.js` | The detail bubble: sleds, stones, articulated workers near the camera, simple figures farther out |
| `src/khufu/works.js` | The tunnel's working face, the tunnellers and the plugs |
| `src/khufu/sim/` | The 20-year event model: queue, resources, roads, planner, model, flood calendar and levy rotation |
| `src/khufu/sim/ramps/` | The ramp theories, and the square-spiral path the spiral and internal ramps share |
| `src/khufu/sim/gangs.js` | Each sled gang's trip from the model, the ramps as drawn, and where every person stands at any time |
| `src/khufu/sim/works.js` | The special works: the tunnel, the granite plugs and the order of every room |
| `src/khufu/sim/compare.js` | Each theory's throughput and ramp material, and every theory run in turn |
| `src/khufu/sim/view.js`, `worker.js` | What the page reads from the model at a time, and the worker that runs it |
| `scripts/` | Headless runs and checks of the Khufu model (`khufu:*` in `package.json`) |
| `tests/unit/`, `tests/e2e/` | Unit tests of the event model and the Playwright browser tests |
| `docs/` | The simulation notes and the test documentation |

## Recording videos

The small pyramid's tour renders frame by frame. With the dev server running, open the app and call `__record()` in the browser console. Frames are saved to `recording/frames`. Then encode them:

```bash
ffmpeg -framerate 30 -i recording/frames/f%05d.jpg -c:v libx264 -pix_fmt yuv420p -crf 20 media/pyramid-tour.mp4
```

The 512× GIF works the same way: call `__recordRun()` (by default 512×, 15 fps, the camera circling once), then encode:

```bash
ffmpeg -framerate 15 -i recording/frames/f%05d.jpg -vf "fps=10,scale=480:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=64[p];[b][p]paletteuse=dither=none:diff_mode=rectangle" media/build-512x.gif
```

## Deployment

Every push to `main` builds the site with Vite and publishes `dist/` to GitHub Pages (`.github/workflows/pages.yml`).

## License

[MIT](LICENSE)

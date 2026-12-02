# How the Khufu simulation works

The engineering notes behind `khufu.html`: the event model, the ramp theories, the detail bubble, the special works and the known limitations. The [README](../README.md) has the overview.

## The 20-year build as an event model

`src/khufu/sim/` simulates the logistics of the whole build without graphics. In the browser it runs in a Web Worker (`src/khufu/sim/worker.js`): the full build takes about 2.2 s there when the page opens, then the timeline asks the worker for the state at each time it shows. A seek restores the month's snapshot and replays at most a month of events, so any day is reached in about 10 ms (30 ms at worst), backward or forward.

```bash
npm run khufu:sim                                  # full build, report in the terminal (~2.5 s)
npm run khufu:sim -- --seed 7 --set haul.gangs=80  # other seeds and settings
npm run khufu:check                                # determinism, snapshot replay and calibration checks
npm run khufu:seek                                 # seek times and exactness, as the timeline seeks
npm run khufu:gangs                                # gang placement: continuity, queues, model match
npm run khufu:works                                # the special works: order, tunnelling, plugs
npm run khufu:theories                             # every ramp theory end to end, compared (~8 s)
```

- **Discrete events, not ticks.** Quarry faces cut blocks; sled gangs haul them along a road graph to a ramp; ramp lanes, loading bays, landings and harbour berths are first-come-first-served resources with queues; setting crews lay them. Boats bring the Tura casing, yearly convoys the Aswan granite, and heavy gangs take the granite and the roof beams up a whole ramp width at a time.
- **Courses are planned in sectors**, each with its own landing and crews, and blocks are set farthest-first from the landing. Room voids stay open, and the King's Chamber, relieving chambers, Grand Gallery and Queen's Chamber get their linings and roof beams as their courses pass.
- **Ramp theories** plug into `src/khufu/sim/ramps/` (`ramp.id` in `params.js`, `?ramp=` in the page):
  - **Straight ramps, then zigzags** (default). Up to 45 m a straight 1:8 ramp stands against each face. Above that the sleds climb those ramps, then switch back up the faces on 1:6 zigzags.
  - **Spiral.** Four 1:10 ledges, one from each corner, wind up round the faces outside the casing; the sleds turn round the arris at every corner (90 s).
  - **The top: one ramp.** Above 120 m (`ramp.topY`) the courses are narrower than about 42 m. One ramp is enough for the 21,000 blocks left (under 1 % of them), and four would crowd the shrinking faces: near the apex the flights are only a few metres long, and each 7 m ledge is built down to the face, so four zigzags (or four spiral ledges a lap apart) piled into blocks round the last courses. So only the south face's zigzag, or the spiral ledge from the south-west corner (`ramp.topRoute`), is raised to the apex (as drawn, the zigzags stop at a platform at about 115 m and the stones go on up a lifting stair: see **Ramps as drawn**). The other three stop at 120 m and stand there until the ramps come down. Every sector of the top courses is served from that one ramp head. A timeline milestone marks the change. It costs about 45 working days with the zigzags and about 12 with the spiral, as one lane now carries the top. The internal ramp is a single route already and is unchanged.
  - **Internal (Houdin).** The straight ramps up to 45 m, then a single 7 % ramp inside the masonry, 12 m in from the faces, entered by a passage at the foot of the west face; sleds are turned with levers in a notch at each corner (150 s). Its gangs are seen in X-ray.
  - The spiral and internal ramps are one fixed path each (`ramps/spiralPath.js`), and the model's ramp length and corners are those of the drawn path.
- **Time** is working time: days of 10 hours, years of 300 days of 12 months, four to a season. Every run with the same seed is identical, and the state is saved every simulated month so any day can be reached by restoring the month before it and replaying.
- **The flood calendar.** Akhet (the flood), Peret and Shemu. The flood frees farm labour, so the levies are largest then (all of them in Akhet, 60 % in Peret, 40 % in Shemu). High water shortens the boats' round trip from Tura (×0.8 in Akhet, ×1.25 in Shemu), and the Aswan granite convoy arrives on it.
- **Workforce rotation.** A core works all year: the setting crews, the Tura and heavy gangs, the boat crews, half the quarry crews and 64 % of the Giza sled gangs. The rest are levies who serve a month at a time: at the end of each month the group goes home as each crew finishes its job, and the next group arrives 5 hours later, sized by the season. A new crew whose sled is still out waits at the quarry and takes the sled over when the outgoing crew brings it back (with the 5-hour changeover every sled is already back). A levy gang off site is not drawn, and **Follow** moves on from one that goes home.
- **Calibration:** with the defaults (`src/khufu/sim/params.js`), 2,295,833 blocks take 20.01 years, 38.2 blocks an hour, against the 38.3 that 2.3 million blocks in 20 years of 300 ten-hour working days need. The number of quarry crews is the main knob (440 at full strength): quarrying limits the first 15 years, hauling up the zigzags the last few.

| Ramp theory | Years | Blocks per working day | Ramp material | Ramps near the top take |
| --- | --- | --- | --- | --- |
| Straight + zigzag | 20.01 | 382 | 1.63 million m³ | 20 sleds/h (one zigzag above 120 m) |
| Spiral | 19.77 | 387 | 0.16 million m³ | 40 sleds/h (one ledge above 120 m) |
| Internal | 26.29 | 291 | 1.59 million m³ (incl. its gallery, to fill) | 24 sleds/h |

With the same quarries, the spiral keeps up with the default and needs a tenth of the ramp material, but its ledges cover the corners and the casing. The internal ramp is one lane with a turn at every corner: once the straight ramps stop, it caps the build at 24 blocks an hour and adds six years.

## The detail bubble

The worker sends each gang's current trip with every reply, but only when it has changed. A trip is a few 3D paths (yard, road, ramp, landing and back) and a list of knots taken from the model's events (`src/khufu/sim/gangs.js`). Every frame the page places the sled, the stone and each member of the crew as a pure function of the trip and the time (`src/khufu/bubble.js`). So a gang stands in the same place however it is drawn, and crossing the edge of the bubble only changes how much detail it has.

- **Model times are kept:**
  - The time a gang reaches each place where it waits or arrives comes from the model: the ramp foot, the top of the ramp (straight, zigzag or ledge) and the landing.
  - The time in between is shared out over the drawn stretches by length and slope.
  - Where the drawn way is longer than the model's (a course-0 ramp has no length in the model; the zigzag ends at its corner, not at the model's head), a gang may reach the top a little early, or the landing a little late, at no more than 30% above the model's speed. It still finishes unloading at the model's time.
  - The yards are not in the model: a gang walks from its spot to the gate in the last part of its loading time, and leaves the gate at the model's time.
- **Queues:**
  - Gangs queue one gang length apart at the ramp foot, the zigzag entry and each landing berth, and move up as the gang ahead leaves (at the foot, once it has cleared the foot).
  - Gangs climb in the ramp lane the model gave them, keep left on the single-lane zigzag (so one coming down passes one going up), and use two berths side by side at each landing.
- **Ramps as drawn:**
  - The straight ramps are raised in 2 cm lifts as each course is laid, so gangs on them never jump a course height. Their sides are 1:1 down to the ground.
  - Where a ramp (or a ledge) arrives, the outer ring of the course being laid is left open until the course is done, as if those stones were set last behind the ramp: the model sets each sector's stones farthest first, so they would otherwise stand across the way up.
  - The internal ramp is a gallery with 3 m of masonry over it, but its last stretch, where it comes up to the course being laid, is drawn as a trench open to the sky: the top of the built courses is cut there, its walls go down to the ramp's floor, and the stones of the course being laid are left out over it (`rampTrench` in `sim/view.js`), so gangs on it are drawn in the open.
  - The zigzag is one fixed ledge per face, up to its top platform at about 115 m (see below). Each switchback is a short stop (30 s at most); the rest of the model's turning time is spent climbing more slowly. The model lets the next gang on a turning time behind, so a gang standing the whole of it at a corner would have the next one walk into it.
  - Each switchback is a flat landing two ledges wide (`zigPlan` in `gangs.js`). A flight leaves it against the face and moves out by up to its 7 m width as it climbs, to come in beside the next flight at the switchback above. So the flight above never stands over the ledge of the one below, where gangs walk, and gangs turn about on the landing. Each landing stays inside its face, clear of the arris, so the flights shorten as the face narrows and none reaches round a corner. The model's times are unchanged: it climbs the same height at the same grade.
  - **The top 30 m: levered up a stair.** Above about 115 m the face is too narrow for a 7 m zigzag: a flight could only climb clear of the one below by standing over that ledge with nothing under it, which a rubble ramp cannot do. So the zigzag stops at its last switchback there and ends in a flat platform along the face, built down to the face like the rest (`zigPlan`, `TOP_*` in `gangs.js`). It runs from the switchback across the middle of the face to 1 m past the lifting stair, about 20 m. It is about 5.4 m deep: any deeper and it would stand over the ledge of the flight coming up beside it. The sled gangs of the courses above stop on it at two berths, one behind the other, both short of the stair: the nearer 1.6 m from the stair's side, the other 12 m behind it. The lifting stair goes up the middle of the face from the platform to the apex, so it stays on the face as the face narrows. It is a strip of rubble steps 4 m wide, a step to each course, raised with the courses (`liftSteps`). As Herodotus describes it, crews lever each stone up it a step at a time: raised a course height, then levered in onto the next tread against the riser above (`liftPath`). Then it goes up onto the course and over to its stock spot, all within the gang's unloading time. Lever crews of four stand on every third step (`liftCrews`). The capstone goes up the same way while its gang waits on the platform, and the tour's capstone stop follows it. It is about 1 % of the stone. Each step's tread is only a course's setback deep (about 0.55 m) as the stair keeps to the face, so a stone overhangs the step below on its levers and packing. In the top three steps, under the capstone, the face is narrower than the stair's 4 m, and the stair's sides overhang it by 0.1 to 0.9 m. The model's times are unchanged: the gangs are drawn walking this shorter way in them.
  - Once the straight ramps stop at the zigzags, the flat landing at the head of each is as deep as a zigzag ledge is wide (7 m, against 3.5 m below), so the first flight starts on it and not over the ramp's slope, where gangs walk.
  - A next-course stone that a crew takes off a pile farther in than the model's own is levered at about 1.5 m/s on average (its moving time made long enough for that, up to all but the last second of its setting time, taken from its fitting).
  - Off the zigzag a gang steps straight in onto the course before walking to its landing: along the ledge, the zigzag is already being raised for the next course, and while the course is being laid the ledge keeps out of it.
- **Nobody walks through anything** (`npm run khufu:gangs`, section 5):
  - Each man stands on the ground where he is (the plateau, a ramp's sides, the quay), not at the height of the middle of the way.
  - On the course being laid people stand on the stones already set, and step down where none is yet (over 0.6 m at each stone's edge). The page builds that surface from the counts it draws the stones from (`courseSurface`).
  - On the course a gang keeps its own width from the edge, and the two berths of a landing by the edge move over so both gangs stand on the course.
  - At the landing the front ranks do not walk on into the sector's stones (or off the edge): they peel off to either side and stand back beside the sled.
  - The yards have an avenue out from the gate and a cross-aisle in front of each row, and a spot is entered from behind, so no gang walks through another parked there.
  - A queue longer than the way behind it (for the single zigzag above the top, up to about 100 gangs) cannot reach back past where a gang already stood: the gangs it holds there wait in a holding area beside the road, six across and as many rows back as it takes, and move up as the queue does.
  - The model lets a faster gang catch up with a slower one. Where two in the same lane would come within a gang's length (on the road, in a yard's avenue, up a straight ramp or on the way home), the one that came along later steps out to an overtaking line 5.8 m left of the middle while they are side by side. The times come from the model, so a gang's trip only learns of gangs ahead of it.
- **Stones never jump** (`npm run khufu:gangs`, section 6). A gang levers its stone off onto the stock spot just ahead of its landing. Stones not taken at once lie in two piles beyond it, two layers high (where the landing is along the edge of the course, both piles on the side away from the edge). A setting crew takes the one on top and levers it across the bed to its place, in the model's own time for that (the share of the setting time that is the moving), then fits it there until the model sets it. The crews are drawn: four men to a stone, two on levers behind it and one pushing at each side as they move it (onto its pile too, from the stock spot), then two levering it into its joint, one kneeling to dress its bed and one standing by (`settersAt` in `gangs.js`). The model has the crews but not their men. The model records when each stone was delivered and claimed, for drawing only: no event reads it, and it is not in the hash (`gPile`, `tPile`, `work` in `model.js`; `stonesView` in `sim/view.js`; `stonesAt` in `gangs.js`, drawn by `WorkingCourse.frame`).
  - The cells where a ramp arrives stay open until the course is finished. So a stone for one of them is not levered into the opening. It goes to a cell beside it, as far out from the opening's edge as its own cell is in from it: along the course's edge at a ramp's head, or across the trench of the internal ramp (`stagingCell` in `gangs.js`). It lies there, on the stone set under it if there is one, until the course is finished. It then becomes part of the finished course with the rest, the one moment a stone moves farther than a step (up to the opening's width, 18 m for a straight ramp). The landing piles grow round the openings too.
- **The zigzag as drawn:** each flight, landing, the top platform and each step of the lifting stair is built down to what is under it, the face or the piece below, all the way: nothing stands on nothing (`zigFloorAt`).
- **Stones for the next course:** they mostly arrive before it opens (its casing stones from early in the course below), while the course below is still being laid. The model records, for drawing only, which stones of the course below were in place as each one came (`below`, `gPileB`, `tPileB` in `model.js`). A pile column is begun only on stones in place then, and stacked up to 4 high where there is no such place free. Failing that, it is begun on the bed of the course below and lifted onto its stones as the first one is levered in under it (`pileSlots` in `gangs.js`, `stonesView`). A gang unloads such a stone onto the bed, too, where the course below is not laid at its stock spot.
- **The access stair** to the entrance is not historical (the casing was smooth). It is built after the capstone, once the ramps are down, in 18 layers at the pyramid's course heights over about 14 working days, and the timeline runs on until it is finished. Each layer is laid from the face outward, row by row, and is drawn and walked on as far as it is laid. Its crew is drawn too: five pairs of men carry its 4,986 small blocks (about 70–140 kg) one at a time, slung under a pole on their shoulders. They go from a stockpile north of its foot, up its east side, set each block in its place, and come back down the west side. The stair is 2.1 m wide and climbs at 35°, too narrow and steep for a sled gang. The stockpile appears when the ramps come down.

```bash
npm run khufu:gangs   # continuity (nobody moves faster than a run between 1 s steps), model match, overlap, nobody walks through anything
```

With the bubble full (74 gangs, 1,480 articulated workers), a frame takes 11 ms (p95 16 ms), 3.2 ms of it placing the gangs. That is at 2048×1536 on an Apple M3, measured with the GPU synced (`__khufu.benchFrames()`).

## The special works

Each room is built in its own order, and can be watched while it is built (`src/khufu/sim/works.js`, `src/khufu/works.js`):

- **The rooms rise with their stones.** In the course being laid, each room's walls are cut at the share of its stones in that course already set. So the Queen's Chamber, the Grand Gallery's seven corbelled courses, the antechamber, the King's Chamber, the relieving chambers and both pairs of shafts rise stone by stone, not a course at a time.
- **Roof beams are levered across their openings.** A heavy gang brings each beam in along its own axis and stops with the sled clear of the opening. Its levermen then work the beam forward off the deck until it lies on both walls, and ease it onto its bearings. The beam is the span plus 0.5 m of bearing at each end.
  - The King's Chamber gets its granite beams this way, and so do the five relieving chambers above it (the top one with its gable), the Queen's Chamber and the Grand Gallery's roof.
  - A chamber stays open from above until its beams are on.
- **The tunnel into the bedrock.** From the first day, a crew cuts the descending passage down from where it enters the rock, then the horizontal passage, the subterranean chamber and the blind passage south of it.
  - In X-ray or walking you see the rock face, diggers crouched at it and spoil carriers going up and down the cut, each bent as low as the roof over him makes him (double in the 0.91 m horizontal passage and the 0.75 m blind passage).
  - The work stops, with the chamber unfinished as it is at Giza, on the day the course where the ascending passage begins is opened (day 504).
  - That gives about 0.25 m of passage and nearly 3 m³ of chamber a working day.
- **The granite plugs.** Three plugs are lowered into the foot of the Grand Gallery once its lower walls stand around them (day 2,687), before it is roofed over them. They rest on the floor of its central channel.
  - At the end of the build they are slid down into the ascending passage, the lowest first, until they fill its lower end. At Giza this happened after the burial, which is later than the timeline goes.
  - The plugs are not drawn while walking, so the ascending passage can still be walked.
- **Milestones** mark the subterranean chamber left unfinished, the plugs lowered in, relieving chambers 1–4 roofed and the passage plugged, as well as the rooms already marked.
- **The event model is unchanged by them** (its hash is `9b89b2cc698ebefb`). The rooms in the masonry were already built by it: their linings and beams are stones of the courses they pass through. The tunnel and the plugs are a schedule worked out from the finished run, and what is added for drawing (where a beam's gang stands and its place) stays out of the model's state.

```bash
npm run khufu:works   # room order, tunnelling rate, plugs in place, tunnellers in the cut, continuity, the access stair's layers and its crew
```

`npm run khufu:gangs` also checks every roof beam it finds being set: it ends exactly on its place across its opening, and the sled stands on the course. A King's Chamber beam is played through its arrival, its levering and the gang turning back.

## Known limitations

- A stone of the next course lying on the bed of the course being laid is lifted onto the stone levered in under it while that stone moves in: for a moment the two are drawn through each other.
- A gang stepping in off the top of a zigzag beside a switchback crosses the foot of the next flight there, 0.5–0.7 m deep (3 people over 240 moments).
- In the small pyramid (`index.html`), a few workers walking down the edge of a ramp stand up to 0.4 m off its side slope.
- Two gangs can still cross where a yard's aisle meets its avenue, or reach a ramp head side by side, at the same moment: about 40 pairs of people of two gangs closer than 0.4 m over 60 moments of the build (157,000 people placed).
- The spiral and the internal ramp have one lane for every gang. At its foot the queue keeps a place one gang length back while the gang ahead is still on its way there, so a gang can stand in the back of the one ahead for a moment: about 126 (spiral) and 153 (internal) such pairs over the same 60 moments. On the internal ramp, gangs coming down meet gangs going up in its 3 m gallery.
- A queue for the zigzag longer than the straight ramp below it (up to about 50 gangs in Akhet of the last years) piles up at the foot of the straight ramp instead of reaching back down the road. A queue for a single ramp lane reaching back past the yard keeps the gangs in their spots.

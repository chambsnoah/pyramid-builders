// Checks for the detail bubble (Phase 4 "done when": zooming onto any working ramp shows
// correct, continuous animation that matches the event model). Uses the same seeker(),
// gangTracker() and figures() as the worker and the page.
//   npm run khufu:gangs                   exits non-zero if a check fails
//   npm run khufu:gangs -- --ramp spiral  the same checks for another ramp theory
//
// 1. Continuity: plays short windows second by second, as the page does (a seek per step,
//    keeping each gang's latest trip), and checks that no sled, stone or crew member moves
//    faster than a man can walk between two steps: early, middle, late, across a month
//    boundary (the seeker restores a snapshot there), across a course completion, on the
//    zigzag and across the capstone set at the very end.
// 2. Late trips: the page draws with the trips of its last reply, a frame or more old. A trip
//    read at t1 must give the same pose at t2 > t1 as the trip read at t2, up to its last knot.
// 3. Model match: at the model's own event times the sled is where the model says: at the
//    ramp foot when the model lets it into the lane (or a gang length behind, when another
//    gang entered just before), on the landing (or by the heavy stone's place) while it
//    unloads, passing the top of a straight ramp close to the model's time; and what each
//    gang is doing agrees with its task in the model. Also reported: how often two working
//    gangs are drawn on top of each other.
// 4. The special works: roof beams levered across their openings.
// 5. Nobody walks through anything: at 60 moments over the build, every person of every gang
//    placed as the page places them (on the course being laid as it is drawn), and counted:
//    people of two gangs in the same spot, people inside another gang's sled, people inside
//    the stones already set (as drawn at that moment: not one still on its way, but the
//    granite lining), and people standing in the air or in the ground; and stones lying on
//    nothing (by their place in their pile), those for the next course too. Then, at 240 moments from the first course
//    the zigzags serve to the top, nobody climbing a zigzag is inside the fill of a flight
//    or a switchback landing as drawn (each built down to the face or the piece under it).
// 6. Stones never jump: played second by second, every stone is matched one to one with one a
//    second before (or a block just set), across a course's completion too, when the stones
//    still lying beside its ramp openings go into the finished course; no stone is moved into
//    a cell left open where a ramp arrives; and a stone starts being unloaded where it was on
//    the sled.
import { runFull, DAY, MONTH, YEAR, T, NT, TASK, HEAVY, tagOf } from '../src/khufu/sim/index.js';
import * as View from '../src/khufu/sim/view.js';
import { COURSES, halfWidthAt } from '../src/khufu/data.js';
import * as Gangs from '../src/khufu/sim/gangs.js';
import { HV } from '../src/khufu/sim/planner.js';
const { gangTracker, gangTrips, figures, crewSpec, tokenAt, tripHorizon, capBack, rampScene, terrainY, ACT, ACT_NAME, SLED, FIG, KN } = Gangs;

let failed = 0;
const check = (ok, msg) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${msg}`); if (!ok) failed++; };
const t0 = performance.now();
const ri = process.argv.indexOf('--ramp'), rampId = ri > 0 ? process.argv[ri + 1] : null;
const run = runFull(rampId ? { seed: 1, ramp: { id: rampId } } : { seed: 1 });
console.log(`ramp theory: ${run.sim.ctx.theory.name}`);
const end = run.sim.t, S0 = run.sim.state;
console.log(`full run ${((performance.now() - t0) / 1000).toFixed(2)} s, ends day ${Math.floor(end / DAY)}, hash ${run.sim.hash()}`);
const at = View.seeker(run);

const size = (trip) => SLED + crewSpec(trip.kind, trip.crew).n * FIG;
// m/s: a run, faster than anyone in a gang moves. Hauling is 0.55, walking back 1.1 (up to
// 1.4 where the drawn way is longer than the model's, as on the zigzag), regrouping 1.2, and
// a man on the outside of a hairpin turns about twice as fast as the sled for a moment. The
// discontinuities this check has caught were all above 4.5 m/s.
const VMAX = 3.5;

// ---- 1. continuity --------------------------------------------------------------------
function play(name, from, seconds, dt = 1) {
  const tr = gangTracker(), trips = new Map();
  let prev = null, worst = { v: 0 }, nan = 0, sent = 0, steps = 0, people = 0;
  const stale = { n: 0, worst: 0 };
  const cur = new Map(), old = new Map();
  for (let t = from; t <= from + seconds + 1e-9; t += dt) {
    const sim = at.seekTo(t);
    const u = tr.update(sim);
    // (the course being laid as the page draws it: people stand on its stones)
    const surf = View.courseSurfaceOf ? View.courseSurfaceOf(sim) : null;
    sent += u.trips.length;
    const before = new Map(trips);
    for (const trip of u.trips) trips.set(trip.g, trip);
    // 2. the trip from the previous reply, evaluated now, agrees with the new one
    for (const trip of u.trips) {
      const o = before.get(trip.g);
      if (!o || t > tripHorizon(o) || o.sig.split('|')[1] !== trip.sig.split('|')[1]) continue; // a new trip, or past what the old one knew
      const a = new Float32Array(size(o)), b = new Float32Array(size(trip));
      figures(o, t, a, 0, surf); figures(trip, t, b, 0, surf);
      if (a.length !== b.length) continue;
      let d = 0;
      for (let i = 0; i < a.length; i = i ? i + FIG : SLED) d = Math.max(d, Math.hypot(a[i] - b[i], a[i + 1] - b[i + 1], a[i + 2] - b[i + 2]));
      stale.n++; if (d > stale.worst) { stale.worst = d; stale.at = `gang ${trip.g} day ${(t / DAY).toFixed(4)}`; }
    }
    for (const [g, trip] of trips) {
      const buf = cur.get(g) || new Float32Array(size(trip));
      if (buf.length !== size(trip)) { cur.set(g, new Float32Array(size(trip))); continue; }
      const tok = figures(trip, t, buf, 0, surf);
      cur.set(g, buf);
      const p = old.get(g);
      const n = (buf.length - SLED) / FIG;
      if (prev !== null && p && p.length === buf.length) {
        // the sled, the stone and each person
        const pts = [[0, 'sled'], [5, 'stone'], ...Array.from({ length: n }, (_, j) => [SLED + j * FIG, `man ${j}`])];
        for (const [o, who] of pts) {
          if (o === 5 && (!buf[8] || !p[8])) continue; // the stone appears or is set down
          const d = Math.hypot(buf[o] - p[o], buf[o + 1] - p[o + 1], buf[o + 2] - p[o + 2]);
          if (!Number.isFinite(d)) { nan++; continue; }
          const v = d / dt;
          if (v > worst.v) worst = { v, g, who, t, act: ACT_NAME[tok.act], d };
        }
      }
      people += n;
      old.set(g, Float32Array.from(buf));
    }
    prev = t; steps++;
  }
  const w = worst.v ? `${worst.v.toFixed(2)} m/s (gang ${worst.g}, ${worst.who}, ${worst.act}, day ${(worst.t / DAY).toFixed(3)})` : '0';
  console.log(`  ${name.padEnd(34)} ${steps} steps of ${dt} s, ${trips.size} gangs, ${Math.round(people / steps)} people, ${sent} trips sent; fastest ${w}; late trips: ${stale.n} compared, worst ${stale.worst.toFixed(3)} m${stale.worst > 0.05 ? ` (${stale.at})` : ''}`);
  const G = run.sim.state.gang.kind.length;
  check(trips.size === G && people > 0, `${name}: the tracker delivers all ${G} gangs (${trips.size})`);
  check(nan === 0, `${name}: no NaN`);
  check(worst.v <= VMAX, `${name}: nobody moves faster than ${VMAX} m/s between steps`);
  // (only meaningful at fine steps: news about a gang ahead in a queue reaches the others at
  // the next step, so with 20 s steps a queue moves up to 20 s late)
  if (dt <= 1) check(stale.worst < 0.05, `${name}: a trip read a step late gives the same places`);
  return worst;
}

const course = (n) => S0.courseDone[n];
const sw = run.sim.ctx.theory.switchY;
const zigCourse = Number.isFinite(sw) ? COURSES.findIndex((c) => c.y0 > sw + 5) : -1;
const above = { 'straight-zigzag': 'the zigzag', spiral: 'the spiral', internal: 'the internal ramp' }[run.sim.ctx.theory.id] || 'the upper ramp';
const windows = [
  ['early: day 20, 08:00', 19 * DAY + 2 * 3600, 900],
  ['middle: year 10', 10 * YEAR + 4 * 3600, 900],
  ['late: year 19.5', 19.5 * YEAR + 4 * 3600, 900],
  ['across a month boundary (year 4)', 4 * YEAR + 3 * MONTH - 300, 600],
  ['across course 20 complete', course(19) - 300, 600],
  ['across course 120 complete', course(119) - 300, 600],
  ['a levy group arriving (year 4, month 4)', 4 * YEAR + 3 * MONTH + run.sim.P.rotation.changeoverHours * 3600 - 300, 600],
  ['high up: course 150', S0.courseOpen[149] + DAY + 3600, 900],
];
if (zigCourse > 0) windows.push([`on ${above} (course ${zigCourse + 1})`, S0.courseOpen[zigCourse] + 2 * DAY + 3600, 1200]);
for (const [name, t, len] of windows) play(name, t, len);
// the capstone set: the build is done, and the capstone gang, still on the top, gets a new
// trip for its walk home; it must start where the last one left it. (Quarter-second steps,
// ending exactly on the end: a jump of a couple of metres is under VMAX at 1 s steps.)
play('across the capstone set (the end)', end - 120, 120, 0.25);
// a coarser pass over a whole working day, as at 1 min/s
play('a whole day in 20 s steps (year 7)', 7 * YEAR + 30 * DAY, DAY, 20);

// ---- 3. model match ---------------------------------------------------------------------
const roofBeams = { n: 0, bad: 0, worst: 0 }; // filled by sections 3 and 4
{
  const P = run.sim.P;
  let n = 0, worst = 0, worstAt = '', bad = 0, acts = 0, actBad = 0;
  const headErr = [];
  let close = 0, pairs = 0, moving = 0;
  const beams = { n: 0, bad: 0, worst: 0 };
  const buf = new Float32Array(SLED + 200 * FIG);
  for (let k = 0; k < 60; k++) {
    const t = (0.3 + k * 0.33) * YEAR + (k % 10) * 3600;
    if (t >= end) break;
    const sim = at.seekTo(t), G = sim.state.gang;
    const trips = gangTrips(sim);
    // sleds closer than 1.5 m to another gang's (both out of the yards): the model lets a
    // faster gang catch up with a slower one in the same lane, so some overlap is expected
    const at3 = [];
    for (const trip of trips) { const tk = figures(trip, t, buf); if (tk.act !== ACT.IDLE) at3.push([buf[0], buf[1], buf[2]]); }
    for (let i = 0; i < at3.length; i++) for (let j = i + 1; j < at3.length; j++) { pairs++; if (Math.hypot(at3[i][0] - at3[j][0], at3[i][1] - at3[j][1], at3[i][2] - at3[j][2]) < 1.5) close++; }
    moving += at3.length;
    for (const trip of trips) {
      const g = trip.g, tb = g * NT, task = G.task[g];
      // what the gang is doing now agrees with the model
      const tok = tokenAt(trip, t);
      acts++;
      const okAct = task === TASK.WAITING || task === TASK.AWAY ? tok.act === ACT.IDLE
        : task === TASK.RETURNING ? tok.act === ACT.RETURN || (tok.act === ACT.IDLE && t >= G.t[tb + T.HOME] - 1e-6) || tok.act === ACT.UNLOAD || tok.act === ACT.SET
        : tok.act !== ACT.IDLE && tok.act !== ACT.RETURN || t < G.t[tb + T.START] || t >= G.t[tb + T.DONE];
      if (!okAct) { actBad++; if (actBad < 4) console.log(`    gang ${g} task ${task} shows ${ACT_NAME[tok.act]} at day ${(t / DAY).toFixed(2)}`); }
      if (task === TASK.WAITING || G.course[g] < 0 || G.t[tb + T.FOOT] > t) continue;
      const plan = sim.ctx.plans.get(G.course[g]) || sim.plan(G.course[g]);
      const rt = plan.layout.routes[G.route[g]];
      const heavy = trip.kind === HEAVY;
      const tol = trip.lane + 0.3;
      // at the foot when the model has it there; on the landing (or by the heavy stone's
      // place) halfway through unloading or setting
      // (a gang waiting in a queue at the foot is held back by the gangs ahead: check it when
      // the model lets it into the lane, allowing for one that entered just before)
      const mid = (G.t[tb + T.UNLOAD] + G.t[tb + T.DONE]) / 2;
      const climb = G.t[tb + T.CLIMB], cap = (trip.caps || []).find((cp) => cp.s === trip.caps[0]?.s && cp.t1 === climb);
      const targets = [[climb, rt.foot, 'foot', cap ? capBack(cap, climb) : 0]];
      // (above the zigzag's top the gang stops at its berth on the top platform, and the stone
      // goes on up the lifting stair: the end of its way out)
      const way = trip.lift && trip.paths[1], platform = way && [way[way.length - 3], way[way.length - 1]];
      // (a berth by the edge of the course is moved over, so that both gangs stand on it)
      if (platform) targets.push([mid, platform, heavy ? 'top platform (capstone)' : 'top platform', 0]);
      else if (!heavy) targets.push([mid, plan.sectors[G.sector[g]].landing, 'landing', Math.max(2.4, Math.abs(trip.berth?.[0] ?? 0))]);
      else {
        // by the stone's place, or for a roof beam clear of its opening (it.stand); and the beam
        // lies on its walls, at its place and heading, as the setting ends
        const it = plan.heavy[G.sector[g]];
        targets.push([mid, it.stand || [it.x, it.z], it.stand ? 'beam stand' : 'stone place', 0]);
        const done = G.t[tb + T.DONE];
        if (trip.place && done - 1 <= t && done - 1 <= tripHorizon(trip)) {
          figures(trip, done - 1, buf);
          const pl = trip.place, d = Math.hypot(buf[5] - pl[0], buf[6] - pl[1], buf[7] - pl[2]);
          const turn = Math.abs(Math.sin(buf[9] - pl[3]));
          beams.n++; beams.worst = Math.max(beams.worst, d, turn);
          if (d > 0.02 || turn > 0.02) { beams.bad++; if (beams.bad < 4) console.log(`    gang ${g}: beam ${d.toFixed(3)} m from its place, heading off by ${turn.toFixed(3)}`); }
        }
      }
      for (const [tk, p, what, extra] of targets) {
        if (!p || !(tk <= t + 1e-6) || tk > tripHorizon(trip)) continue;
        figures(trip, tk, buf);
        const d = Math.hypot(buf[0] - p[0], buf[2] - p[1]);
        n++;
        if (d > worst) { worst = d; worstAt = `gang ${g} at the ${what}, day ${(tk / DAY).toFixed(2)}`; }
        if (d > tol + extra) { bad++; if (bad < 4) console.log(`    gang ${g} ${d.toFixed(2)} m from the ${what} (allowed ${(tol + extra).toFixed(2)})`); }
      }
      // the top of a straight ramp: the drawn ramp is not the model's to the metre, so the
      // sled passes the head a little before or after the model's time; how much, as a share
      // of the time from the foot to the landing
      if (rt.segs.length === 1 && rt.segs[0].kind === 'straight' && G.t[tb + T.LAND] <= t && G.t[tb + T.LAND] <= tripHorizon(trip)) {
        const a = G.t[tb + T.CLIMB], b = G.t[tb + T.LAND];
        let lo = a, hi = b;
        for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; figures(trip, m, buf); if (Math.max(Math.abs(buf[0]), Math.abs(buf[2])) > Math.max(Math.abs(rt.head[0]), Math.abs(rt.head[1])) + 0.01) lo = m; else hi = m; }
        if (b > a + 1) headErr.push(Math.abs(lo - G.t[tb + T.TOP]) / (b - a));
      }
    }
  }
  console.log(`  ${n} event times checked over the build; sled farthest ${worst.toFixed(2)} m from the model's point (${worstAt}; lanes are 1.4 and 3.6 m off the centre line, berths 2.4 m to either side, plus a gang length behind another)`);
  check(n > 100 && bad === 0, 'the sled is at the ramp foot and on the landing at the model\'s times');
  // (the roof beams are only set in a few courses, so these come from section 4 below as well)
  roofBeams.n += beams.n; roofBeams.bad += beams.bad; roofBeams.worst = Math.max(roofBeams.worst, beams.worst);
  console.log(`  overlap: ${close} pairs of working gangs with sleds under 1.5 m apart, at 60 moments with ${moving} working gangs in all`);
  headErr.sort((a, b) => a - b);
  const med = headErr[headErr.length >> 1] ?? 0, max = headErr.at(-1) ?? 0;
  console.log(`  top of the straight ramp: ${headErr.length} climbs, the sled passes the head ${(med * 100).toFixed(1)} % (median), ${(max * 100).toFixed(1)} % (worst) of the climb off the model's time`);
  if (run.sim.ctx.theory.switchY > 0) check(headErr.length > 50 && med < 0.05, 'the sled reaches the top of the straight ramp close to the model\'s time');
  check(actBad === 0, `what each gang does agrees with its task in the model (${acts} checked)`);
  void P; void KN;
}

// ---- 4. the special works: roof beams levered across their openings --------------------
// For each course that is roofed with beams (Queen's Chamber, Grand Gallery, King's Chamber,
// the five relieving chambers), find the heavy gangs setting a beam, check that the beam
// ends on its place across the opening, and play the arrival, the levering and the end of
// one setting for continuity.
{
  const roofCourses = [];
  let kingRoof = -1;
  for (let c = 0; c < COURSES.length - 1; c++) {
    const p = run.sim.plan(c);
    if (p.heavy.some((h) => h.kind === 'roof')) roofCourses.push(c);
    if (p.heavy.some((h) => h.kind === 'roof' && h.elem === tagOf('king'))) kingRoof = c;
    run.sim.ctx.plans.delete(c);
  }
  let played = 0;
  for (const c of roofCourses) {
    const t0 = S0.courseOpen[c], t1 = S0.courseDone[c];
    let seen = 0;
    for (let t = t0; t <= t1 && seen < 3; t += 1800) {
      const sim = at.seekTo(t), G = sim.state.gang;
      for (const trip of gangTrips(sim)) {
        const g = trip.g, tb = g * NT;
        if (!trip.place || G.course[g] !== c) continue;
        const un = G.t[tb + T.UNLOAD], done = G.t[tb + T.DONE];
        // (the times of a trip still on its way out are those of the gang's previous trip)
        if (!(G.t[tb + T.FOOT] <= t && un <= t && done - 1 <= tripHorizon(trip))) continue;
        const buf = new Float32Array(size(trip));
        figures(trip, done - 1, buf);
        const pl = trip.place, d = Math.hypot(buf[5] - pl[0], buf[6] - pl[1], buf[7] - pl[2]), turn = Math.abs(Math.sin(buf[9] - pl[3]));
        figures(trip, un, buf);
        const sledOff = Math.max(Math.abs(buf[0]), Math.abs(buf[2])) <= halfWidthAt(COURSES[c].y0); // the sled stands on the course
        roofBeams.n++; roofBeams.worst = Math.max(roofBeams.worst, d, turn);
        if (d > 0.02 || turn > 0.02 || !sledOff) { roofBeams.bad++; console.log(`    course ${c + 1} gang ${g}: beam ${d.toFixed(3)} m from its place, heading off ${turn.toFixed(3)}, sled on the course ${sledOff}`); }
        seen++;
        if (!played && c === kingRoof) {
          played++;
          play(`King's Chamber beam: arrival (course ${c + 1})`, un - 900, 1200, 5);
          play(`King's Chamber beam: levered across`, (un + done) / 2 - 300, 600, 5);
          play(`King's Chamber beam: set, gang turns back`, done - 600, 1200, 5);
        }
      }
    }
  }
  console.log(`  roof beams: ${roofCourses.length} courses with beams (${roofCourses.map((c) => c + 1).join(', ')}); ${roofBeams.n} beam settings checked, worst ${roofBeams.worst.toFixed(4)} m / heading`);
  check(roofBeams.n >= 20 && roofBeams.bad === 0, 'every roof beam checked ends on its place across its opening, from a sled standing on the course');
  check(played > 0, 'a King\'s Chamber beam setting was played for continuity');
}

// ---- 5. nobody walks through anything ---------------------------------------------------
// People are 0.4 m across: two of different gangs closer than that (and at the same height)
// are drawn through each other. A sled is its stone's size plus 0.3 m. The ground is the
// plateau, the straight ramps and the finished courses (terrainY), and on the course being
// laid the top of each stone already set (a step's 0.6 m from its edge either way allowed).
{
  const surfOf = (sim) => (View.courseSurfaceOf ? View.courseSurfaceOf(sim) : null);
  const open = Gangs.rampOpening || (() => false); // (stones left out where a ramp arrives)
  const n = { people: 0, pairs: 0, sled: 0, stone: 0, air: 0, under: 0, corner: 0, sledAir: 0, lying: 0, stoneAir: 0, nextAir: 0, nextUnder: 0 };
  const eg = {};
  const note = (k, msg) => { n[k]++; if (!eg[k]) eg[k] = msg; };
  const buf = new Float32Array(SLED + 200 * FIG);
  for (let k = 0; k < 60; k++) {
    const t = (0.3 + k * 0.325) * YEAR + (k % 10) * 3600;
    if (t >= end) break;
    const sim = at.seekTo(t), R = rampScene(sim), surf = surfOf(sim), day = (t / DAY).toFixed(2);
    // the stones of the course being laid, as drawn at t: those claimed, but not one still on
    // its way to its place (a claim is made as the stone is taken, before it arrives), nor
    // where a ramp arrives; and the granite lining set (not the roof beams, which lie across
    // their openings)
    const vs = View.viewState(sim);
    let L = null, set = null;
    if (vs.course) {
      L = View.courseLayout(sim, vs.course.ci); set = new Uint8Array(L.n * L.n);
      const away = new Set(vs.course.work.filter((w) => w[3] > t).map((w) => `${w[0]}:${w[1]}:${w[2]}`));
      for (let s = 0; s < L.sectors; s++) for (const [kind, o, c] of [[0, L.off[2 * s], vs.course.gClaim[s]], [1, L.off[2 * s + 1], vs.course.tClaim[s]]]) for (let j = 0; j < c; j++) if (!open(L, L.cells[o + j]) && !away.has(`${s}:${kind}:${j}`)) set[L.cells[o + j]] = 1;
      vs.course.heavyState.forEach((st, j) => {
        const H = L.heavy, b = j * HV;
        if (st !== 2 || H[b + 6] === 1) return;
        const i = Math.floor((H[b] + L.hw) / L.cell), q = Math.floor((H[b + 1] + L.hw) / L.cell);
        if (i >= 0 && q >= 0 && i < L.n && q < L.n) set[q * L.n + i] = 1;
      });
    }
    const cellAt = (x, z) => { const i = Math.floor((x + L.hw) / L.cell), q = Math.floor((z + L.hw) / L.cell); return i >= 0 && q >= 0 && i < L.n && q < L.n ? [i, q] : null; };
    // how far (x, z) is inside cell [i, q] (negative: outside)
    const inside = ([i, q], x, z) => Math.min(x + L.hw - i * L.cell, (i + 1) * L.cell - x - L.hw, z + L.hw - q * L.cell, (q + 1) * L.cell - z - L.hw);
    const P = [], sleds = [];
    // what stands under (x, z): the ground, a ramp, the finished courses, a stone set
    // (within a step's 0.6 m of a stone set, its top: people and sleds step up onto it there)
    const support = (x, z) => {
      let y = terrainY(R, x, z);
      const c = L && cellAt(x, z);
      if (c) for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
        const cc = [c[0] + a, c[1] + b];
        if (cc[0] >= 0 && cc[1] >= 0 && cc[0] < L.n && cc[1] < L.n && set[cc[1] * L.n + cc[0]] && inside(cc, x, z) > -0.6) y = Math.max(y, L.y0 + L.h);
      }
      return y;
    };
    for (const trip of gangTrips(sim)) {
      if (trip.away) continue;
      const tok = figures(trip, t, buf, 0, surf), m = crewSpec(trip.kind, trip.crew).n, act = ACT_NAME[tok.act];
      sleds.push({ g: trip.g, x: buf[0], y: buf[1], z: buf[2], yaw: buf[3], L: trip.load });
      // a sled off a ledge stands on what is under it
      const onLedge = (trip.narrow || []).some(([p, a, e]) => p === tok.pa && tok.s > a - 25 && tok.s < e + 25);
      if (!onLedge && !tok.blend) { const sy = support(buf[0], buf[2]); if (buf[1] > sy + 0.15) note('sledAir', `gang ${trip.g}'s sled (${act}) ${(buf[1] - sy).toFixed(2)} m in the air at day ${day}`); }
      // (on a ledge, the zigzag or a theory's, nobody stands on the ground: the internal ramp runs
      // inside the masonry)
      const ledge = (trip.narrow || []).some(([p, a, e]) => p === tok.pa && tok.s > a - 25 && tok.s < e + 25);
      for (let j = 0; j < m; j++) { const o = SLED + j * FIG; P.push({ g: trip.g, j, x: buf[o], y: buf[o + 1], z: buf[o + 2], act, ledge }); }
    }
    n.people += P.length;
    // two people of different gangs in one spot
    const grid = new Map(), key = (x, z) => `${Math.floor(x / 0.5)},${Math.floor(z / 0.5)}`;
    P.forEach((p, i) => { const q = key(p.x, p.z); if (grid.has(q)) grid.get(q).push(i); else grid.set(q, [i]); });
    const seen = new Set();
    P.forEach((p, i) => {
      const cx = Math.floor(p.x / 0.5), cz = Math.floor(p.z / 0.5);
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const j of grid.get(`${cx + a},${cz + b}`) || []) {
        const q = P[j];
        if (j <= i || q.g === p.g || Math.hypot(p.x - q.x, p.z - q.z) >= 0.4 || Math.abs(p.y - q.y) >= 1.5) continue;
        const pk = `${Math.min(p.g, q.g)}:${Math.max(p.g, q.g)}`;
        if (seen.has(pk)) continue;
        seen.add(pk);
        note('pairs', `gangs ${p.g} (${p.act}) and ${q.g} (${q.act}) at day ${day}`);
        if (p.act === 'turning' && q.act === 'turning') note('corner', `gangs ${p.g} and ${q.g} at a switchback, day ${day}`);
      }
    });
    // in another gang's sled
    for (const s of sleds) {
      const hx = (s.L ? s.L[0] / 2 : 0.6) + 0.15, hz = (s.L ? s.L[2] / 2 : 1) + 0.15, sx = Math.sin(s.yaw), cz = Math.cos(s.yaw), hit = new Set();
      for (const p of P) {
        if (p.g === s.g || hit.has(p.g) || Math.abs(p.x - s.x) > 4 || Math.abs(p.z - s.z) > 4 || Math.abs(p.y - s.y) > 1.5) continue;
        const dx = p.x - s.x, dz = p.z - s.z;
        if (Math.abs(dx * sx + dz * cz) < hz && Math.abs(dx * cz - dz * sx) < hx) { hit.add(p.g); note('sled', `a man of gang ${p.g} in gang ${s.g}'s sled at day ${day}`); }
      }
    }
    // in a set stone, in the air, in the ground
    for (const p of P) {
      let top = -Infinity, near = false; // a stone under him (well inside it), or within a step of one
      const c = L && cellAt(p.x, p.z);
      if (c) {
        for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
          const cc = [c[0] + a, c[1] + b];
          if (cc[0] < 0 || cc[1] < 0 || cc[0] >= L.n || cc[1] >= L.n || !set[cc[1] * L.n + cc[0]]) continue;
          if (inside(cc, p.x, p.z) > -0.6) near = true;
        }
        if (set[c[1] * L.n + c[0]] && inside(c, p.x, p.z) > 0.25) {
          top = L.y0 + L.h;
          if (p.y < top - 0.1 && p.y > L.y0 - 1) note('stone', `gang ${p.g} man ${p.j} (${p.act}) ${(top - p.y).toFixed(2)} m down in a stone of course ${L.ci + 1}, day ${day}`);
        }
      }
      const ground = terrainY(R, p.x, p.z), up = Math.max(ground, near ? L.y0 + L.h : -Infinity), down = Math.max(ground, inside && top > -Infinity && inside(c, p.x, p.z) > 0.6 ? top : -Infinity);
      if (!p.ledge && p.y > up + 0.15) note('air', `gang ${p.g} man ${p.j} (${p.act}) ${(p.y - up).toFixed(2)} m in the air at day ${day}`);
      if (!p.ledge && p.y < down - 0.15) note('under', `gang ${p.g} man ${p.j} (${p.act}) ${(down - p.y).toFixed(2)} m in the ground at day ${day}`);
    }
    // stones lying at the landings (the bottom layer of a pile, by its place in the pile): on
    // the ground, the bed or a stone set
    if (View.stonesView) { const v = View.stonesView(sim), o = new Float64Array(8); for (const e of Gangs.stoneEntries(v)) {
      // (not a stone on its way, nor an upper layer of a pile; a stone waiting beside a ramp
      // opening lies on its own, on the bed or the stone set under it)
      const sl = e[0] === 0 && (e[2] ? v.piles[e[1]].tSlots : v.piles[e[1]].gSlots), layer = sl ? sl[Gangs.PILE_SLOT * e[3] + 2] : e[3] % Gangs.PILE_H;
      if (!(e[0] === 2 || (e[0] === 0 && layer === 0))) continue;
      if (Gangs.stoneAt(v, e, t, o) > t) continue; // (still being levered onto the pile)
      const [x, y, z, , sy] = o, bottom = y - sy / 2, sp = support(x, z);
      // (stones for the next course, delivered before it opens, lie on top of this one where
      // it is laid, else on its bed: counted apart)
      const next = e[0] === 0 && v.piles[e[1]].ci !== sim.state.cur;
      n.lying++;
      if (next && L) {
        // (on this course's stones where one is set under any of its corners, else on its bed:
        // neither above that nor sunk into it. Set: claimed, and arrived as drawn)
        const r = v.piles[e[1]].sw / 2 - 0.05;
        let laid = false;
        for (const dx of [-r, r]) for (const dz of [-r, r]) { const c = cellAt(x + dx, z + dz); if (c && set[c[1] * L.n + c[0]]) laid = true; }
        const want = laid ? L.y0 + L.h : L.y0;
        if (bottom > want + 0.15) note('nextAir', `a stone lying at a landing, for the next course, ${(bottom - want).toFixed(2)} m in the air at day ${day} (${x.toFixed(1)}, ${z.toFixed(1)})`);
        if (bottom < want - 0.15) note('nextUnder', `a stone lying at a landing, for the next course, ${(want - bottom).toFixed(2)} m down in the course below at day ${day} (${x.toFixed(1)}, ${z.toFixed(1)})`);
        continue;
      }
      if (bottom > sp + 0.15) note('stoneAir', `a stone lying at a landing ${(bottom - sp).toFixed(2)} m in the air at day ${day} (${x.toFixed(1)}, ${z.toFixed(1)})`);
    } }
  }
  console.log(`  sleds in the air: ${n.sledAir}; stones lying at the landings: ${n.lying}, ${n.stoneAir} of them in the air (and for the next course ${n.nextAir} in the air, ${n.nextUnder} sunk into this one)`);
  console.log(`  ${n.people} people placed at 60 moments: ${n.pairs} pairs of people of two gangs in one spot (${n.corner} at a switchback), ${n.sled} in another gang's sled, ${n.stone} in a stone already set, ${n.air} in the air, ${n.under} in the ground`);
  for (const k of ['pairs', 'sled', 'stone', 'air', 'under', 'corner', 'sledAir', 'stoneAir', 'nextAir', 'nextUnder']) if (eg[k]) console.log(`    e.g. ${eg[k]}`);
  // (the model lets gangs catch up and two may cross where a yard's aisle meets its avenue, or
  // reach a ramp head side by side: a few such moments remain. The spiral and the internal ramp
  // have a single lane for every gang, and at the foot of it the queue keeps a place one gang
  // length back while the gang ahead is still on its way to the foot: more remain there.)
  const single = run.sim.ctx.theory.id !== 'straight-zigzag';
  const lim = single ? { pairs: 160, sled: 180, corner: 2, stone: 2 } : { pairs: 60, sled: 40, corner: 0, stone: 0 };
  check(n.pairs <= lim.pairs, `people of two gangs are hardly ever in one spot (${n.pairs} pairs, at most ${lim.pairs})`);
  check(n.corner <= lim.corner, `no two gangs stand at a switchback together (${n.corner}, at most ${lim.corner})`);
  check(n.sled <= lim.sled, `people are hardly ever inside another gang's sled (${n.sled}, at most ${lim.sled})`);
  check(n.stone <= lim.stone, `nobody stands inside a stone of the course being laid (${n.stone}, at most ${lim.stone})`);
  check(n.air + n.under <= n.people * 1e-3, `people stand on the ground, the ramps and the stones (${n.air} in the air, ${n.under} in the ground: at most 0.1 %)`);
  check(n.sledAir <= 40, `sleds stand on the ground, the ramps and the stones (${n.sledAir} in the air, at most 40)`);
  check(n.lying > 100 && n.stoneAir === 0, `stones lying at the landings of the course being laid lie on its bed (${n.stoneAir} of ${n.lying} in the air)`);
  check(n.nextAir === 0 && n.nextUnder === 0, `stones lying for the next course lie on this one where it is laid, else on its bed (${n.nextAir} in the air, ${n.nextUnder} sunk into it)`);
}

// On the zigzags: nobody inside a flight or a switchback landing, as drawn. (Each piece is
// solid from its top down to the face or the piece under it, or to a head's height over a
// ledge well below it: a person whose feet are more than 0.5 m under the top of a piece over
// him, and his head above its underside, is inside it.)
if (run.sim.ctx.theory.id === 'straight-zigzag') {
  // the pieces as drawn: zigPieces() (or, before it, a ledge zw wide along each face's path)
  const piecesOf = (sim) => {
    const d = Gangs.rampsForDrawing(sim);
    if (!d.zig) return [];
    if (Array.isArray(d.zig[0]) && d.zig[0].length && d.zig[0][0].length === 12) return d.zig.flat();
    const out = [], h = d.zw / 2;
    for (const p of d.zig) for (let i = 0; i + 5 < p.length; i += 3) {
      const a = [p[i], p[i + 1], p[i + 2]], b = [p[i + 3], p[i + 4], p[i + 5]], L = Math.hypot(b[0] - a[0], b[2] - a[2]);
      if (L < 1e-6) continue;
      let px = -(b[2] - a[2]) / L, pz = (b[0] - a[0]) / L;
      if (px * (a[0] + b[0]) + pz * (a[2] + b[2]) < 0) { px = -px; pz = -pz; }
      out.push([a[0] - px * h, a[1], a[2] - pz * h, b[0] - px * h, b[1], b[2] - pz * h, b[0] + px * h, b[1], b[2] + pz * h, a[0] + px * h, a[1], a[2] + pz * h]);
    }
    return out;
  };
  const topAt = Gangs.pieceTopAt || ((q, x, z) => {
    const ex = q[3] - q[0], ez = q[5] - q[2], fx = q[9] - q[0], fz = q[11] - q[2], px = x - q[0], pz = z - q[2], det = ex * fz - ez * fx;
    const a = (px * fz - pz * fx) / det, b = (ex * pz - ez * px) / det;
    return a < 0 || a > 1 || b < 0 || b > 1 ? NaN : q[1] + a * (q[4] - q[1]) + b * (q[10] - q[1]);
  });
  const t0 = S0.courseDone[run.sim.ctx.theory.switchCi], buf = new Float32Array(SLED + 200 * FIG);
  // (above the top, on the one zigzag left to the apex, the flights are a few metres long:
  // counted apart, see the known limitations)
  const topY = run.sim.ctx.theory.top ? run.sim.ctx.theory.top.y : Infinity;
  let people = 0, inFill = 0, inTop = 0, eg = '', moments = 0;
  for (let k = 0; k < 240; k++) {
    const t = t0 + ((end - t0) * (k + 0.5)) / 240 + (k % 7) * 1800;
    if (t >= end) break;
    const sim = at.seekTo(t), surf = View.courseSurfaceOf(sim), Q = piecesOf(sim);
    if (!Q.length) continue;
    moments++;
    for (const trip of gangTrips(sim)) {
      if (trip.away) continue;
      const tok = figures(trip, t, buf, 0, surf), m = crewSpec(trip.kind, trip.crew).n;
      if (!(trip.narrow || []).some(([p, a, e]) => p === tok.pa && tok.s > a - 25 && tok.s < e + 25)) continue; // (not on a zigzag)
      for (let j = 0; j < m; j++) {
        const o = SLED + j * FIG, x = buf[o], y = buf[o + 1], z = buf[o + 2];
        people++;
        for (const q of Q) {
          const top = topAt(q, x, z);
          // (under a piece reaching out over the ledge with room to walk under it: not inside)
          if (top > y + 0.5 && !(Gangs.zigFloorAt && Gangs.zigFloorAt(Q, x, top, z) > y + 1.8)) { if (y > topY) { inTop++; break; } inFill++; if (!eg) eg = `gang ${trip.g} man ${j} (${ACT_NAME[tok.act]}) ${(top - y).toFixed(2)} m inside the zigzag at day ${(t / DAY).toFixed(2)}, y ${y.toFixed(1)}`; break; }
        }
      }
    }
  }
  console.log(`  on the zigzags, ${moments} moments: ${people} people climbing, ${inFill} inside a flight or a landing, and ${inTop} above ${topY.toFixed(0)} m${eg ? `; e.g. ${eg}` : ''}`);
  // (a gang stepping in off the zigzag beside a switchback crosses the foot of the next flight:
  // a few, see the known limitations)
  check(people > 1000 && inFill <= 5, `nobody on a zigzag is inside a flight or a switchback landing below the top (${inFill} of ${people}, at most 5)`);
  // nothing of the zigzag stands on nothing: no flight reaches out over the ledge below (on
  // main, high up, flights kept against the face and then crossed over the ledge below on
  // nothing, to dozens of 2 m flights 0.3 m apart near the apex, their landings stacked like a
  // stair). It stops at its top platform instead, the stones going on up the lifting stair.
  const Z = rampScene(run.sim).zig;
  if (Z) {
    const bridged = Z.flights.filter((f) => f[2] !== f[5] && !(f[1] === 0 && f[4] > 0)).length;
    check(bridged === 0 && Z.top && Z.top.y < 120 && inTop === 0, `the zigzag stops at a top platform (at ${Z.top ? Z.top.y.toFixed(1) : '-'} m) before any flight would stand over the ledge below on nothing (${bridged} would), and nobody walks inside it above ${topY.toFixed(0)} m (${inTop})`);
  }
  // The lifting stair keeps to the face up to the capstone's bed (it once stood where the
  // platform ended, 16.6 m from the middle of the face, and left the face past the arris from 8
  // m above the platform: 38 of its 56 steps stood out in the air as a tower beside the apex, and
  // the capstone was levered up it and then slid across through the air to its place). Its
  // middle is on the face at every step, and all of its width wherever the face is as wide as
  // the stair (the face narrows to less than the stair's 4 m in the top three steps, under the
  // capstone). The sleds' two berths are on the platform, one behind the other, short of the
  // stair; the platform reaches past it.
  if (Z?.top) {
    const T = Z.top, bed = COURSES[COURSES.length - 1].y0, st = Gangs.liftSteps(T, bed), W = Gangs.LIFT_W;
    const offMid = st.filter(([y]) => Math.abs(T.uS) > halfWidthAt(y) + 1e-6).length;
    const offSide = st.filter(([y]) => halfWidthAt(y) >= W / 2 && Math.abs(T.uS) + W / 2 > halfWidthAt(y) + 1e-6).length;
    const along = (u) => T.dir * (u - T.u0), [b0, b1] = T.berths.map(along), sNear = along(T.uS) - W / 2;
    const berthsOk = b0 > 0 && b1 - b0 >= 10 && b1 < sNear - 1 && along(T.uP) >= along(T.uS) + W / 2;
    check(st.length > 40 && offMid === 0 && offSide === 0 && berthsOk, `the lifting stair (${st.length} steps from ${T.y.toFixed(1)} m to the capstone's bed) keeps to the face: ${offMid} steps with their middle off it, ${offSide} wider than it where it is 4 m wide; the berths at ${b0.toFixed(1)} and ${b1.toFixed(1)} m along the platform, short of the stair (from ${sNear.toFixed(1)} m), the platform to ${along(T.uP).toFixed(1)} m`);
    // the capstone's way up: every point over the face (no farther from the face's middle line
    // than the face is wide at that height)
    let cap = null;
    for (let k = 1; k <= 12 && !cap; k++) cap = gangTrips(at.seekTo(end - k * 1800)).find((tr) => tr.capPlace && tr.lift) || null;
    let worstOff = -Infinity;
    if (cap) for (let i = 0; i < cap.lift.length; i += 3) {
      const x = cap.lift[i], y = cap.lift[i + 1], z = cap.lift[i + 2];
      worstOff = Math.max(worstOff, Math.min(Math.abs(x), Math.abs(z)) - halfWidthAt(Math.min(y, bed)));
    }
    check(cap && worstOff <= 1e-6, `the capstone is levered up the stair over the face all the way (${cap ? `${cap.lift.length / 3} points, at most ${worstOff.toFixed(2)} m to the side of it` : 'no capstone trip found'})`);
  }
}

// ---- 6. stones never jump -------------------------------------------------------------
// Played second by second: every stone (on a sled, lying at a landing, being moved to its
// place, or set in the course being laid) must have been within a step's reach of a stone the
// second before; a block newly set must have had its stone in that very place; and no stone
// on a sled, at a landing or on its way vanishes. (Stones only appear out of nothing as a gang
// loads them at the quarry or on the quay, whose stocks are not drawn.)
{
  const stonesOf = View.stonesView ? (sim) => View.stonesView(sim) : null;
  const open = Gangs.rampOpening || (() => false);
  function snapshotStones(sim, t, trips, surf, buf) {
    const S = sim.state, out = { moving: [], set: new Map() };
    for (const trip of trips.values()) {
      if (trip.away || !trip.load) continue;
      const tok = figures(trip, t, buf, 0, surf);
      if (buf[8]) out.moving.push([buf[5], buf[6], buf[7], 'sled', ACT_NAME[tok.act], trip.g, -1, false]);
    }
    // the stones at the landings and on their way: [x, y, z, what, '', −1, course, waiting
    // beside a ramp opening (as it is, or on its way there)]
    if (stonesOf) {
      const v = stonesOf(sim), o = new Float64Array(8);
      for (const e of Gangs.stoneEntries(v)) {
        Gangs.stoneAt(v, e, t, o);
        const P = v.piles[e[0] === 0 ? e[1] : e[0] === 1 ? v.work[e[1]].pile : v.held[e[1]].pile];
        out.moving.push([o[0], o[1], o[2], o[6] === 0 ? 'landing' : 'moved', '', -1, P.ci, e[0] === 2 || (e[0] === 1 && !!v.work[e[1]].held)]);
      }
    }
    const rt = !S.done && S.rt[S.cur];
    if (rt) {
      const L = View.courseLayout(sim, S.cur);
      // no stone is moved into, or lies in, a cell left open where a ramp arrives (a gang's sled
      // comes onto the course through it with its stone: not counted)
      out.inOpening = out.moving.filter(([x, y, z, what]) => {
        if (what === 'sled') return false;
        const i = Math.floor((x + L.hw) / L.cell), q = Math.floor((z + L.hw) / L.cell);
        return i >= 0 && q >= 0 && i < L.n && q < L.n && Math.abs(y - L.y0 - L.h / 2) < L.h / 2 && open(L, q * L.n + i);
      }).length;
      const work = new Set((rt.work || []).flatMap((list, sct) => list.map((w) => `${sct}:${w[0]}:${w[1]}`)));
      for (let sct = 0; sct < L.sectors; sct++) for (const [o, c, kind] of [[L.off[2 * sct], rt.gClaim[sct], 0], [L.off[2 * sct + 1], rt.tClaim[sct], 1]]) {
        for (let j = 0; j < c; j++) {
          const i = L.cells[o + j];
          if (open(L, i) || work.has(`${sct}:${kind}:${j}`)) continue;
          out.set.set(`${S.cur}:${i}`, [-L.hw + ((i % L.n) + 0.5) * L.cell, L.y0 + L.h / 2, -L.hw + (((i / L.n) | 0) + 0.5) * L.cell]);
        }
      }
      for (let j = 0; j < rt.heavyState.length; j++) if (rt.heavyState[j] === 2) out.set.set(`${S.cur}:h${j}`, [L.heavy[j * 7], L.y0 + L.h / 2, L.heavy[j * 7 + 1]]);
    }
    return out;
  }
  // One to one: each stone of `from` is paired with a different stone of `to` within r m
  // (nearest pairs first); returns the stones of `from` left without one. (So one stone that
  // stays cannot stand for two, one of which vanished.)
  // (r: a distance, or one for each stone of `from`)
  function unmatched(from, to, r) {
    const rOf = typeof r === 'function' ? r : () => r, R = Math.max(0, ...from.map(rOf));
    const g = new Map(), cell = (v) => Math.floor(v / R), pairs = [];
    to.forEach((q, j) => { const k = `${cell(q[0])},${cell(q[2])}`; if (g.has(k)) g.get(k).push(j); else g.set(k, [j]); });
    from.forEach((p, i) => {
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const j of g.get(`${cell(p[0]) + a},${cell(p[2]) + b}`) || []) {
        const q = to[j], d = Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]);
        if (d < rOf(p)) pairs.push([d, i, j]);
      }
    });
    pairs.sort((a, b) => a[0] - b[0]);
    const ui = new Set(), uj = new Set();
    for (const [, i, j] of pairs) if (!ui.has(i) && !uj.has(j)) { ui.add(i); uj.add(j); }
    return from.filter((_, i) => !ui.has(i));
  }
  const nJ = { appear: 0, set: 0, vanish: 0, opening: 0, drop: 0, unloads: 0, steps: 0, setChecked: 0, closings: 0, staged: 0 }, eg = {};
  const note = (k, m) => { nJ[k]++; if (!eg[k]) eg[k] = m; };
  // The stones of a second ago with no stone near them now (one to one, within 3.5 m). The
  // second course ci is finished, a stone of it (and only of it: not one on a sled, nor one for
  // the next course) may instead go over to a cell of it not set before (`closing`): the last
  // one being fitted, within 3.5 m; one waiting beside a ramp opening, across the opening,
  // within 25 m.
  function vanished(prevStones, now, closing, ci) {
    const gone = unmatched(prevStones, now, 3.5);
    if (!closing.length) return gone;
    const mine = (p) => p[6] === ci;
    return [...gone.filter((p) => !mine(p)), ...unmatched(gone.filter(mine), closing, (p) => (p[7] === true ? 25 : 3.5))];
  }
  { // (the comparison itself: at a course's completion, a stone on a sled or one for the next
    // course that vanishes is not taken for one going over to the finished course)
    const cells = [[0, 20, 0], [1.3, 20, 0], [2.6, 20, 0]];
    const was = [[5, 20.5, 0, 'sled', 'hauling', 7, -1, false], [6, 21, 0, 'landing', '', -1, 21, false], [10, 20.4, 0, 'landing', '', -1, 20, true], [1.3, 20, 0.1, 'moved', '', -1, 20, false], [12, 20, 0, 'moved', '', -1, 20, false]];
    const g = vanished(was, [], cells, 20);
    check(g.length === 3 && [0, 1, 4].every((k) => g.includes(was[k])), `at a course's completion only its own stones go over to it: the last being fitted in its place, one waiting beside a ramp opening; a sled's stone, one for the next course, or one of it far from any cell left that vanishes is caught (${g.length} of 3)`);
  }
  function playStones(name, from, seconds) {
    const tr = gangTracker(), trips = new Map(), buf = new Float32Array(SLED + 200 * FIG);
    let prev = null;
    for (let t = from; t <= from + seconds + 1e-9; t += 1) {
      const sim = at.seekTo(t), u = tr.update(sim);
      for (const x of u.trips) trips.set(x.g, x);
      const surf = View.courseSurfaceOf ? View.courseSurfaceOf(sim) : null;
      const cur = snapshotStones(sim, t, trips, surf, buf), day = (t / DAY).toFixed(4);
      if (prev) {
        // the blocks set this second: in the course being laid, and, the second a course is
        // finished, the rest of it, which goes over to the finished courses
        const closing = [];
        if (prev.ci !== sim.state.cur && prev.ci >= 0) {
          nJ.closings++;
          const L = View.courseLayout(sim, prev.ci);
          for (const i of L.cells) if (!prev.set.has(`${prev.ci}:${i}`)) closing.push([-L.hw + ((i % L.n) + 0.5) * L.cell, L.y0 + L.h / 2, -L.hw + (((i / L.n) | 0) + 0.5) * L.cell]);
          for (let j = 0; j < L.heavy.length / HV; j++) if (!prev.set.has(`${prev.ci}:h${j}`)) closing.push([L.heavy[j * HV], L.y0 + L.h / 2, L.heavy[j * HV + 1]]);
        }
        // every stone here now was near a different one a second ago (a run is 3.5 m/s; stones
        // are moved at walking pace at most)
        for (const p of unmatched(cur.moving.filter((q) => q[4] !== 'loading'), prev.moving, 3.5)) note('appear', `a stone ${p[3]}${p[4] ? ` (${p[4]})` : ''} appears from nowhere at day ${day} (${p[0].toFixed(1)}, ${p[2].toFixed(1)})`);
        // every stone a second ago is near a different one now: on a sled, at a landing, moved,
        // or just set; and the second a course is finished, a stone of it waiting beside a ramp
        // opening goes over to a cell of it not set before
        const gone = vanished(prev.moving, [...cur.moving, ...[...cur.set].filter(([k]) => !prev.set.has(k)).map(([, q]) => q)], closing, prev.ci);
        for (const p of gone) note('vanish', `a stone ${p[3]}${p[4] ? ` (${p[4]})` : ''} vanishes at day ${day} (${p[0].toFixed(1)}, ${p[2].toFixed(1)})`);
        if (cur.inOpening) note('opening', `${cur.inOpening} stone(s) in a ramp opening at day ${day}`);
        // a gang's stone starts being unloaded from where it was on the sled (which stands on a
        // stone already set if it stopped on one)
        // (looked at either side of the moment the unloading begins)
        for (const p of cur.moving) if (p[4] === 'unloading') {
          const q = prev.moving.find((r) => r[5] === p[5] && r[3] === 'sled');
          if (!q || q[4] === 'unloading') continue;
          const trip = trips.get(p[5]), tu = tokenAt(trip, t).t0;
          figures(trip, tu - 1e-3, buf, 0, surf); const before = [buf[5], buf[6], buf[7]];
          figures(trip, tu + 1e-3, buf, 0, surf);
          nJ.unloads++;
          const d = Math.hypot(buf[5] - before[0], buf[6] - before[1], buf[7] - before[2]);
          if (d > 0.01) note('drop', `gang ${p[5]}'s stone moves ${d.toFixed(2)} m (${(buf[6] - before[1]).toFixed(2)} m up) the instant it starts unloading, at day ${day}`);
        }
        // a block newly set in the course being laid was in that place a second ago
        const setNow = [...cur.set].filter(([k]) => !prev.set.has(k)).map(([, p]) => p);
        nJ.setChecked += setNow.length;
        for (const p of unmatched(setNow, prev.moving, 0.3)) note('set', `a block is set at day ${day} (${p[0].toFixed(1)}, ${p[2].toFixed(1)}) with no stone there a second before`);
      }
      cur.ci = sim.state.done ? -1 : sim.state.cur;
      prev = cur; nJ.steps++;
    }
    void name;
  }
  playStones('a working morning (year 7)', 7 * YEAR + 30 * DAY + 3600, 2400);
  playStones('across course 20 complete', course(19) - 1200, 2400);
  playStones('high up (course 150)', S0.courseOpen[149] + DAY + 3600, 1200);
  // stones for cells left open at a ramp's head: moved beside the opening, set, then waiting
  // there (the first such moment from course 21 on, looked for every half hour)
  for (let t = S0.courseOpen[20]; t < S0.courseDone[40]; t += 1800) {
    const w = View.stonesView(at.seekTo(t)).work.find((x) => x.held && x.t0 > t - 1800);
    if (w) { nJ.staged++; playStones('a stone for a ramp opening', w.t0 - 30, w.t1 - w.t0 + 90); break; }
  }
  console.log(`  stones played over ${nJ.steps} s: ${nJ.appear} appear from nowhere, ${nJ.vanish} vanish, ${nJ.set} blocks set where no stone was (of ${nJ.setChecked} set)`);
  for (const k of ['appear', 'vanish', 'set', 'opening', 'drop']) if (eg[k]) console.log(`    e.g. ${eg[k]}`);
  check(nJ.setChecked > 20 && nJ.closings > 0, `blocks were set in the windows played (${nJ.setChecked}), and a course was finished in one (${nJ.closings})`);
  check(nJ.appear === 0 && nJ.vanish === 0 && nJ.set === 0, 'every stone goes from the sled to the landing to its place without jumping');
  check(nJ.unloads > 10 && nJ.drop === 0, `each stone starts being unloaded where it was on the sled (${nJ.drop} drops in ${nJ.unloads} unloadings)`);
  check(nJ.staged === 1 && nJ.opening === 0, `a stone for a ramp opening was played being set (${nJ.staged}); no stone is ever moved into, or lies in, an opening (${nJ.opening})`);
}

console.log(failed ? `${failed} check(s) failed` : 'all checks passed');
process.exit(failed ? 1 : 0);

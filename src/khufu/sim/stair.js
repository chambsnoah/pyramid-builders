// The access stair up to the entrance (not historical: the casing was smooth, and the model
// adds it so the entrance can be walked to), built after the capstone once the ramps are down,
// and the crew that builds it. A schedule on top of the event model, like the rest of works.js:
// the model and its hash are unchanged. No three.js, no DOM: this runs in the worker, in the
// page and in Node (scripts/khufu-works.mjs).
//
// How it is built. In layers at the heights of the pyramid's courses, each from the face
// outward, row by row. A row is one step's slice across the stair (the landing in rows of at
// most ROW m); it is laid in tiers of at most TIER m, SLOTS blocks across. So a block is small,
// 0.35 m across, one row deep and one tier high (about 70–140 kg), and two men carry it, slung
// under a pole on their shoulders. The stair is 2.1 m wide and climbs at 35°: no room for a sled
// gang, and too steep for one. Of a layer, only what stands outside the casing is laid (the
// stair's columns run on into the pyramid to the entrance; that part is never seen).
//
// The crew. Five pairs carry, taking the blocks in turn: from the stockpile north of the
// stair's foot (left there as the ramps came down), up the stair's east side to just short of
// the block's row; there the front man steps aside, the block is let down and levered into its
// place, and the two go back down the west side to the stockpile for their next block. So pairs
// going up and coming down pass each other. An overseer stands by the foot. The stair rises at
// STAIR_RATE m³ a day: the blocks of a layer are set at even times over the layer's share of it.
//
// Everything is a pure function of the time: seeking or playing at any speed shows the same.
import { COURSES, STAIR, ENTRANCE_Y, ENTRANCE_Z, AXIS_X, HALF, TAN } from '../data.js';
import { DAY } from './params.js';

export const STAIR_RATE = 20; // m³ of stair masonry a day
export const SLOTS = 6, ROW = 0.4, TIER = 0.5;
export const BLOCK_W = (STAIR.x1 - STAIR.x0) / SLOTS;
const RUN = (STAIR.zTop - STAIR.zFoot) / STAIR.n, RISE = ENTRANCE_Y / STAIR.n;
// where the casing is at height y (the north face): z beyond it is inside the pyramid
export const zFace = (y) => -HALF + y / TAN;

// ---- layers, rows, blocks (the same for every run) -----------------------------------
// LAYERS[i]: { y0, y1, zEnd, vol, r0, r1 (its rows), b0, n (its blocks) }
// ROWS[r]: { layer, za, zb, top, tiers, th, b0, n }, face first within a layer
export const LAYERS = [], ROWS = [];
{
  let b = 0;
  for (let y0 = 0, i = 0; y0 < ENTRANCE_Y - 1e-6; i++) {
    const y1 = Math.min(COURSES[i].y1, ENTRANCE_Y), zEnd = Math.min(zFace(y1), ENTRANCE_Z);
    const L = { i, y0, y1, zEnd, vol: 0, r0: ROWS.length, b0: b, n: 0 };
    // the stretches of the stair's columns this layer lays: [z from, z to, top], foot first (a
    // sliver at the face, cut off by the casing, joins the stretch before it when level with it)
    const spans = [];
    for (const [za, zb, h] of STAIR.columns) {
      if (h <= y0 + 1e-6 || za >= zEnd - 1e-6) continue;
      const z1 = Math.min(zb, zEnd), top = Math.min(h, y1), last = spans[spans.length - 1];
      if (z1 - za < ROW / 2 && last && Math.abs(last[2] - top) < 1e-6) last[1] = z1; else spans.push([za, z1, top]);
    }
    const rows = [];
    for (const [za, z1, top] of spans) {
      const k = Math.ceil((z1 - za) / ROW - 1e-9), tiers = Math.ceil((top - y0) / TIER - 1e-9);
      for (let j = 0; j < k; j++) rows.push({ layer: i, za: za + ((z1 - za) * j) / k, zb: za + ((z1 - za) * (j + 1)) / k, top, tiers, th: (top - y0) / tiers });
    }
    rows.sort((a, c) => c.za - a.za); // from the face outward
    for (const r of rows) {
      r.b0 = b; r.n = r.tiers * SLOTS; b += r.n;
      L.vol += (STAIR.x1 - STAIR.x0) * (r.zb - r.za) * (r.top - y0);
      ROWS.push(r);
    }
    L.r1 = ROWS.length; L.n = b - L.b0;
    LAYERS.push(L);
    y0 = y1;
  }
}
export const NB = ROWS.length ? ROWS[ROWS.length - 1].b0 + ROWS[ROWS.length - 1].n : 0;
// the stair's layers as [top, volume (m³)]
export const STAIR_LAYERS = LAYERS.map((L) => [L.y1, L.vol]);
const findLast = (arr, b) => { let lo = 0, hi = arr.length - 1; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (arr[m].b0 <= b) lo = m; else hi = m - 1; } return lo; };
// block b: its layer, row, tier, slot, and where it sits: [x, y (centre), z] and its size
export function blockOf(b) {
  const L = LAYERS[findLast(LAYERS, b)], R = ROWS[findLast(ROWS, b)], j = b - R.b0;
  const tier = Math.floor(j / SLOTS), slot = j % SLOTS;
  return {
    L, R, tier, slot,
    x: STAIR.x0 + BLOCK_W * (slot + 0.5), y: L.y0 + R.th * (tier + 0.5), z: (R.za + R.zb) / 2,
    w: BLOCK_W, h: R.th, d: R.zb - R.za,
  };
}

// ---- the stair as built ------------------------------------------------------------------
// the tread height of the finished stair over z (0 off its foot)
function treadAt(z) {
  if (z < STAIR.zFoot) return 0;
  if (z >= STAIR.zTop) return ENTRANCE_Y;
  return Math.min(STAIR.n, Math.floor((z - STAIR.zFoot) / RUN) + 1) * RISE;
}
// The stair at time t: built to y0 everywhere, and to y1 from zFrom on (the rows of the layer
// being laid set so far), plus `part` blocks of the next row (row r); layer −1: none being laid.
export function stairState(W, t, out = {}) {
  const S = W.stair;
  out.layer = -1; out.y0 = 0; out.y1 = 0; out.zFrom = Infinity; out.row = -1; out.part = 0;
  if (t >= S.t1) { out.y0 = ENTRANCE_Y; return out; }
  for (let i = 0; i < LAYERS.length; i++) {
    const [ta, tb] = S.layers[i], L = LAYERS[i];
    if (t >= tb) { out.y0 = L.y1; continue; }
    if (t < ta) break;
    // blocks of the layer set by t (block j at ta + (j+1)·(tb − ta)/n)
    let lo = 0, hi = L.n; // first j not yet set
    while (lo < hi) { const m = (lo + hi) >> 1; if (setT(S, L, m) <= t) lo = m + 1; else hi = m; }
    out.layer = i; out.y1 = L.y1; out.zFrom = L.zEnd;
    for (let r = L.r0; r < L.r1; r++) {
      const R = ROWS[r], k = L.b0 + lo - R.b0;
      if (k >= R.n) { out.zFrom = R.za; continue; }
      if (k > 0) { out.row = r; out.part = k; }
      break;
    }
    break;
  }
  return out;
}
// how high the stair stands at time t: the top of its last finished layer (0 before it is begun)
export function stairAt(W, t) { return stairState(W, t, ST).y0; }
const ST = {};
const setT = (S, L, j) => S.layers[L.i][0] + ((j + 1) * (S.layers[L.i][1] - S.layers[L.i][0])) / L.n;
// when block b is set
export function blockT(W, b) { return setT(W.stair, LAYERS[findLast(LAYERS, b)], b - LAYERS[findLast(LAYERS, b)].b0); }

// What a man standing at (x, z) stands on, for stair state st (stairState): the stair as built
// so far, or the ground.
export function surfaceAt(st, x, z) {
  if (x < STAIR.x0 || x > STAIR.x1 || z < STAIR.zFoot || z > ENTRANCE_Z) return 0;
  let y = Math.min(treadAt(z), st.layer >= 0 && z >= st.zFrom ? st.y1 : st.y0);
  if (st.row >= 0) {
    const R = ROWS[st.row];
    if (z >= R.za && z < R.zb) {
      const slot = Math.min(SLOTS - 1, Math.floor((x - STAIR.x0) / BLOCK_W)), k = st.part;
      // (tiers fill slot by slot: slot s has tiers set ⌊k/SLOTS⌋, one more if s < k mod SLOTS)
      const tiers = Math.floor(k / SLOTS) + (slot < k % SLOTS ? 1 : 0);
      y = Math.max(y, LAYERS[R.layer].y0 + tiers * R.th);
    }
  }
  return y;
}

// ---- the schedule --------------------------------------------------------------------
export const PAIRS = 5, GAP = 1.4; // pairs of carriers; the two men of a pair, m apart on the pole
const PICK = 25, SET = 30; // s to take a block off the stockpile, to set it in its place
const V_CARRY = 0.5, V_CARRY_STAIR = 0.3, V_BACK = 0.9, V_BACK_STAIR = 0.55; // m/s (on the stair: along it, horizontally)
export const UP_X = AXIS_X + 0.45, DOWN_X = AXIS_X - 0.5; // lanes of the men going up and coming down
const FOOT_Z = STAIR.zFoot - 2.5; // where the lanes start, in front of the foot
// The stockpile: a column of stacks for each pair, north of the stair's foot and east of its
// axis, each stack 64 blocks (4 × 4, four high), with an aisle east of it. A pair takes its
// blocks (every PAIRS-th) from its own column, from the stair's end: it comes back to the
// stockpile past its west side, round its north end and down its aisle, and takes the block
// off the side of the stack facing the stair; then out of the aisle's south end to the stair.
// So the ways of the pairs going out and coming back never cross.
export const STACK = 64, STACK_W = 1.4, STACK_H = 2.0, STACK_PITCH = 1.7, COL_PITCH = 3.2;
const PILE_Z = STAIR.zFoot - 7; // the middle of the first row of stacks
const colX = (p) => AXIS_X + 1.2 + p * COL_PITCH;
// stack q of pair p's column: [x, z]
export function stackAt(p, q) { return [colX(p), PILE_Z - q * STACK_PITCH]; }
// block b: its pair, its stack in the pair's column, and its place in that stack (0: the first taken)
export const stackOf = (b) => { const p = b % PAIRS, i = Math.floor(b / PAIRS); return [p, Math.floor(i / STACK), i % STACK]; };
export const NSTACKS = Math.ceil(Math.ceil(NB / PAIRS) / STACK); // (in each column)
const NORTH_Z = PILE_Z - (NSTACKS - 1) * STACK_PITCH - STACK_W / 2 - 1.0; // the way round its north end
export const OVERSEER = [AXIS_X + 2.2, STAIR.zFoot - 1.2];

// the stair's schedule from t0 (the capstone set): when each layer's blocks are set
export function stairSchedule(t0) {
  const dur = LAYERS.map((L) => (L.vol / STAIR_RATE) * DAY);
  // a start late enough for the first pairs to fetch their blocks and carry them up
  let lead = 0;
  for (let b = 0; b < PAIRS && b < LAYERS[0].n; b++) lead = Math.max(lead, PICK + carryPath(b).T + SET + 5 - ((b + 1) * dur[0]) / LAYERS[0].n);
  const layers = [];
  let t = t0 + lead;
  for (const d of dur) { layers.push([t, t + d]); t += d; }
  const S = { t0, lead, layers, t1: t, done: [] };
  S.done = LAYERS.map((L) => [L.y1, setT(S, L, L.n - 1)]);
  S.t1 = S.done[S.done.length - 1][1];
  return S;
}

// ---- paths ---------------------------------------------------------------------------
// a polyline [[x, z], ...] walked at a speed that depends on whether a stretch is on the stair
class Walk {
  constructor(pts, v, vStair) {
    this.p = pts; this.cum = [0]; this.tc = [0];
    for (let i = 1; i < pts.length; i++) {
      const [ax, az] = pts[i - 1], [bx, bz] = pts[i], d = Math.hypot(bx - ax, bz - az);
      const on = (az + bz) / 2 > STAIR.zFoot && Math.abs((ax + bx) / 2 - AXIS_X) < 1.05;
      this.cum.push(this.cum[i - 1] + d); this.tc.push(this.tc[i - 1] + d / (on ? vStair : v));
    }
    this.L = this.cum[this.cum.length - 1];
  }
  at(s, out) {
    const { p, cum } = this;
    let i = 1;
    while (i < p.length - 1 && cum[i] < s) i++;
    const k = cum[i] > cum[i - 1] ? (s - cum[i - 1]) / (cum[i] - cum[i - 1]) : 0;
    out[0] = p[i - 1][0] + (p[i][0] - p[i - 1][0]) * k; out[1] = p[i - 1][1] + (p[i][1] - p[i - 1][1]) * k;
    return out;
  }
  // time from arc length a to b, and the arc length reached time dt after a
  time(s) { const { cum, tc } = this; let i = 1; while (i < cum.length - 1 && cum[i] < s) i++; const k = cum[i] > cum[i - 1] ? (s - cum[i - 1]) / (cum[i] - cum[i - 1]) : 0; return tc[i - 1] + (tc[i] - tc[i - 1]) * k; }
  sAt(time) { const { cum, tc } = this; let i = 1; while (i < tc.length - 1 && tc[i] < time) i++; const k = tc[i] > tc[i - 1] ? Math.min(1, Math.max(0, (time - tc[i - 1]) / (tc[i] - tc[i - 1]))) : 1; return cum[i - 1] + (cum[i] - cum[i - 1]) * k; }
  // heading at s, from the way over ±0.5 m
  yaw(s) { this.at(Math.max(0, s - 0.5), YA); this.at(Math.min(this.L, s + 0.5), YB); return Math.atan2(YB[0] - YA[0], YB[1] - YA[1]); }
}
const YA = [0, 0], YB = [0, 0];

// where the pair taking block b stands to take it: [front, rear], in the aisle east of its
// stack, facing the stair (+z); and where the aisle comes out at the south end of the stockpile
const AISLE = STACK_W / 2 + 0.55, PILE_OUT = PILE_Z + STACK_W / 2 + 1.0;
function pickSpots(b) {
  const [p, q] = stackOf(b), [sx, sz] = stackAt(p, q);
  return [[sx + AISLE, sz + GAP / 2], [sx + AISLE, sz - GAP / 2]];
}
// where the front man stops below block b's row: short of it, and outside the casing
function stopZ(B) { return Math.min(B.R.za - 0.22, zFace(B.L.y0) - 0.3); }
// the way up with block b: from the front man's place at the stockpile to below its row
// (the rear man walks it GAP behind him: it starts at the rear man's place)
const cache = new Map();
function carryPath(b) {
  let w = cache.get(b);
  if (w) return w;
  const B = blockOf(b), [f, r] = pickSpots(b), z = stopZ(B);
  const xm = Math.min(AXIS_X + 0.8, Math.max(AXIS_X - 0.8, B.x + 0.2)); // (the pole on his left shoulder over the slot)
  const pts = [r, f];
  if (f[1] < PILE_OUT - 0.5) pts.push([f[0], PILE_OUT]); // (out of the aisle)
  // (over to the block's slot, then straight for the last 1.6 m, so both men stand square)
  if (FOOT_Z < z - 3.6) pts.push([UP_X, FOOT_Z]);
  if (STAIR.zFoot < z - 3.6) pts.push([UP_X, STAIR.zFoot]);
  pts.push([UP_X, z - 3.6], [xm, z - GAP - 0.2], [xm, z]);
  w = new Walk(pts, V_CARRY, V_CARRY_STAIR);
  w.T = w.time(w.L) - w.time(GAP); w.B = B; w.xm = xm;
  if (cache.size > 64) cache.clear();
  cache.set(b, w);
  return w;
}
// the front man's spot while the block is set: beside the block's way in (from under the pole,
// over his left shoulder, to its slot)
function sideSpot(cp) {
  const B = cp.B, z = cp.p[cp.p.length - 1][1], hx = cp.xm - SH_L;
  return [B.x >= AXIS_X ? Math.min(hx, B.x) - 0.55 : Math.max(hx, B.x) + 0.55, z];
}
// the way back down after block b: the rear man leads, from his place down the west side, north
// past the stockpile, round its north end and down the pair's aisle to the spots for its next
// block (the leader to the front one: he is the front man of the next trip), or into the aisle's
// north end after its last
const cacheBack = new Map();
function backPath(b) {
  let w = cacheBack.get(b);
  if (w) return w;
  const cp = carryPath(b), side = sideSpot(cp), rear = cp.at(cp.L - GAP, [0, 0]);
  const pts = [side, rear];
  const zr = rear[1];
  if (STAIR.zFoot < zr - 1.5) pts.push([DOWN_X, zr - 1.5], [DOWN_X, STAIR.zFoot]);
  pts.push([DOWN_X, FOOT_Z], [DOWN_X, NORTH_Z]);
  const nb = b + PAIRS, [f, r] = pickSpots(nb < NB ? nb : b);
  pts.push([f[0], NORTH_Z]);
  if (nb < NB) pts.push(r, f); else pts.push([f[0], NORTH_Z + 1.5], [f[0], NORTH_Z + 1.5 + GAP]);
  w = new Walk(pts, V_BACK, V_BACK_STAIR);
  w.g0 = Math.hypot(rear[0] - side[0], rear[1] - side[1]);
  w.T = w.time(w.L) - w.time(w.g0);
  if (cacheBack.size > 64) cacheBack.clear();
  cacheBack.set(b, w);
  return w;
}
// a pair's times for block b: pick-up start, carry start, arrival, set, back at the next spots
export function tripTimes(W, b) {
  const s = blockT(W, b), cp = carryPath(b), bp = backPath(b);
  const tc1 = s - SET, tc0 = tc1 - cp.T, tp0 = tc0 - PICK;
  return { tp0, tc0, tc1, s, tr1: s + bp.T };
}

// ---- the crew at time t ----------------------------------------------------------------
export const CREW = 2 * PAIRS + 1; // the pairs, and the overseer
export const SFIG = 7; // per man: x, y, z, yaw, pose (SPOSE), distance walked, speed (m/s)
export const SPOSE = { REST: 0, WALK: 1, CARRY: 2, LEVER: 3, KNEEL: 4, POINT: 5 };
const smooth = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));
const lerpAngle = (a, b, k) => { let d = (b - a) % (2 * Math.PI); if (d > Math.PI) d -= 2 * Math.PI; if (d < -Math.PI) d += 2 * Math.PI; return a + d * k; };
// the left shoulder of a man at (x, y, z) facing yaw, as the page draws him (src/workers.js),
// where the pole rests: 1.42 m up, 0.2 m to his left
const SH_Y = 1.42, SH_L = 0.2;
const shoulder = (o, f, out) => { out[0] = o[f] - SH_L * Math.cos(o[f + 3]); out[1] = o[f + 1] + SH_Y; out[2] = o[f + 2] + SH_L * Math.sin(o[f + 3]); return out; };
const SA = [0, 0, 0], SB = [0, 0, 0], P2 = [0, 0];
// the block a pair has on its pole: hung 0.3 m under its middle, square with the pole
function hang(o, f0, f1, h, out, k) {
  shoulder(o, f0, SA); shoulder(o, f1, SB);
  out[k] = (SA[0] + SB[0]) / 2; out[k + 1] = (SA[1] + SB[1]) / 2 - 0.3 - h / 2; out[k + 2] = (SA[2] + SB[2]) / 2;
  out[k + 3] = Math.atan2(SA[0] - SB[0], SA[2] - SB[2]);
}

// The crew at time t: CREW men, SFIG numbers each, into `out` (pair p's two men are 2p and
// 2p + 1, the overseer last); what each pair is doing, three numbers per pair into `pairs`:
// 0 nothing in hand, 1 carrying (the pole on their shoulders), 2 levering a block in; the
// index of its block in `stones` (or −1); and which of the crew is its rear man; and the blocks
// they handle into `stones` (STONE numbers each: x, y (middle), z, yaw, w, h, d). Returns the
// number of men to draw (0 outside the stair's building) and of those blocks.
export const STONE = 7;
export function stairCrewAt(W, t, out, pairs, stones) {
  const S = W.stair;
  let ns = 0;
  if (t < S.t0 || t >= S.t1) return { men: 0, stones: 0 };
  const st = stairState(W, t, CST);
  // the first block still to be set no earlier than a trip before t
  let lo = 0, hi = NB;
  while (lo < hi) { const m = (lo + hi) >> 1; if (blockT(W, m) < t - 400) lo = m + 1; else hi = m; }
  for (let p = 0; p < PAIRS; p++) {
    let b = lo + ((p - (lo % PAIRS)) + PAIRS) % PAIRS;
    if (b >= NB) b -= PAIRS;
    let T = tripTimes(W, b);
    while (t >= T.tr1 && b + PAIRS < NB) { b += PAIRS; T = tripTimes(W, b); }
    // the two men swap places each trip (the one who leads back down is in front the next time):
    // f0 is the front man of this trip, f1 the rear one
    const F = Math.floor(b / PAIRS) % 2, f0 = (2 * p + F) * SFIG, f1 = (2 * p + 1 - F) * SFIG;
    pairs[3 * p] = 0; pairs[3 * p + 1] = -1; pairs[3 * p + 2] = 2 * p + 1 - F;
    if (t >= T.tr1) { // (no block left for this pair: at the end of its last way back)
      const bp = backPath(b), yaw = bp.yaw(bp.L);
      place(bp, bp.L, st, out, f1, 0, SPOSE.REST, yaw); place(bp, bp.L - GAP, st, out, f0, 0, SPOSE.REST, yaw);
      continue;
    }
    const cp = carryPath(b), B = cp.B;
    if (t >= T.s) { // on the way back down (or standing at its end)
      const bp = backPath(b), s = bp.sAt(bp.time(bp.g0) + (t - T.s)), v = s < bp.L ? V_BACK : 0;
      const g = bp.g0 + (GAP - bp.g0) * smooth((s - bp.g0) / Math.max(1e-6, bp.L - bp.g0)), sf = Math.max(0, s - g);
      // (turning round at the start)
      const turn = smooth((t - T.s) / 1.5);
      place(bp, s, st, out, f1, v, v ? SPOSE.WALK : SPOSE.REST, lerpAngle(cp.yaw(cp.L - GAP), bp.yaw(s), turn));
      place(bp, sf, st, out, f0, v, v ? SPOSE.WALK : SPOSE.REST, lerpAngle(cp.yaw(cp.L), bp.yaw(sf), turn));
      out[f1 + 5] = s; out[f0 + 5] = sf + 0.6;
      continue;
    }
    if (t < T.tp0) { // waiting at the stockpile, as it came down the aisle
      place(cp, 0, st, out, f1, 0, SPOSE.REST, cp.yaw(GAP / 2)); place(cp, GAP, st, out, f0, 0, SPOSE.REST, cp.yaw(GAP / 2));
      continue;
    }
    if (t < T.tc0) { // taking the block off the side of the stack, onto the pole
      const a = (t - T.tp0) / PICK, yaw = cp.yaw(GAP / 2);
      place(cp, 0, st, out, f1, 0, a < 0.5 ? SPOSE.LEVER : SPOSE.CARRY, yaw); place(cp, GAP, st, out, f0, 0, a < 0.5 ? SPOSE.LEVER : SPOSE.CARRY, yaw);
      pairs[3 * p] = a >= 0.5 ? 1 : 0; pairs[3 * p + 1] = ns;
      // the block: from the top of the stack to the pole
      // (slid off the east side of the top of the stack)
      const [pp, q, i] = stackOf(b), [sx, sz] = stackAt(pp, q), k = ns * STONE;
      hang(out, f0, f1, B.h, stones, k);
      // (the height of the stack before this block is taken: the last stacks hold fewer)
      const holds = Math.min(STACK, Math.ceil((NB - pp) / PAIRS) - q * STACK);
      const e = smooth((a - 0.2) / 0.3), top = (STACK_H * Math.ceil((holds - i) / 16)) / 4;
      const x0 = sx + STACK_W / 2 - BLOCK_W / 2, y0 = top - STACK_H / 4 + B.h / 2;
      stones[k] = x0 + (stones[k] - x0) * e; stones[k + 2] = sz + (stones[k + 2] - sz) * e;
      stones[k + 1] = y0 + (stones[k + 1] - y0) * e + 0.15 * Math.sin(Math.PI * e);
      stones[k + 4] = B.w; stones[k + 5] = B.h; stones[k + 6] = B.d; ns++;
      continue;
    }
    if (t < T.tc1) { // carrying it up
      const s = cp.sAt(cp.time(GAP) + (t - T.tc0)), v = cp.L > GAP ? (cp.L - GAP) / cp.T : 0;
      place(cp, s, st, out, f0, v, SPOSE.CARRY, cp.yaw(s)); place(cp, s - GAP, st, out, f1, v, SPOSE.CARRY, cp.yaw(s - GAP));
      out[f0 + 5] = s; out[f1 + 5] = s - GAP + 0.6;
      pairs[3 * p] = 1; pairs[3 * p + 1] = ns;
      const k = ns * STONE; hang(out, f0, f1, B.h, stones, k); stones[k + 4] = B.w; stones[k + 5] = B.h; stones[k + 6] = B.d; ns++;
      continue;
    }
    // setting it: the front man steps aside and kneels, the rear man levers; the block is let
    // down and levered forward into its place
    const a = (t - T.tc1) / SET;
    place(cp, cp.L, st, out, f0, 0, SPOSE.CARRY, cp.yaw(cp.L)); place(cp, cp.L - GAP, st, out, f1, 0, a < 0.3 ? SPOSE.CARRY : SPOSE.LEVER, cp.yaw(cp.L - GAP));
    const k = ns * STONE;
    hang(out, f0, f1, B.h, stones, k); // (where it hung on arrival)
    const side = sideSpot(cp), w = smooth(a / 0.3);
    out[f0] += (side[0] - out[f0]) * w;
    out[f0 + 1] = surfaceAt(st, out[f0], out[f0 + 2]);
    out[f0 + 4] = a < 0.05 ? SPOSE.CARRY : a < 0.35 ? SPOSE.WALK : SPOSE.KNEEL; out[f0 + 6] = a > 0.05 && a < 0.3 ? 0.6 : 0; out[f0 + 5] = cp.L + w * 0.6;
    // (let down, over to its slot while still short of the row, then forward into it: never
    // across the blocks already set in the row)
    const e = smooth((a - 0.4) / 0.55), ex = smooth(e / 0.4), ez = smooth((e - 0.4) / 0.6);
    stones[k + 1] += (B.y - stones[k + 1]) * ex + 0.05 * Math.sin(Math.PI * e);
    stones[k] += (B.x - stones[k]) * ex; stones[k + 2] += (B.z - stones[k + 2]) * ez;
    stones[k + 3] = lerpAngle(stones[k + 3], 0, ex);
    stones[k + 4] = B.w; stones[k + 5] = B.h; stones[k + 6] = B.d; ns++;
    pairs[3 * p] = a < 0.3 ? 1 : 2; pairs[3 * p + 1] = ns - 1;
  }
  // the overseer
  const o = 2 * PAIRS * SFIG;
  out[o] = OVERSEER[0]; out[o + 2] = OVERSEER[1]; out[o + 1] = surfaceAt(st, out[o], out[o + 2]);
  out[o + 3] = Math.atan2(AXIS_X - OVERSEER[0], STAIR.zFoot + 10 - OVERSEER[1]); out[o + 4] = SPOSE.POINT; out[o + 5] = 0; out[o + 6] = 0;
  return { men: CREW, stones: ns };
}
const CST = {};
// one man at arc length s of a path, standing on what is built there
function place(w, s, st, out, f, v, pose, yaw) {
  w.at(s, P2);
  out[f] = P2[0]; out[f + 2] = P2[1]; out[f + 1] = surfaceAt(st, P2[0], P2[1]);
  out[f + 3] = yaw; out[f + 4] = pose; out[f + 5] = s; out[f + 6] = v;
}

// The blocks lying still: the stockpile's stacks (each as one box, as high as its tiers left)
// and the blocks of the row being laid set so far. Into `out` (STONE numbers each); returns
// how many.
export function stairStonesAt(W, t, out) {
  const S = W.stair;
  if (t < S.t0 || t >= S.t1) return 0;
  let n = 0;
  // blocks taken off the stockpile by t: those whose pick-up has begun (in order, but for
  // the last few: a pair farther away starts a little earlier)
  let lo = 0, hi = NB;
  while (lo < hi) { const m = (lo + hi) >> 1; if (blockT(W, m) < t - 200) lo = m + 1; else hi = m; }
  // (all before lo are taken: set at least 200 s before t, past any pick-up; a block set more
  // than MAX_TRIP after t is not yet taken)
  const taken = (b) => b < lo || (blockT(W, b) - MAX_TRIP <= t && tripTimes(W, b).tp0 <= t);
  for (let p = 0; p < PAIRS; p++) {
    // (the pair's blocks: p, p + PAIRS, ...; stack q holds its STACK of them from q·STACK on)
    for (let q = Math.floor(Math.floor(lo / PAIRS) / STACK); q < NSTACKS; q++) {
      const i0 = q * STACK, i1 = Math.min(Math.ceil((NB - p) / PAIRS), i0 + STACK);
      if (i1 <= i0) break;
      let left = i1 - i0;
      if (blockT(W, i0 * PAIRS + p) - MAX_TRIP <= t) { left = 0; for (let i = i0; i < i1; i++) if (!taken(i * PAIRS + p)) left++; }
      if (!left) continue;
      const [x, z] = stackAt(p, q), h = (STACK_H * Math.ceil(left / 16)) / 4, k = n * STONE;
      out[k] = x; out[k + 1] = h / 2; out[k + 2] = z; out[k + 3] = 0; out[k + 4] = STACK_W; out[k + 5] = h; out[k + 6] = STACK_W; n++;
    }
  }
  // the row being laid
  const st = stairState(W, t, CST2);
  if (st.row >= 0) for (let j = 0; j < st.part; j++) {
    const B = blockOf(ROWS[st.row].b0 + j), k = n * STONE;
    out[k] = B.x; out[k + 1] = B.y; out[k + 2] = B.z; out[k + 3] = 0; out[k + 4] = B.w; out[k + 5] = B.h; out[k + 6] = B.d; n++;
  }
  return n;
}
const CST2 = {};
// longest a pair takes from picking a block up to setting it (khufu:works checks it)
export const MAX_TRIP = 400;
export const MAX_STAIR_STONES = PAIRS * NSTACKS + SLOTS * 4 + PAIRS;

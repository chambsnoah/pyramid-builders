// The detail bubble (Phase 4): the sled gangs of the event model, drawn at the timeline's
// time. The worker sends each gang's current trip (sim/gangs.js) when it changes; every
// frame figures(trip, t) places the sled, its stone and every member of the crew, as a pure
// function of the trip and the time. So how a gang is drawn never changes where it is:
//  - near the camera (within NEAR m, up to BUDGET people) as the articulated workers of the
//    small pyramid (src/workers.js), with ropes, water jars and levers;
//  - farther out, up to FAR m, as simple figures (one instanced mesh, leaning when they pull);
//  - every sled and stone always (two instanced meshes).
// Gangs join the bubble nearest first and leave it only beyond NEAR_OUT m, so one walking
// along the edge does not flicker between the two.
// After the capstone, with the gangs gone, it draws the crew building the access stair the same
// way: pairs of men carrying blocks up it on poles, and an overseer (sim/stair.js). And the
// crews setting stones on the course being laid, four men to a stone (settersAt() in
// sim/gangs.js).
// It also draws the ramps as the gangs walk on them: the straight ramps against the middle
// of each face and the zigzag ledge above switchY, or the theory's own paths: the spiral
// ledges round the faces, or the floor of the internal ramp inside the masonry
// (rampsForDrawing() in sim/gangs.js).
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { Crowd } from '../workers.js';
import { buildTextures as buildAssetTextures, buildMaterials, buildGeometries } from '../assets.js';
import { figures, crewSpec, courseSurface, zigFloorAt, settersAt, liftCrews, SETTERS, SETTER, ACT, POSE, SLED, FIG } from './sim/gangs.js';
import { FACES } from './sim/ramps/straightZigzag.js';
import { TAN, HALF } from './data.js';
import { FIGURE } from './sim/works.js';
import { stairCrewAt, CREW, SFIG, SPOSE, STONE, PAIRS } from './sim/stair.js';

export const NEAR = 120, NEAR_OUT = 140, FAR = 700, BUDGET = 1500;

const CROWD_POSE = ['rest', 'pull', 'idle', 'pour', 'lever', 'push', 'kneel']; // by POSE
// core, casing, granite, and the capstone gilded like the pyramidion it becomes (monument.js)
const STONE_COLOR = [0xe2cd9f, 0xf4ecd8, 0x9b7f78, 0xd9b44a].map((c) => new THREE.Color(c));
const HAULING = new Set([ACT.HAUL, ACT.WAIT, ACT.TURN]);
// the stair crew's poses (SPOSE) as the crowd renderer's, and how far a simple figure leans
const STAIR_POSE = ['rest', 'idle', 'carryShoulder', 'lever', 'kneel', 'point'];
const STAIR_LEAN = [0, 0, 0.05, 0.3, 0.35, 0];
const STAIR_COLOR = new THREE.Color(0xf2e6cc); // (the stair's stone, monument.js)
const STAIR_KEY = 1e9; // crowd owner keys of the stair crew (gangs use g·1000 + j)
const SET_KEY = 2e9, MAX_SET = 240, MAX_LIFT = 80; // the crews setting stones on the course: owner keys, most drawn

// a sled 1 m wide and 1 m long (scaled per gang), 0.22 m high: two runners and crossbars
function sledGeometry() {
  const parts = [];
  for (const x of [-0.42, 0.42]) parts.push(new THREE.BoxGeometry(0.12, 0.16, 1.0).translate(x, 0.08, 0));
  for (const z of [-0.4, -0.13, 0.13, 0.4]) parts.push(new THREE.BoxGeometry(1.0, 0.06, 0.12).translate(0, 0.19, z));
  // upturned nose of the runners
  for (const x of [-0.42, 0.42]) parts.push(new THREE.BoxGeometry(0.12, 0.1, 0.12).translate(x, 0.2, 0.52));
  return mergeGeometries(parts.map((g) => g.toNonIndexed()));
}
// a man seen from afar: body, kilt and head, 1.82 m, with vertex colours (FIGURE in sim/works.js)
export function farFigureGeometry() {
  const paint = (g, c) => { const col = new THREE.Color(c), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) col.toArray(a, i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g.toNonIndexed(); };
  return mergeGeometries(FIGURE.map((p) => paint((p.sphere ? new THREE.SphereGeometry(...p.sphere) : new THREE.CylinderGeometry(...p.cyl)).translate(...p.at), p.color)));
}

const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), E3 = new THREE.Euler(0, 0, 0, 'YXZ'), V = new THREE.Vector3(), SC = new THREE.Vector3();
const A = new THREE.Vector3(), B = new THREE.Vector3();

export class Bubble {
  constructor(scene) {
    this.scene = scene;
    this.trips = []; this.bufs = []; this.acts = [];
    this.surf = null; this.surfSig = ''; this.surfL = null; this.surfC = null; this.surfBase = ''; // the course being laid, as gangs walk on it (setCourse, surfaceAt)
    this.inside = new Set(); // gangs drawn as articulated workers
    this.crowd = null; // made on first use (it builds the small pyramid's textures)
    this.ramps = null; this.rampKey = null; this.visible = true;
    // the crew building the access stair (setStair): men, what each pair does, the blocks they carry
    this.stairW = null; this.gangsEnd = Infinity; this.crew = new Float32Array(CREW * SFIG); this.crewPairs = new Int16Array(PAIRS * 3);
    this.crewStones = new Float32Array(PAIRS * STONE); this.crewN = 0; this.crewNear = false;
    this.stonesV = null; this.setMen = new Float32Array((MAX_SET + MAX_LIFT) * SETTERS * SETTER); this.setSt = new Float32Array((MAX_SET + MAX_LIFT) * 4); this.setNear = [];
    this.info = { gangs: 0, near: 0, workers: 0, far: 0, ms: 0 };

    this.sleds = new THREE.InstancedMesh(sledGeometry(), new THREE.MeshStandardMaterial({ color: 0x8a6a48, roughness: 0.9 }), 256);
    this.stones = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ roughness: 0.85 }), 256);
    this.stones.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(256 * 3), 3);
    this.far = new THREE.InstancedMesh(farFigureGeometry(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }), 3000);
    for (const m of [this.sleds, this.stones, this.far]) { m.count = 0; m.frustumCulled = false; scene.add(m); }
    this.sleds.castShadow = this.stones.castShadow = true; this.sleds.receiveShadow = this.stones.receiveShadow = true;
    this.sleds.name = 'sleds'; this.stones.name = 'stones'; this.far.name = 'far-figures';

    // mud brick and rubble, a little darker than the casing
    this.rampMat = new THREE.MeshStandardMaterial({ color: 0xd2b78c, roughness: 1, flatShading: true, side: THREE.DoubleSide });
    this.rampMesh = null;
  }

  // gangs: the `gangs` field of a worker reply
  apply(gangs) {
    if (gangs.ramps) this.setRamps(gangs.ramps);
    for (const trip of gangs.trips) {
      const n = SLED + crewSpec(trip.kind, trip.crew).n * FIG;
      if (!this.bufs[trip.g] || this.bufs[trip.g].length !== n) this.bufs[trip.g] = new Float32Array(n);
      this.trips[trip.g] = trip;
    }
  }
  reset() { this.trips = []; this.bufs = []; this.inside.clear(); this.rampKey = null; this.surf = null; this.surfSig = ''; this.surfL = null; this.surfC = null; this.surfBase = ''; }
  // the course being laid as drawn (WorkingCourse): people stand on its stones (courseSurface)
  setCourse(layout, course) {
    this.surfL = layout; this.surfC = course;
    this.surfBase = course && layout ? `${course.ci}:${course.gClaim.join(',')}:${course.tClaim.join(',')}:${course.heavyState.join('')}` : '';
  }
  // that surface at time t: a stone on its way to its place stands there once it has arrived,
  // which can happen between two replies of the worker (with the claims unchanged)
  surfaceAt(t) {
    const L = this.surfL, c = this.surfC;
    let sig = this.surfBase || '';
    if (sig && c.work) for (const w of c.work) if (w[3] > t) sig += `;${w[0]},${w[1]},${w[2]}`;
    if (sig !== this.surfSig) { this.surfSig = sig; this.surf = sig ? courseSurface(L, { ...c, t }) : null; }
    return this.surf;
  }
  // the stones lying at the landings and being set (stonesView() in sim/view.js): for the crews
  // setting them
  setStones(v) { this.stonesV = v; }
  // the gangs shown or not (not once the build is done); the stair crew is drawn either way
  setVisible(on) {
    this.visible = on;
    this.sleds.visible = on;
    if (this.rampMesh) this.rampMesh.visible = on;
  }
  // the works schedule (sim/works.js), for the crew building the access stair (from the end of
  // the build, when the gangs are done)
  setStair(W) { this.stairW = W && W.stair ? W : null; this.gangsEnd = this.stairW ? this.stairW.stair.t0 : Infinity; }

  makeCrowd() {
    buildAssetTextures(); buildMaterials(); buildGeometries();
    const before = new Set(this.scene.children);
    this.crowd = new Crowd(this.scene, BUDGET, { ropes: 4000, poles: 600 });
    this.crowdMeshes = this.scene.children.filter((o) => !before.has(o));
    for (let i = 0; i < BUDGET; i++) this.crowd.add({ visible: false, dist: 0, spd: 0, owner: -1 });
  }

  // ---- ramps --------------------------------------------------------------------------
  setRamps(r) {
    if (r.key === this.rampKey) return;
    this.rampKey = r.key;
    this.lifts = r.done ? null : r.lifts;
    if (this.rampMesh) { this.scene.remove(this.rampMesh); this.rampMesh.geometry.dispose(); this.rampMesh = null; }
    if (r.done) return;
    const pos = [];
    const P = (f, rr, u, y) => { const [n, t] = FACES[f]; return [n[0] * rr + t[0] * u, y, n[1] * rr + t[1] * u]; };
    // two triangles, wound so that they face `up` (the side a light should hit)
    const tri = (a, b, c, up) => {
      const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
      const n = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
      if (n[0] * up[0] + n[1] * up[1] + n[2] * up[2] < 0) pos.push(...a, ...c, ...b); else pos.push(...a, ...b, ...c);
    };
    const UP = [0, 1, 0];
    const quad = (a, b, c, d, up = UP) => { tri(a, b, c, up); tri(a, c, d, up); };
    if (r.Y > 0) for (let f = 0; f < 4; f++) {
      // stations from the inner end of the 1:1 drop to the foot, with the height at each
      const st = [[r.hr - r.Y, 0], [r.hr, r.Y], [r.hr + r.plat, r.Y], [r.F, 0]];
      // (the sides at 1:1 all the way down to the ground: each side between two stations is then
      // one plane, with no crease where the landing on top meets the slope)
      const sec = ([rr, a]) => [P(f, rr, -(r.w / 2 + a + 0.3), -0.3), P(f, rr, -r.w / 2, a), P(f, rr, r.w / 2, a), P(f, rr, r.w / 2 + a + 0.3, -0.3)];
      for (let i = 0; i < 3; i++) {
        const s0 = sec(st[i]), s1 = sec(st[i + 1]);
        for (let k = 0; k < 3; k++) quad(s0[k], s1[k], s1[k + 1], s0[k + 1]);
      }
    }
    // a theory's own ledge (the spiral): a ledge zw wide along the path, with its outer side
    // built down to the face; the internal ramp: just its floor, a slab inside the masonry
    const ledge = (p, w, inside) => {
      const h = w / 2, done = []; // (the flights already drawn, below this one)
      // what the outer side of a flight comes down onto at o: the face, or a flight below whose
      // ledge is under it there (near the top the flights are short and close together: built
      // down to the face, each would cut through the one below)
      const floorAt = (o) => {
        let y = TAN * (HALF - Math.max(Math.abs(o[0]), Math.abs(o[2])));
        for (const f of done) {
          const t = ((o[0] - f.a[0]) * f.dx + (o[2] - f.a[2]) * f.dz) / (f.L * f.L);
          if (t < 0 || t > 1 || Math.abs((o[0] - f.a[0]) * f.px + (o[2] - f.a[2]) * f.pz) > h) continue;
          const top = f.a[1] + (f.b[1] - f.a[1]) * t;
          if (top < o[1] - 0.05) y = Math.max(y, top);
        }
        return Math.min(y, o[1] - 0.05);
      };
      for (let i = 0; i + 5 < p.length; i += 3) {
        const a = [p[i], p[i + 1], p[i + 2]], b = [p[i + 3], p[i + 4], p[i + 5]];
        const dx = b[0] - a[0], dz = b[2] - a[2], L = Math.hypot(dx, dz);
        if (L < 1e-6) continue;
        let px = -dz / L, pz = dx / L;
        if (px * (a[0] + b[0]) + pz * (a[2] + b[2]) < 0) { px = -px; pz = -pz; } // p points away from the pyramid's axis
        const ai = [a[0] - px * h, a[1], a[2] - pz * h], ao = [a[0] + px * h, a[1], a[2] + pz * h];
        const bi = [b[0] - px * h, b[1], b[2] - pz * h], bo = [b[0] + px * h, b[1], b[2] + pz * h];
        quad(ai, bi, bo, ao);
        // the outer side, built down to what is under it (in 2 m pieces)
        const at = (k) => [ao[0] + (bo[0] - ao[0]) * k, ao[1] + (bo[1] - ao[1]) * k, ao[2] + (bo[2] - ao[2]) * k];
        const down = (q) => [q[0], inside ? q[1] - 0.4 : floorAt(q), q[2]];
        const n = inside ? 1 : Math.max(1, Math.ceil(L / 2));
        let q0 = ao, d0 = down(ao);
        const ad = d0;
        for (let k = 1; k <= n; k++) {
          const q1 = at(k / n), d1 = down(q1);
          quad(q0, q1, d1, d0, [px, 0, pz]);
          q0 = q1; d0 = d1;
        }
        const bd = d0;
        // the ends of each flight, closed down to what is under them
        const L2 = [dx / L, 0, dz / L];
        tri(ai, ao, ad, [-L2[0], 0, -L2[2]]);
        tri(bi, bo, bd, L2);
        done.push({ a, b, dx, dz, L, px, pz });
        // inside the masonry: where its roof thins out near the top of the built courses, the
        // gallery is a trench open to the sky (rampTrench() in sim/view.js), walled up to that top
        if (inside && r.built > 0 && Math.max(a[1], b[1]) > r.built - r.clear && Math.min(a[1], b[1]) < r.built) {
          const k = (y) => (b[1] - a[1] > 1e-9 ? Math.min(1, Math.max(0, (y - a[1]) / (b[1] - a[1]))) : 0);
          const k0 = k(r.built - r.clear), k1 = k(r.built);
          const at = (q, kk, off) => [q[0] + dx * kk + px * off, a[1] + (b[1] - a[1]) * kk, q[2] + dz * kk + pz * off];
          for (const side of [-1, 1]) {
            const f0 = at(a, k0, side * h), f1 = at(a, k1, side * h);
            quad(f0, f1, [f1[0], r.built, f1[2]], [f0[0], r.built, f0[2]], [-side * px, 0, -side * pz]);
          }
        }
      }
    };
    // the zigzag: its flights and switchback landings (zigPieces() in sim/gangs.js), each
    // built down to the face, or to the top of the piece under it
    if (r.zig) {
      const all = r.zig.flat(), floorAt = (o) => zigFloorAt(all, o[0], o[1], o[2]);
      for (const q of all) {
        const c = [0, 1, 2, 3].map((k) => [q[3 * k], q[3 * k + 1], q[3 * k + 2]]);
        const mx = (c[0][0] + c[1][0] + c[2][0] + c[3][0]) / 4, mz = (c[0][2] + c[1][2] + c[2][2] + c[3][2]) / 4;
        quad(c[0], c[1], c[2], c[3]);
        // (underneath, closed where it stands clear of a ledge below)
        const f = c.map((q) => [q[0], floorAt(q), q[2]]);
        quad(f[0], f[1], f[2], f[3], [0, -1, 0]);
        for (let k = 0; k < 4; k++) {
          const a = c[k], b = c[(k + 1) % 4], out = [(a[0] + b[0]) / 2 - mx, 0, (a[2] + b[2]) / 2 - mz];
          // (in 2 m pieces; a short side, of a step of the lifting stair, finer: it comes down
          // to the face and to the step below)
          const len = Math.hypot(b[0] - a[0], b[2] - a[2]), n = Math.max(1, Math.ceil(len / (len < 2 ? 0.1 : 2)));
          let q0 = a, d0 = [a[0], floorAt(a), a[2]];
          for (let j = 1; j <= n; j++) {
            const q1 = [a[0] + (b[0] - a[0]) * (j / n), a[1] + (b[1] - a[1]) * (j / n), a[2] + (b[2] - a[2]) * (j / n)], d1 = [q1[0], floorAt(q1), q1[2]];
            quad(q0, q1, d1, d0, out);
            q0 = q1; d0 = d1;
          }
        }
      }
    }
    if (r.ledges) r.ledges.forEach((p) => ledge(p, r.lw, r.inside));
    if (!pos.length) return;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.computeVertexNormals();
    this.rampMesh = new THREE.Mesh(g, this.rampMat);
    this.rampMesh.castShadow = true; this.rampMesh.receiveShadow = true; this.rampMesh.name = 'ramps';
    this.rampMesh.visible = this.visible;
    this.scene.add(this.rampMesh);
  }

  // ---- every frame ----------------------------------------------------------------------
  // t: the timeline's time; cam: the camera (its position decides the bubble); gangs: whether
  // to place the gangs (by default, until the end of the build; the page passes whether they
  // are shown). The stair's crew is placed either way.
  update(t, cam, dt, gangs = t <= this.gangsEnd) {
    const t0 = performance.now();
    const cx = cam.position.x, cy = cam.position.y, cz = cam.position.z;
    let ns = 0, nst = 0, nfar = 0, people = 0;
    const near = [];
    const S = this.sleds, St = this.stones, F = this.far, surf = this.surfaceAt(t);
    for (let g = 0; g < (gangs ? this.trips.length : 0); g++) {
      const trip = this.trips[g];
      if (!trip || trip.away) continue; // (a levy gang off site)
      const o = this.bufs[g];
      const tok = figures(trip, t, o, 0, surf);
      this.acts[g] = tok.act;
      const L = trip.load;
      // sled and stone
      E3.set(o[4], o[3], 0);
      Q.setFromEuler(E3);
      M4.compose(V.set(o[0], o[1], o[2]), Q, SC.set((L ? L[0] : 1.2) + 0.35, 1, (L ? L[2] : 1.8) + 0.8));
      S.setMatrixAt(ns++, M4);
      if (L && o[8]) {
        // the stone has its own heading (a roof beam keeps pointing across its opening while
        // the crew turn round); it never pitches off the sled's slope except on the sled
        if (o[9] !== o[3]) { E3.set(0, o[9], 0); Q.setFromEuler(E3); }
        M4.compose(V.set(o[5], o[6], o[7]), Q, SC.set(L[0], L[1], L[2]));
        St.setMatrixAt(nst, M4); St.setColorAt(nst, STONE_COLOR[L[3]]); nst++;
      }
      const d = Math.hypot(o[0] - cx, o[1] - cy, o[2] - cz);
      const n = (o.length - SLED) / FIG;
      people += n;
      if (d < (this.inside.has(g) ? NEAR_OUT : NEAR)) near.push([d, g, n]);
      else if (d < FAR) nfar = this.simpleFigures(o, n, nfar);
    }
    // the stair crew: the blocks on their poles; the men near (articulated) or far (simple)
    const crew = this.crew, cr = this.stairW ? stairCrewAt(this.stairW, t, crew, this.crewPairs, this.crewStones) : { men: 0, stones: 0 };
    this.crewN = cr.men;
    for (let k = 0; k < cr.stones && nst < St.instanceMatrix.count; k++) {
      const o = k * STONE, c = this.crewStones;
      E3.set(0, c[o + 3], 0); Q.setFromEuler(E3);
      M4.compose(V.set(c[o], c[o + 1], c[o + 2]), Q, SC.set(c[o + 4], c[o + 5], c[o + 6]));
      St.setMatrixAt(nst, M4); St.setColorAt(nst, STAIR_COLOR); nst++;
    }
    let crewD = Infinity;
    for (let j = 0; j < cr.men; j++) crewD = Math.min(crewD, Math.hypot(crew[j * SFIG] - cx, crew[j * SFIG + 1] - cy, crew[j * SFIG + 2] - cz));
    this.crewNear = cr.men > 0 && crewD < (this.crewNear ? NEAR_OUT : NEAR);
    if (cr.men && !this.crewNear && crewD < FAR) for (let j = 0; j < cr.men && nfar < F.instanceMatrix.count; j++) {
      const f = j * SFIG, pose = crew[f + 4];
      E3.set(STAIR_LEAN[pose], crew[f + 3], 0); Q.setFromEuler(E3);
      M4.compose(V.set(crew[f], crew[f + 1] - (pose === SPOSE.KNEEL ? 0.4 : 0), crew[f + 2]), Q, SC.set(1, 1, 1));
      F.setMatrixAt(nfar++, M4);
    }
    // the crews setting stones on the course: near, articulated (with the gangs, in the budget);
    // farther, simple figures
    // (and the crews on the lifting stairs above the zigzags' top, liftCrews)
    const SM = this.setMen, SS = this.setSt, setNear = [];
    const nset = gangs ? liftCrews(this.lifts, SM, SS, settersAt(this.stonesV, t, SM, SS, surf, MAX_SET), MAX_SET + MAX_LIFT) : 0;
    for (let c = 0; c < nset; c++) {
      const d = Math.hypot(SS[4 * c] - cx, SS[4 * c + 1] - cy, SS[4 * c + 2] - cz);
      if (d < NEAR) { setNear.push([d, c]); continue; }
      if (d < FAR) for (let j = 0; j < SETTERS && nfar < F.instanceMatrix.count; j++) {
        const f = (c * SETTERS + j) * SETTER, pose = SM[f + 4];
        E3.set(pose === POSE.PUSH ? 0.55 : pose === POSE.LEVER ? 0.3 : 0, SM[f + 3], 0); Q.setFromEuler(E3);
        M4.compose(V.set(SM[f], SM[f + 1] - (pose === POSE.KNEEL ? 0.4 : 0), SM[f + 2]), Q, SC.set(1, 1, 1));
        F.setMatrixAt(nfar++, M4);
      }
    }
    setNear.sort((a, b) => a[0] - b[0]);
    S.count = ns; St.count = nst;
    S.instanceMatrix.needsUpdate = true; St.instanceMatrix.needsUpdate = true; if (St.instanceColor) St.instanceColor.needsUpdate = true;

    // the bubble: nearest first, gangs already in it before others at the same distance
    near.sort((a, b) => a[0] - b[0]);
    const inside = new Set();
    let used = 0;
    for (const [, g, n] of near) {
      if (used + n > BUDGET) {
        // over the budget: drawn as simple figures instead
        nfar = this.simpleFigures(this.bufs[g], n, nfar);
        continue;
      }
      inside.add(g); used += n;
    }
    this.inside = inside;

    const crewNear = this.crewNear && used + cr.men <= BUDGET, gangWorkers = used;
    if (crewNear) used += cr.men;
    // (setting crews over the budget: simple figures)
    this.setNear = [];
    for (const [, c] of setNear) {
      if (used + SETTERS <= BUDGET) { this.setNear.push(c); used += SETTERS; continue; }
      for (let j = 0; j < SETTERS && nfar < F.instanceMatrix.count; j++) {
        const f = (c * SETTERS + j) * SETTER;
        E3.set(0, SM[f + 3], 0); Q.setFromEuler(E3); M4.compose(V.set(SM[f], SM[f + 1], SM[f + 2]), Q, SC.set(1, 1, 1)); F.setMatrixAt(nfar++, M4);
      }
    }
    F.count = nfar; F.instanceMatrix.needsUpdate = true;
    if ((inside.size || crewNear || this.setNear.length) && !this.crowd) this.makeCrowd();
    if (this.crowd) this.drawCrowd(inside, dt, crewNear ? cr.men : 0);
    this.info = { gangs: this.trips.filter(Boolean).length, people, near: inside.size, workers: gangWorkers, far: nfar, stairCrew: cr.men, stairNear: crewNear, setters: nset * SETTERS, settersNear: this.setNear.length * SETTERS, t, ms: performance.now() - t0 };
  }

  // the n people of one gang (figures() output o) as simple figures from instance `at` on;
  // returns the next free instance. One transform whatever the reason a gang is drawn this way.
  simpleFigures(o, n, at) {
    const F = this.far;
    for (let j = 0; j < n && at < F.instanceMatrix.count; j++) {
      const f = SLED + j * FIG, pose = o[f + 4];
      const lean = pose === POSE.PULL ? 0.42 : pose === POSE.PUSH ? 0.55 : pose === POSE.LEVER || pose === POSE.POUR ? 0.3 : 0;
      E3.set(lean, o[f + 3], 0); Q.setFromEuler(E3);
      M4.compose(V.set(o[f], o[f + 1] - (pose === POSE.KNEEL ? 0.4 : 0), o[f + 2]), Q, SC.set(1, 1, 1));
      F.setMatrixAt(at++, M4);
    }
    return at;
  }

  drawCrowd(inside, dt, crewN = 0) {
    const W = this.crowd.workers;
    let k = 0;
    const order = [...inside].sort((a, b) => a - b);
    for (const g of order) {
      const o = this.bufs[g], trip = this.trips[g], spec = crewSpec(trip.kind, trip.crew);
      for (let j = 0; j < spec.n; j++) {
        const w = W[k++], f = SLED + j * FIG, key = g * 1000 + j;
        if (w.owner !== key) { w.owner = key; w.ang = null; w.act = (j * 0.37) % 6; }
        w.visible = !(this.hideMan && this.hideMan[0] === g && this.hideMan[1] === j); // (the man the camera sees through)
        w.pos.set(o[f], o[f + 1], o[f + 2]);
        w.yaw = o[f + 3];
        const pose = o[f + 4];
        const extra = j - spec.pullers;
        w.pose = CROWD_POSE[pose] || 'idle';
        w.item = extra >= 0 && extra < spec.pourers ? 'waterjar' : null;
        w.dist = o[f + 5]; w.spd = o[f + 6];
      }
    }
    // the stair crew, after the gangs
    const crewBase = k, crew = this.crew;
    for (let j = 0; j < crewN; j++) {
      const w = W[k++], f = j * SFIG, key = STAIR_KEY + j;
      if (w.owner !== key) { w.owner = key; w.ang = null; w.act = (j * 0.37) % 6; }
      w.visible = true;
      w.pos.set(crew[f], crew[f + 1], crew[f + 2]);
      w.yaw = crew[f + 3]; w.pose = STAIR_POSE[crew[f + 4]] || 'idle'; w.item = null;
      w.dist = crew[f + 5]; w.spd = crew[f + 6];
    }
    // the crews setting stones near the camera
    const setBase = k, SM = this.setMen;
    for (const c of this.setNear) for (let j = 0; j < SETTERS; j++) {
      const w = W[k++], f = (c * SETTERS + j) * SETTER, key = SET_KEY + c * SETTERS + j;
      if (w.owner !== key) { w.owner = key; w.ang = null; w.act = (j * 0.37) % 6; }
      w.visible = true;
      w.pos.set(SM[f], SM[f + 1], SM[f + 2]);
      w.yaw = SM[f + 3]; w.pose = CROWD_POSE[SM[f + 4]] || 'idle'; w.item = null;
      w.dist = SM[f + 5]; w.spd = SM[f + 6];
    }
    for (let i = k; i < W.length; i++) if (W[i].visible) { W[i].visible = false; W[i].owner = -1; }
    this.crowd.update(dt);
    this.crowd.render(dt);
    // the stair crew's poles: on the two men's shoulders while they carry a block (with a short
    // rope down to it), from the rear man's hands under its back edge while he levers it in
    for (let p = 0; p < PAIRS && crewN; p++) {
      const state = this.crewPairs[p * 3], si = this.crewPairs[p * 3 + 1], c = this.crewStones, o = si * STONE;
      const a = W[crewBase + 2 * p], b = W[crewBase + 2 * p + 1];
      if (state === 1) {
        this.crowd.segment('pole', a.shoulder, b.shoulder);
        if (si >= 0) { A.copy(a.shoulder).add(b.shoulder).multiplyScalar(0.5); B.set(c[o], c[o + 1] + c[o + 5] / 2, c[o + 2]); this.crowd.segment('rope', A, B); }
      } else if (state === 2 && si >= 0) {
        const r = W[crewBase + this.crewPairs[p * 3 + 2]];
        B.set(c[o], c[o + 1] - c[o + 5] / 2 + 0.05, c[o + 2] - c[o + 6] / 2);
        this.crowd.segment('pole', A.copy(r.handL).add(r.handR).multiplyScalar(0.5), B);
      }
    }
    // the setters' levers: from a man's hands to the foot of the stone's side nearest him
    this.setNear.forEach((c, i) => {
      const SS = this.setSt, x = SS[4 * c], y = SS[4 * c + 1], z = SS[4 * c + 2], h = SS[4 * c + 3];
      for (let j = 0; j < SETTERS; j++) {
        const w = W[setBase + i * SETTERS + j];
        if (w.pose !== 'lever') continue;
        const dx = w.pos.x - x, dz = w.pos.z - z, d = Math.hypot(dx, dz) || 1;
        B.set(x + (dx / d) * h, y + 0.08, z + (dz / d) * h);
        this.crowd.segment('pole', A.copy(w.handL).add(w.handR).multiplyScalar(0.5), B);
      }
    });
    // ropes from the sled's nose through each file of pullers, and lever poles
    k = 0;
    for (const g of order) {
      const o = this.bufs[g], trip = this.trips[g], spec = crewSpec(trip.kind, trip.crew), act = this.acts[g];
      const base = k;
      k += spec.n;
      const fx = Math.sin(o[3]), fz = Math.cos(o[3]), half = ((trip.load ? trip.load[2] : 1.8) + 0.8) / 2;
      // ropes only while the gang is on the move or standing ready to pull
      if (HAULING.has(act)) for (let j = 0; j < spec.files; j++) {
        // the nose of the sled, a little to the side of the file (left of travel is (cos, −sin))
        A.set(o[0] + fx * half + fz * spec.lat[j] * 0.5, o[1] + 0.25, o[2] + fz * half - fx * spec.lat[j] * 0.5);
        for (let r = 0; r < spec.ranks; r++) {
          const w = W[base + r * spec.files + j];
          // (not to the front ranks that have stepped back beside the sled at the landing)
          if ((w.pos.x - o[0]) * fx + (w.pos.z - o[2]) * fz < half) break;
          B.copy(w.handL).add(w.handR).multiplyScalar(0.5);
          this.crowd.segment('rope', A, B);
          A.copy(B);
        }
      }
      for (let e = spec.pourers; e < spec.extra; e++) {
        const w = W[base + spec.pullers + e];
        if (w.pose !== 'lever') continue;
        B.set(o[0] - fx * half * 0.9, o[1] + 0.05, o[2] - fz * half * 0.9);
        this.crowd.segment('pole', B, A.copy(w.handL).add(w.handR).multiplyScalar(0.5));
      }
    }
    this.crowd.flush();
  }

  // where gang g's sled is now (for following it with the camera)
  // (a levy gang off site is not drawn, so it has no place to follow)
  sledAt(g, out) { const o = this.bufs[g]; return o && !this.trips[g]?.away ? out.set(o[0], o[1], o[2]) : null; }
  // the working gang nearest to p (or any gang if none is working)
  nearestGang(p) {
    let best = -1, bd = Infinity;
    for (let pass = 0; pass < 2 && best < 0; pass++) {
      for (let g = 0; g < this.trips.length; g++) {
        const o = this.bufs[g];
        if (!o || this.trips[g]?.away || (pass === 0 && (this.acts[g] === ACT.IDLE || this.acts[g] === undefined))) continue;
        const d = Math.hypot(o[0] - p.x, o[2] - p.z);
        if (d < bd) { bd = d; best = g; }
      }
    }
    return best;
  }
}

// The Khufu timeline: scrubbing across the whole build, stepping by days and months,
// playing, the milestone marks, and the statistics panel checked against the event model
// run here in Node (the same seed and code as the page's worker).
import { test, expect, openKhufu, seekTo } from './fixtures.mjs';
import { runFull, DAY, MONTH_DAYS } from '../../src/khufu/sim/index.js';
import { seeker, viewState } from '../../src/khufu/sim/view.js';
import { STAIR, ENTRANCE_Y } from '../../src/khufu/data.js';
import { stairState, CREW } from '../../src/khufu/sim/stair.js';

const fmt = (n) => Math.round(n).toLocaleString('en-US');
let at = null;
const modelView = (t) => { at ||= seeker(runFull({ seed: 1 })); return viewState(at.seekTo(t)); };

// scrub as the range input does: drag (input events), then let go (change)
async function scrubTo(page, day) {
  await page.evaluate((day) => {
    const s = document.querySelector('#scrub');
    s.value = String(day); s.dispatchEvent(new Event('input', { bubbles: true }));
    s.value = String(day); s.dispatchEvent(new Event('change', { bubbles: true }));
  }, day);
  await page.waitForFunction((day) => __khufu.state?.day === day && !__khufu.client.busy, day);
}

test('scrubbing across the build: courses rise, and the statistics panel matches the model', async ({ page }) => {
  const run = await openKhufu(page);
  const last = Math.floor(run.endT / DAY);
  let prev = { built: -1, blocks: -1 };
  const forward = [0, 7, 260, 1100, 2400, 3300, 4100, 5000, last - 1];
  for (const day of [...forward, 2000, 40]) { // then back again
    await scrubTo(page, day);
    const v = modelView(day * DAY);
    const got = await page.evaluate(() => ({ built: __khufu.state.built, blocks: __khufu.state.blocksSet, shown: __khufu.monument.built, scrub: +document.querySelector('#scrub').value }));
    expect(got.scrub).toBe(day);
    expect(got.blocks, `day ${day}: blocks in the page's model`).toBe(v.blocksSet);
    expect(got.built).toBe(v.built);
    expect(got.shown, `day ${day}: courses drawn`).toBe(Math.min(v.built, 215));
    if (forward.includes(day)) { expect(got.blocks).toBeGreaterThan(prev.blocks); expect(got.built).toBeGreaterThanOrEqual(prev.built); prev = got; }
    // the panel, as text
    await expect(page.locator('#sBlocks')).toHaveText(`${fmt(v.blocksSet)} of 2,295,833 blocks`);
    await expect(page.locator('#sWork')).toHaveText(`about ${fmt(v.workforce)} people on site`);
    const rows = await page.locator('#sGangs tr').evaluateAll((trs) => trs.map((tr) => [...tr.querySelectorAll('td')].map((td) => +td.textContent)));
    expect(rows, `day ${day}: gangs out / back / waiting`).toEqual([v.gangs.giza, v.gangs.tura, v.gangs.heavy].map((a) => [a[1], a[2], a[0]]));
    await expect(page.locator('#sStocks b').first()).toHaveText(fmt(v.quarry.stock));
    if (v.course) await expect(page.locator('#sCourse')).toContainText(`${fmt(v.course.total - v.course.left)} of ${fmt(v.course.total)} set`);
    const q = v.queues.slice(0, 5).map((r) => [r.name, r.waiting]);
    const qs = await page.locator('#sQueues tr:not(.dim)').evaluateAll((trs) => trs.map((tr) => [tr.querySelector('th').textContent, +tr.querySelector('td').textContent]));
    expect(qs, `day ${day}: longest queues`).toEqual(q);
  }
});

test('stepping by days and months, and the milestone marks', async ({ page }) => {
  await openKhufu(page);
  await scrubTo(page, 1000);
  const day = () => page.evaluate(() => __khufu.state.day);
  for (const [btn, d] of [['#nextDay', 1001], ['#nextDay', 1002], ['#prevDay', 1001], ['#nextMonth', 1001 + MONTH_DAYS], ['#prevMonth', 1001], ['#prevMonth', 1001 - MONTH_DAYS]]) {
    await page.click(btn);
    await page.waitForFunction((d) => __khufu.state.day === d && !__khufu.client.busy, d);
    expect(await day()).toBe(d);
  }
  await page.keyboard.press('ArrowRight');
  await page.waitForFunction((d) => __khufu.state.day === d, 1001 - MONTH_DAYS + 1);
  await page.keyboard.press('Shift+ArrowLeft');
  await page.waitForFunction((d) => __khufu.state.day === d, 1001 - 2 * MONTH_DAYS + 1);
  await page.click('#toStart');
  await page.waitForFunction(() => __khufu.state.day === 0);
  // each milestone mark jumps to its time
  const marks = page.locator('#marks > *');
  const n = await marks.count();
  expect(n).toBeGreaterThan(8);
  const ms = await page.evaluate(() => __khufu.summary.milestones.map((m) => m.t));
  for (const i of [0, Math.floor(n / 2), n - 1]) {
    await marks.nth(i).dispatchEvent('click');
    await page.waitForFunction((t) => __khufu.state.t === Math.min(t, __khufu.summary.endT) && __khufu.timeline.t === t, ms[i]); // (the last: the access stair, after the build)
  }
});

// The access stair is built after the capstone, once the ramps are down: not there while
// the pyramid is built, then layer by layer, each from the face outward, drawn and walked on
// as far as it is laid, by a crew carrying its blocks up from a stockpile at its foot.
test('the access stair is built after the capstone, and is walked on as far as it is built', async ({ page }) => {
  const run = await openKhufu(page);
  const S = await page.evaluate(() => ({ finishT: __khufu.summary.finishT, done: __khufu.summary.works.stair.done, max: +document.querySelector('#scrub').max }));
  const W = { stair: await page.evaluate(() => __khufu.summary.works.stair) };
  expect(S.finishT).toBeGreaterThan(run.endT + 10 * DAY);
  expect(S.max, 'the scrub bar runs on to the finished stair').toBe(Math.ceil(S.finishT / DAY));
  // on the stair's axis, a quarter of the way up its flight (out beyond the pyramid's foot);
  // its tread there
  const P = { x: (STAIR.x0 + STAIR.x1) / 2, z: STAIR.zFoot + (STAIR.zTop - STAIR.zFoot) / 4 };
  const tread = STAIR.columns.find(([za, zb]) => P.z >= za && P.z < zb)[2];
  // (the frame loop sets the stair from the timeline's time: wait for a frame at t to show y)
  // (and with it the crew building it: how many men the bubble places, and the blocks lying
  // still, the stockpile and those of the row being laid)
  // (the bubble and the special works say which time they were last placed for: a frame at t)
  const look = (t, y) => page.waitForFunction(({ t, y }) => __khufu.timeline.t === t && !__khufu.client.busy && __khufu.monument.stairY === y && __khufu.works.info.t === t && __khufu.bubble.info.t === t, { t, y }).then(() => page.evaluate(({ x, z }) => {
    const col = __khufu.collision.column(x, z), M = __khufu.monument;
    return { shown: M.stair.visible, y: M.stairY, top: col[col.length - 1].y1, crew: __khufu.bubble.info.stairCrew, lying: __khufu.works.info.stairStones };
  }, P));
  // the default view (the end of the timeline): finished, the crew and its stockpile gone
  let r = await look(S.finishT, ENTRANCE_Y);
  expect(r).toEqual({ shown: true, y: ENTRANCE_Y, top: expect.closeTo(tread, 0), crew: 0, lying: 0 });
  // while the pyramid is built: no stair, the ground, no crew; the moment the capstone is set,
  // the crew begins (the stockpile is there as the ramps come down), the stair not yet
  for (const [t, crew] of [[run.endT - DAY, 0], [run.endT, CREW]]) {
    await seekTo(page, t);
    r = await look(t, 0);
    expect(r, `day ${(t / DAY).toFixed(1)}`).toEqual({ shown: false, y: 0, top: expect.closeTo(0, 0), crew, lying: expect.any(Number) });
    expect(r.lying > 0, 'the stockpile').toBe(crew > 0);
  }
  // part-built: its third layer is up, cut off flat at its height, and walked on there; the
  // crew at work, the stockpile by the foot
  const [yMid, tMid] = S.done[2];
  expect(yMid).toBeLessThan(tread);
  await seekTo(page, tMid + 60);
  r = await look(tMid + 60, yMid);
  expect(r).toEqual({ shown: true, y: yMid, top: expect.closeTo(yMid, 3), crew: CREW, lying: expect.any(Number) });
  expect(r.lying).toBeGreaterThan(20);
  // halfway through its first layer: the rows laid are walked on already (the height below
  // them is the ground)
  {
    const [a0, b0] = W.stair.layers[0], t0 = (a0 + b0) / 2, s0 = stairState(W, t0);
    expect(s0).toMatchObject({ layer: 0, y0: 0 });
    await seekTo(page, t0);
    await look(t0, 0);
    await page.waitForFunction((key) => __khufu.monument.stairKey === key, `0|${s0.y1}|${s0.zFrom}`);
    const r0 = await page.evaluate(({ x, z }) => [z + 0.1, z - 0.6].map((zz) => { const c = __khufu.collision.column(x, zz); return c[c.length - 1].y1; }).concat(__khufu.monument.stair.visible), { x: P.x, z: s0.zFrom });
    expect(r0).toEqual([expect.closeTo(s0.y1, 3), expect.closeTo(0, 3), true]);
  }
  // halfway through its fourth layer: laid from the face out to zFrom, and walked on as laid
  // (on the axis just south of zFrom at the layer's height, just north of it at the one below)
  const [ta, tb] = W.stair.layers[3], tL = (ta + tb) / 2, st = stairState(W, tL);
  expect(st.layer).toBe(3);
  await seekTo(page, tL);
  await look(tL, st.y0);
  // (the finished height is the one before: wait for the frame that shows the layer being laid)
  await page.waitForFunction((key) => __khufu.monument.stairKey === key, `${st.y0}|${st.y1}|${st.zFrom}`);
  const tops = await page.evaluate(({ x, z }) => [z + 0.1, z - 0.6].map((zz) => { const c = __khufu.collision.column(x, zz); return c[c.length - 1].y1; }), { x: P.x, z: st.zFrom });
  expect(tops).toEqual([expect.closeTo(st.y1, 3), expect.closeTo(st.y0, 3)]);
  // close to the stair, the crew are drawn as articulated workers, with the blocks they carry
  await page.evaluate(() => { const K = __khufu; K.view(16, 10, -138, 8, 4, -124); });
  await page.waitForFunction(() => __khufu.bubble.info.stairNear === true);
  expect(await page.evaluate(() => __khufu.bubble.crowd.workers.filter((w) => w.visible).length)).toBe(CREW);
  // someone walking on the stair there (still at the height below that layer) is lifted onto
  // it when it is laid under him: a seek raises it by more than a step at once
  await page.evaluate(({ x, z, y }) => { const K = __khufu; K.walker.enter(new K.THREE.Vector3(x, y, z), Math.PI); }, { ...P, y: st.y0 });
  expect(await page.evaluate(() => __khufu.walker.pos.y)).toBeCloseTo(st.y0, 3);
  const [y5, t5] = S.done[4];
  await seekTo(page, t5 + 60);
  await look(t5 + 60, y5);
  // (on the collision under the steps there, a smooth ramp)
  const w = await page.evaluate(({ x, z }) => { const K = __khufu, c = K.collision.column(x, z); return { on: K.walker.enabled, y: K.walker.pos.y, top: c[c.length - 1].y1 }; }, P);
  expect(w.top - st.y0).toBeGreaterThan(0.45);
  expect(w).toEqual({ on: true, y: expect.closeTo(w.top, 2), top: w.top });
});

// ?courses=all opens on the finished monument: the end of the timeline, the stair built
test('?courses=all opens on the finished monument and its stair', async ({ page }) => {
  await openKhufu(page, '?courses=all');
  const r = await page.evaluate(() => ({ t: __khufu.timeline.t, finishT: __khufu.summary.finishT }));
  expect(r.t).toBe(r.finishT);
  await page.waitForFunction((y) => __khufu.monument.stairY === y && __khufu.monument.stair.visible, ENTRANCE_Y);
});

test('playing moves the time on and the model with it; pausing stops it', async ({ page }) => {
  await openKhufu(page);
  await scrubTo(page, 2000);
  const t0 = await page.evaluate(() => __khufu.timeline.t);
  await page.click('#play');
  expect(await page.evaluate(() => __khufu.timeline.playing)).toBe(true);
  await page.waitForFunction((t0) => __khufu.state.t > t0 + 3600, t0, { timeout: 20_000 });
  await page.click('#play');
  expect(await page.evaluate(() => __khufu.timeline.playing)).toBe(false);
  const t1 = await page.evaluate(() => __khufu.timeline.t);
  await page.waitForTimeout(500);
  expect(await page.evaluate(() => __khufu.timeline.t)).toBe(t1);
  // the page's state after play matches a seek straight there
  await page.waitForFunction((t) => __khufu.state.t === t && !__khufu.client.busy, t1);
  const v = modelView(t1);
  expect(await page.evaluate(() => __khufu.state.blocksSet)).toBe(v.blocksSet);
  // playing into the end stops there
  await seekTo(page, (await page.evaluate(() => __khufu.timeline.end)) - 5);
  await page.click('#play');
  await page.waitForFunction(() => !__khufu.timeline.playing && __khufu.timeline.t === __khufu.timeline.end, null, { timeout: 20_000 });
  await expect(page.locator('#where')).toHaveText(/finished monument/);
});

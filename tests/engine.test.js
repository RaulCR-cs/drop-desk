// engine checks. node tests/engine.test.js  (exits 1 if anything fails)
const DD = require('../engine.js');
const assert = require('assert');
const pols = {
  tight: () => ({ spread: 2, lean: 0 }),
  wide: () => ({ spread: 40, lean: 0 }),
  bot: DD.deskBot,
};
function run(seed, pol) {
  const s = DD.newRound(seed);
  while (!s.done) DD.step(s, pol(s, DD.phaseOf(s.t)));
  return s;
}
let n = 0;
for (let seed = 1; seed <= 200; seed++) {
  const rounds = Object.values(pols).map(p => run(seed, p));
  // 1. one seed is one drop: the true value path doesn't depend on the player
  const tv = rounds[0].hist.map(h => h.tv);
  rounds.forEach(s => s.hist.forEach((h, i) => assert.strictEqual(h.tv, tv[i], `seed ${seed}: value path differs at tick ${i}`)));
  // 2. the three parts add up to the final profit
  rounds.forEach(s => {
    const r = DD.result(s);
    assert(Math.abs(r.fromHype + r.fromFlip + r.fromHold - r.profit) < 1e-6, `seed ${seed}: parts ${r.fromHype + r.fromFlip + r.fromHold} vs profit ${r.profit}`);
    assert(r.fromFlip <= 1e-9, `seed ${seed}: flippers should never lose to you`);
  });
  n++;
}
// 3. the same seed and strategy gives the same round twice
assert.deepStrictEqual(DD.simulate(7, DD.deskBot), DD.simulate(7, DD.deskBot));
// lessons always come out as real sentences
for (let seed = 1; seed <= 200; seed++) for (const p of [...Object.values(pols), DD.tunedBot, DD.flowBot]) {
  const l = DD.simulate(seed, p).lesson;
  assert(l && !/NaN|undefined|Infinity/.test(l), `seed ${seed}: bad lesson "${l}"`);
}
// 4. drops go both ways, and the value falls in the ones that flop
const rounds = Array.from({ length: 200 }, (_, i) => DD.newRound(i + 1));
const flops = rounds.filter(s => s.flop).length;
assert(flops > 70 && flops < 130, `expected about half of 200 drops to flop, got ${flops}`);
// 5. the old exploit: load up on hoodies before the drop and hold. it won every round back when drops
// always went up. now it should lose money on average and lose plenty of rounds.
const pileUp = (s, ph) => ({ spread: 2, lean: ph === 'pre' ? 15 : 15 - 0.4 * s.inv });
const avg = (pol, f) => { let t = 0; for (let i = 301; i <= 600; i++) t += f(DD.simulate(i, pol)); return t / 300; };
assert(avg(pileUp, r => r.profit) < 0, 'piling up before the drop should not pay on average');
assert(avg(pileUp, r => +(r.profit < 0)) > 0.3, 'piling up before the drop should lose often');
// 6. tuned bot beats the desk bot on drops it wasn't tuned on (seeds 301 to 600)
assert(avg(DD.tunedBot, r => r.profit) > avg(DD.deskBot, r => r.profit), 'tuned bot should beat the desk bot');
// 7. reading the flippers pays: the flow bot beats the tuned bot on unseen drops
assert(avg(DD.flowBot, r => r.profit) > avg(DD.tunedBot, r => r.profit) + 10, 'flow bot should beat the tuned bot');
// 8. flipper flow since the drop never points the wrong way 3 seconds in (tuned bot's quotes, unseen seeds)
for (let seed = 301; seed <= 600; seed++) {
  const s = DD.newRound(seed);
  while (s.t < DD.DROP + 30) DD.step(s, DD.tunedBot(s, DD.phaseOf(s.t)));
  const net = DD.flipFlow(s, 30);
  assert(net === 0 || Math.sign(net) === s.dir, `seed ${seed}: flippers pointed the wrong way`);
}
// 9. no strategy can lean past the slider the player gets
const far = lean => DD.simulate(7, () => ({ spread: 10, lean }));
assert.deepStrictEqual(far(500), far(30), 'a lean over +30 should count as +30');
assert.deepStrictEqual(far(-500), far(-30), 'a lean under -30 should count as -30');
// 10. nobody trades 0 hoodies, even when a hypebeast fills your last slot on the same tick
for (let seed = 301; seed <= 600; seed++) for (const p of [DD.tunedBot, DD.flowBot, pols.tight, () => ({ spread: 2, lean: 30 })]) {
  const s = DD.newRound(seed);
  while (!s.done) DD.step(s, p(s, DD.phaseOf(s.t)));
  assert(s.trades.every(t => t.qty >= 1), `seed ${seed}: a trade for 0 hoodies`);
}
// 11. the line under the sliders says what flippers did, not where the value is now (it moves)
const page = require('fs').readFileSync(require('path').join(__dirname, '..', 'index.html'), 'utf8');
const tape = new Function('DD', page.slice(page.indexOf('function tape('), page.indexOf('// ---- chart ----')) + 'return tape;');
for (const f of [3, -3]) {
  const line = tape({ flipFlow: () => f })({ done: false }, 'drop');
  assert(line.includes('3') && !/value|above|below/i.test(line), `hint claims too much: ${line}`);
}
// 12. a hidden flipper trade is the same trade and the same money, the flow reading just can't see it.
// the game itself hides none
assert.strictEqual(DD.cfg.hide, 0, 'the game should not hide any flippers');
const played = hide => {
  DD.cfg.hide = hide;
  const out = Array.from({ length: 100 }, (_, i) => run(i + 301, DD.tunedBot));
  DD.cfg.hide = 0;
  return out;
};
const open = played(0), half = played(0.5), dark = played(1);
const bare = ss => ss.map(s => s.trades.map(({ hidden, ...t }) => t));
assert.deepStrictEqual(bare(dark), bare(open), 'hiding flippers changed the trades');
assert.deepStrictEqual(dark.map(DD.result), open.map(DD.result), 'hiding flippers changed the results');
assert(dark.every(s => DD.flipFlow(s, DD.TICKS) === 0), 'a hidden flipper showed up in the flow');
const flips = half.flatMap(s => s.trades.filter(t => t.who === 'flip'));
const share = flips.filter(t => t.hidden).length / flips.length;
assert(share > 0.45 && share < 0.55, `asked to hide half the flipper trades, hid ${share.toFixed(2)}`);
// 13. the sneaky flipper settings. the game leaves them alone
const { bite, wait, extra } = DD.cfg;
assert.deepStrictEqual({ bite, wait, extra }, { bite: 3, wait: 0, extra: null }, 'the game should use normal flippers');
const flipsWith = settings => {
  Object.assign(DD.cfg, settings);
  const out = Array.from({ length: 50 }, (_, i) => run(i + 301, DD.flowBot)).flatMap(s => s.trades.filter(t => t.who === 'flip'));
  Object.assign(DD.cfg, { bite, wait, extra });
  return out;
};
assert(flipsWith({}).some(t => t.qty === 3), 'normal flippers should sometimes take 3');
assert(flipsWith({ bite: 1 }).every(t => t.qty === 1), 'small bits should mean 1 a hit');
assert(flipsWith({ wait: 20 }).length < flipsWith({}).length / 2, 'waiting 2 seconds should mean far fewer hits');
assert.strictEqual(flipsWith({ wait: DD.TICKS }).length, 0, 'a flipper that waits all round never trades');
// 14. a trader who only flips between buying and selling makes money off the flow bot's hard 5 second
// window, and loses against the bots whose memory fades or who don't read trades
const B = require('../experiments/bluff.js');
const saved = require('../results/bluff.json');
const attack = { from: DD.DROP_END, q: 15, up: 30, down: 30 };
const takes = bot => Array.from({ length: 40 }, (_, i) => B.play(i + 301, bot, attack).take);
assert(takes(DD.flowBot).every(v => v > 1000), 'the bluffer should beat the flow bot every round');
assert(takes(B.fadeBot(saved.fade.half, saved.fade.weight)).every(v => v < 0), 'the fade bot should make the bluffer pay');
assert(takes(DD.tunedBot).every(v => v < 0), 'the tuned bot should make the bluffer pay');
// the window bot in that experiment is the game's flow bot at 50 ticks
for (let seed = 301; seed <= 340; seed++) assert.deepStrictEqual(DD.simulate(seed, B.windowBot(50)), DD.simulate(seed, DD.flowBot));
assert.strictEqual(DD.cfg.extra, null, 'the bluffer should leave the engine as it found it');
// 15. the peak counts every fill. on seed 2080 one trader takes you to 26 and another takes you back
// to 25 in the same tick, and the grade should still see the 26
const hit = run(2080, () => ({ spread: 12, lean: 0 }));
let held = 0, peak = 0;
for (const t of hit.trades) { held += t.side === 'buy' ? -t.qty : t.qty; peak = Math.max(peak, Math.abs(held)); }
assert.strictEqual(peak, 26);
assert.strictEqual(DD.result(hit).maxInv, peak);
assert.strictEqual(DD.result(hit).grade, 'B');
console.log(`engine tests passed (${n} seeds x ${Object.keys(pols).length} strategies)`);

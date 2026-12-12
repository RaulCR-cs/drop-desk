// Engine checks. node tests/engine.test.js  (exits 1 on any failure)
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
console.log(`engine tests passed (${n} seeds x ${Object.keys(pols).length} strategies)`);

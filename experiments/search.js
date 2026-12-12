// Searches for a better market making strategy than the desk bot, then checks it on rounds it never saw.
//   node experiments/search.js [evals]
// A strategy sets three numbers for each phase (pre-drop, drop, cooldown):
//   spread, a fixed lean (move both prices up or down) and how hard to lean against inventory.
// It is tuned on seeds 1 to 300 and tested on seeds 301 to 600, so a strategy that only
// memorised the training drops would show up as a big drop in profit on the test seeds.
// Saves results/search.json.
const fs = require('fs'), path = require('path');
const DD = require('../engine.js');
const EVALS = +process.argv[2] || 1500;
if (process.env.FLOP) DD.cfg.flop = +process.env.FLOP;   // try other flop chances without editing the engine
const TRAIN = [1, 300], TEST = [301, 600];
const PH = ['pre', 'drop', 'cool'];
const BOUNDS = { spread: [2, 40], lean: [-30, 30], k: [0, 2] };

const policyOf = p => (s, ph) => ({ spread: p[ph].spread, lean: p[ph].lean - p[ph].k * s.inv });
const mean = a => a.reduce((x, y) => x + y, 0) / a.length;
const sd = a => { const m = mean(a); return Math.sqrt(mean(a.map(v => (v - m) ** 2))); };
function score(pol, [a, b]) {
  const rs = []; for (let i = a; i <= b; i++) rs.push(DD.simulate(i, pol));
  const pr = rs.map(r => r.profit);
  return { profit: mean(pr), sd: sd(pr), lose: mean(pr.map(v => +(v < 0))), maxInv: mean(rs.map(r => r.maxInv)),
           hype: mean(rs.map(r => r.fromHype)), flip: mean(rs.map(r => r.fromFlip)), hold: mean(rs.map(r => r.fromHold)),
           gradeAB: mean(rs.map(r => +'AB'.includes(r.grade))) };
}
// the target: average profit, minus half the spread of outcomes so a lucky gamble doesn't win
const target = m => m.profit - 0.5 * m.sd;

// start from the desk bot and hill climb with shrinking random nudges (seeded, so reruns match)
const rnd = DD.rngFrom(2026);
const clamp = (v, [lo, hi]) => Math.min(hi, Math.max(lo, v));
let best = { pre: { spread: 10, lean: 0, k: 0.6 }, drop: { spread: 26, lean: 0, k: 0.6 }, cool: { spread: 10, lean: 0, k: 0.6 } };
let bestM = score(policyOf(best), TRAIN), bestT = target(bestM);
const trace = [{ evals: 0, target: bestT, profit: bestM.profit }];
for (let e = 1; e <= EVALS; e++) {
  const temp = 1 - e / (EVALS + 1);
  const cand = JSON.parse(JSON.stringify(best));
  const nChange = 1 + Math.floor(rnd() * 3);
  for (let j = 0; j < nChange; j++) {
    const ph = PH[Math.floor(rnd() * 3)], key = ['spread', 'lean', 'k'][Math.floor(rnd() * 3)];
    const [lo, hi] = BOUNDS[key];
    cand[ph][key] = clamp(cand[ph][key] + rnd.g() * (hi - lo) * 0.15 * (0.2 + temp), BOUNDS[key]);
  }
  const m = score(policyOf(cand), TRAIN), t = target(m);
  if (t > bestT) { best = cand; bestM = m; bestT = t; trace.push({ evals: e, target: t, profit: m.profit }); }
  if (e % 100 === 0) console.log(`eval ${e}: best train profit ${bestM.profit.toFixed(0)} sd ${bestM.sd.toFixed(0)}`);
}
const round2 = v => Math.round(v * 100) / 100;
PH.forEach(ph => Object.keys(best[ph]).forEach(k => best[ph][k] = round2(best[ph][k])));
const bot = { train: score(DD.deskBot, TRAIN), test: score(DD.deskBot, TEST) };
const found = { train: score(policyOf(best), TRAIN), test: score(policyOf(best), TEST) };
// what each change is worth on the test seeds: put one phase's lean back to zero and see what it costs
const ablate = {};
for (const ph of PH) {
  const p = JSON.parse(JSON.stringify(best)); p[ph].lean = 0;
  ablate[`no ${ph} lean`] = score(policyOf(p), TEST).profit;
}
const show = (n, m) => console.log(`${n.padEnd(20)} profit ${m.profit.toFixed(0).padStart(5)} sd ${m.sd.toFixed(0).padStart(4)} lose ${(m.lose * 100).toFixed(0)}% maxInv ${m.maxInv.toFixed(1)} | hype ${m.hype.toFixed(0)} flip ${m.flip.toFixed(0)} hold ${m.hold.toFixed(0)} | A/B ${(m.gradeAB * 100).toFixed(0)}%`);
console.log('best strategy:', JSON.stringify(best));
show('desk bot, train', bot.train); show('desk bot, test', bot.test);
show('found, train', found.train); show('found, test', found.test);
console.log('test profit with one lean removed:', JSON.stringify(ablate, (k, v) => typeof v === 'number' ? Math.round(v) : v));
fs.writeFileSync(path.join(__dirname, '..', process.argv[3] || 'results/search.json'),
  JSON.stringify({ evals: EVALS, train: TRAIN, test: TEST, best, bot, found, ablate, trace }, null, 1));
console.log('saved', process.argv[3] || 'results/search.json');

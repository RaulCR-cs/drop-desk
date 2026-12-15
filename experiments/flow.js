// Can a strategy spot a flop early by reading the trades? And how much would it be worth to know for sure?
//   node experiments/flow.js [evals]
// Three strategies, all starting from the tuned bot and searched the same way as experiments/search.js
// (tune on seeds 1 to 300, report seeds 301 to 600, score = average profit minus half the sd):
//   tuned:  the tuned bot's nine numbers, searched again so it gets the same number of tries as the others
//   flow:   the same nine numbers, plus, for each phase, a lean per net hypebeast buy and per net flipper buy
//           over the last 5 seconds. The game's trade feed shows both, so a player could do this too.
//   peek:   the nine numbers plus a lean in the true direction of the drop for each phase. No player
//           can know this. It shows the most that reading the direction could ever be worth.
//   peekDrop: the same, but it only learns the direction once the drop starts, so it can't load up
//           beforehand. That's the fairer ceiling for a strategy that reads the trades.
//   KINDS=peekDrop node experiments/flow.js reruns only some of them and keeps the rest of results/flow.json.
// Saves results/flow.json.
const fs = require('fs'), path = require('path');
const DD = require('../engine.js');
const EVALS = +process.argv[2] || 1000;
const TRAIN = [1, 300], TEST = [301, 600], PH = ['pre', 'drop', 'cool'], WINDOW = 50;
const BOUNDS = { spread: [2, 40], lean: [-30, 30], k: [0, 2], fh: [-10, 10], ff: [-10, 10], dir: [-40, 40] };
const KEYS = { tuned: ['spread', 'lean', 'k'], flow: ['spread', 'lean', 'k', 'fh', 'ff'], peek: ['spread', 'lean', 'k', 'dir'], peekDrop: ['spread', 'lean', 'k', 'dir'] };

// net buys by hypebeasts and by flippers over the last WINDOW ticks (a trader buying from you counts +1 per hoodie)
function flowOf(s) {
  let h = 0, f = 0;
  for (let i = s.trades.length - 1; i >= 0 && s.trades[i].t >= s.t - WINDOW; i--) {
    const tr = s.trades[i], q = tr.side === 'buy' ? tr.qty : -tr.qty;
    if (tr.who === 'hype') h += q; else f += q;
  }
  return { h, f };
}
const policyOf = p => (s, ph) => {
  const q = p[ph]; let lean = q.lean - q.k * s.inv;
  if (q.fh || q.ff) { const fl = flowOf(s); lean += (q.fh || 0) * fl.h + (q.ff || 0) * fl.f; }
  if (q.dir) lean += q.dir * s.dir;
  return { spread: q.spread, lean };
};
const mean = a => a.reduce((x, y) => x + y, 0) / a.length;
const sd = a => { const m = mean(a); return Math.sqrt(mean(a.map(v => (v - m) ** 2))); };
function score(pol, [a, b]) {
  const rs = []; for (let i = a; i <= b; i++) rs.push(DD.simulate(i, pol));
  const pr = rs.map(r => r.profit), part = (k, f) => mean(rs.filter(f).map(r => r[k]));
  return { profit: mean(pr), sd: sd(pr), lose: mean(pr.map(v => +(v < 0))), maxInv: mean(rs.map(r => r.maxInv)),
           hype: mean(rs.map(r => r.fromHype)), flip: mean(rs.map(r => r.fromFlip)), hold: mean(rs.map(r => r.fromHold)),
           held: part('profit', r => !r.flop), flopped: part('profit', r => r.flop),
           tradesHype: mean(rs.map(r => r.hype)) };
}
const target = m => m.profit - 0.5 * m.sd;
const clamp = (v, [lo, hi]) => Math.min(hi, Math.max(lo, v));
const round2 = v => Math.round(v * 100) / 100;
const start = () => ({ pre: { spread: 8, lean: 0, k: 2 }, drop: { spread: 40, lean: 0, k: 1.9 }, cool: { spread: 9, lean: 0, k: 0.27 } });

function search(kind) {
  const keys = KEYS[kind], rnd = DD.rngFrom(2026);
  let best = start(); PH.forEach(ph => keys.forEach(k => { if (!(k in best[ph])) best[ph][k] = 0; }));
  let bestM = score(policyOf(best), TRAIN), bestT = target(bestM);
  const trace = [{ evals: 0, profit: bestM.profit }];
  for (let e = 1; e <= EVALS; e++) {
    const temp = 1 - e / (EVALS + 1), cand = JSON.parse(JSON.stringify(best));
    for (let j = 0, n = 1 + Math.floor(rnd() * 3); j < n; j++) {
      const ph = PH[Math.floor(rnd() * 3)], key = keys[Math.floor(rnd() * keys.length)], [lo, hi] = BOUNDS[key];
      if (kind === 'peekDrop' && ph === 'pre' && key === 'dir') continue;
      cand[ph][key] = clamp(cand[ph][key] + rnd.g() * (hi - lo) * 0.15 * (0.2 + temp), BOUNDS[key]);
    }
    const m = score(policyOf(cand), TRAIN), t = target(m);
    if (t > bestT) { best = cand; bestM = m; bestT = t; trace.push({ evals: e, profit: m.profit }); }
    if (e % 200 === 0) console.log(`${kind} eval ${e}: train profit ${bestM.profit.toFixed(0)} sd ${bestM.sd.toFixed(0)}`);
  }
  PH.forEach(ph => keys.forEach(k => best[ph][k] = round2(best[ph][k])));
  return { best, train: score(policyOf(best), TRAIN), test: score(policyOf(best), TEST), trace };
}

const FILE = path.join(__dirname, '..', 'results', 'flow.json'), ALL = Object.keys(KEYS);
const kinds = process.env.KINDS ? process.env.KINDS.split(',') : ALL;
const out = Object.assign(fs.existsSync(FILE) && process.env.KINDS ? JSON.parse(fs.readFileSync(FILE, 'utf8')) : {},
  { evals: EVALS, train: TRAIN, test: TEST, window: WINDOW,
    tunedBot: { train: score(DD.tunedBot, TRAIN), test: score(DD.tunedBot, TEST) } });
for (const kind of kinds) out[kind] = search(kind);
// how much each flow signal is worth on the test seeds: switch one off and see what it costs
out.flowAblate = {};
for (const key of ['fh', 'ff']) {
  const p = JSON.parse(JSON.stringify(out.flow.best)); PH.forEach(ph => p[ph][key] = 0);
  out.flowAblate[`no ${key}`] = score(policyOf(p), TEST).profit;
}
const show = (n, m) => console.log(`${n.padEnd(18)} profit ${m.profit.toFixed(0).padStart(5)} sd ${m.sd.toFixed(0).padStart(4)} lose ${(m.lose * 100).toFixed(0).padStart(2)}% | held ${m.held.toFixed(0).padStart(5)} flopped ${m.flopped.toFixed(0).padStart(5)} | hype ${m.hype.toFixed(0)} flip ${m.flip.toFixed(0)} hold ${m.hold.toFixed(0)} | hype trades ${m.tradesHype.toFixed(1)}`);
show('tuned bot, test', out.tunedBot.test);
for (const kind of ALL.filter(k => out[k])) { console.log(kind, JSON.stringify(out[kind].best)); show(`${kind}, train`, out[kind].train); show(`${kind}, test`, out[kind].test); }
console.log('flow test profit with one signal off:', JSON.stringify(out.flowAblate, (k, v) => typeof v === 'number' ? Math.round(v) : v));
fs.writeFileSync(FILE, JSON.stringify(out, null, 1));
console.log('saved results/flow.json');

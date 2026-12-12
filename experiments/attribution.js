// Splits each strategy's profit into three parts over many seeded rounds and saves results/attribution.json.
//   node experiments/attribution.js [rounds]
// Spread from hypebeasts: what you earned versus the true value on trades with hypebeasts.
// Lost to flippers: the same thing on trades with flippers (always a loss).
// Holding as price moved: hoodies held (or owed) times each move in the true value.
const fs = require('fs'), path = require('path');
const DD = require('../engine.js');
const N = +process.argv[2] || 300;
const STRATS = [
  ['Tight $2, no lean', () => ({ spread: 2, lean: 0 })],
  ['$10, no lean', () => ({ spread: 10, lean: 0 })],
  ['$10, $26 in the drop, lean', DD.deskBot],
  ['Wide $40', () => ({ spread: 40, lean: 0 })],
  ['Tuned bot (from the search)', DD.tunedBot],
];
const mean = a => a.reduce((x, y) => x + y, 0) / a.length;
const sd = a => { const m = mean(a); return Math.sqrt(mean(a.map(v => (v - m) ** 2))); };
const results = STRATS.map(([name, pol]) => {
  const rs = []; for (let i = 1; i <= N; i++) rs.push(DD.simulate(i, pol));
  const row = { name, profit: mean(rs.map(r => r.profit)), profitSd: sd(rs.map(r => r.profit)),
    hype: mean(rs.map(r => r.fromHype)), flip: mean(rs.map(r => r.fromFlip)), hold: mean(rs.map(r => r.fromHold)),
    holdSd: sd(rs.map(r => r.fromHold)), lose: mean(rs.map(r => +(r.profit < 0))) };
  console.log(`${name.padEnd(28)} profit ${row.profit.toFixed(0).padStart(5)} = hype ${row.hype.toFixed(0).padStart(5)} + flip ${row.flip.toFixed(0).padStart(5)} + hold ${row.hold.toFixed(0).padStart(5)}  | sd profit ${row.profitSd.toFixed(0)} sd hold ${row.holdSd.toFixed(0)} lose ${(row.lose * 100).toFixed(0)}%`);
  return row;
});
fs.mkdirSync(path.join(__dirname, '..', 'results'), { recursive: true });
fs.writeFileSync(path.join(__dirname, '..', 'results', 'attribution.json'), JSON.stringify({ rounds: N, results }, null, 1));
console.log('saved results/attribution.json');

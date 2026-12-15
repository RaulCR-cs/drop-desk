// How soon do the flippers give the drop away? Plays the tuned bot on seeds 301 to 600 and, at a few
// moments after the drop starts, checks whether flippers have bought more than they sold since the drop
// (which says "the hype held") or sold more (which says "it flopped"), against what really happened.
// Also scores the three bots in the game on the same seeds, for chart_flow.py.
//   node experiments/tell.js        saves results/tell.json
const fs = require('fs'), path = require('path');
const DD = require('../engine.js');
const SEEDS = [301, 600], AFTER = [5, 10, 15, 20, 30, 50, 100];   // ticks after the drop starts (10 ticks = 1 s)
const rows = AFTER.map(k => ({ seconds: k / 10, right: 0, wrong: 0, silent: 0 }));
for (let seed = SEEDS[0]; seed <= SEEDS[1]; seed++) {
  const s = DD.newRound(seed);
  while (!s.done) {
    DD.step(s, DD.tunedBot(s, DD.phaseOf(s.t)));
    const i = AFTER.indexOf(s.t - DD.DROP);
    if (i < 0) continue;
    let net = 0;
    for (const tr of s.trades) if (tr.who === 'flip' && tr.t >= DD.DROP) net += tr.side === 'buy' ? tr.qty : -tr.qty;
    if (net === 0) rows[i].silent++; else if (Math.sign(net) === s.dir) rows[i].right++; else rows[i].wrong++;
  }
}
rows.forEach(r => console.log(`${String(r.seconds).padStart(4)} s into the drop: right ${r.right}, wrong ${r.wrong}, no flipper trades yet ${r.silent}`));
const bots = {};
for (const name of ['deskBot', 'tunedBot', 'flowBot']) {
  const pr = []; for (let seed = SEEDS[0]; seed <= SEEDS[1]; seed++) pr.push(DD.simulate(seed, DD[name]).profit);
  const m = pr.reduce((a, b) => a + b, 0) / pr.length;
  bots[name] = { profit: m, sd: Math.sqrt(pr.reduce((a, v) => a + (v - m) ** 2, 0) / pr.length), lose: pr.filter(v => v < 0).length / pr.length };
  console.log(`${name.padEnd(9)} profit ${m.toFixed(0)} sd ${bots[name].sd.toFixed(0)} lost ${pr.filter(v => v < 0).length} of ${pr.length}`);
}
fs.writeFileSync(path.join(__dirname, '..', 'results', 'tell.json'), JSON.stringify({ seeds: SEEDS, strategy: 'tuned bot', rows, bots }, null, 1));
console.log('saved results/tell.json');

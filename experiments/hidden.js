// what if some flippers hide their trades? same drops and same money, but the flow bot and the
// live hint only see the rest. same seeds as tell.js (301 to 600).
//   node experiments/hidden.js      saves results/hidden.json
const fs = require('fs'), path = require('path');
const DD = require('../engine.js');
const SEEDS = [301, 600], HIDE = [0, 0.25, 0.5, 0.75, 1], AFTER = [20, 30];   // ticks into the drop (10 = 1 s)
const rows = HIDE.map(hide => {
  DD.cfg.hide = hide;
  const profit = [], at = AFTER.map(k => ({ seconds: k / 10, right: 0, wrong: 0 }));
  for (let seed = SEEDS[0]; seed <= SEEDS[1]; seed++) {
    // one game, so the profit and the calls come from the same trades
    const s = DD.newRound(seed), play = () => DD.step(s, DD.flowBot(s, DD.phaseOf(s.t)));
    AFTER.forEach((k, i) => {
      while (s.t < DD.DROP + k) play();
      const net = DD.flipFlow(s, k);
      if (net) at[i][Math.sign(net) === s.dir ? 'right' : 'wrong']++;
    });
    while (!s.done) play();
    profit.push(DD.result(s).profit);
  }
  return { hide, profit: profit.reduce((a, b) => a + b, 0) / profit.length, lost: profit.filter(v => v < 0).length, at };
});
DD.cfg.hide = 0;
rows.forEach(r => console.log(`hidden ${String(r.hide * 100).padStart(3)}%: flow bot ${r.profit.toFixed(0)}, lost ${r.lost}; ` +
  r.at.map(a => `by ${a.seconds} s right ${a.right} wrong ${a.wrong}`).join(', ')));
fs.writeFileSync(path.join(__dirname, '..', 'results', 'hidden.json'), JSON.stringify({ seeds: SEEDS, rows }, null, 1));
console.log('saved results/hidden.json');

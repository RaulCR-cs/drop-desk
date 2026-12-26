// does the flow bot still work if flippers take small bites, or wait before they strike?
// seeds 301 to 600, same as tell.js.
//   node experiments/sneaky.js      saves results/sneaky.json
const fs = require('fs'), path = require('path');
const DD = require('../engine.js');
const SEEDS = [301, 600];
const KINDS = [
  { name: 'Normal: up to 3 a hit, straight away', bite: 3, wait: 0 },
  { name: 'Small bits: 1 a hit', bite: 1, wait: 0 },
  { name: 'Waits half a second', bite: 3, wait: 5 },
  { name: 'Waits 1 second', bite: 3, wait: 10 },
  { name: 'Waits 2 seconds', bite: 3, wait: 20 },
];
const mean = a => a.reduce((x, y) => x + y, 0) / a.length;
const rows = KINDS.map(k => {
  Object.assign(DD.cfg, { bite: k.bite, wait: k.wait });
  const flow = [], tuned = [];
  let right = 0, wrong = 0;
  for (let seed = SEEDS[0]; seed <= SEEDS[1]; seed++) {
    const s = DD.newRound(seed), play = () => DD.step(s, DD.flowBot(s, DD.phaseOf(s.t)));
    while (s.t < DD.DROP + 30) play();
    const net = DD.flipFlow(s, 30);
    if (net) Math.sign(net) === s.dir ? right++ : wrong++;
    while (!s.done) play();
    flow.push(DD.result(s).profit);
    tuned.push(DD.simulate(seed, DD.tunedBot).profit);
  }
  return { ...k, flow: mean(flow), tuned: mean(tuned), lead: mean(flow) - mean(tuned), right, wrong };
});
Object.assign(DD.cfg, { bite: 3, wait: 0 });
rows.forEach(r => console.log(`${r.name.padEnd(38)} flow ${r.flow.toFixed(0)} tuned ${r.tuned.toFixed(0)} lead ${r.lead.toFixed(0)} | by 3 s right ${r.right} wrong ${r.wrong}`));
fs.writeFileSync(path.join(__dirname, '..', 'results', 'sneaky.json'), JSON.stringify({ seeds: SEEDS, rows }, null, 1));
console.log('saved results/sneaky.json');

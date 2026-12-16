// runs lots of seeded rounds per strategy and prints the averages.  node experiments/tune.js [rounds]
const DD = require('../engine.js');
const N = +process.argv[2] || 300;
const P = {
  'tight $2, no lean':        () => ({ spread: 2, lean: 0 }),
  'medium $10, no lean':      () => ({ spread: 10, lean: 0 }),
  'sensible (wide in drop, lean vs inv)': (s, ph) => ({ spread: ph === 'drop' ? 26 : 10, lean: -0.6 * s.inv }),
  'wide $40':                 () => ({ spread: 40, lean: 0 }),
  'tight $2 + lean vs inv':   (s) => ({ spread: 2, lean: -0.6 * s.inv }),
  'tuned bot (experiments/search.js)': DD.tunedBot,
};
for (const [name, pol] of Object.entries(P)) {
  const rs = []; for (let i = 1; i <= N; i++) rs.push(DD.simulate(i, pol));
  const avg = k => rs.reduce((a, r) => a + r[k], 0) / N;
  const sd = Math.sqrt(rs.reduce((a, r) => a + (r.profit - avg('profit')) ** 2, 0) / N);
  const lose = rs.filter(r => r.profit < 0).length / N * 100;
  const g = {}; rs.forEach(r => g[r.grade] = (g[r.grade] || 0) + 1);
  console.log(`${name.padEnd(38)} profit ${avg('profit').toFixed(0).padStart(5)} sd ${sd.toFixed(0).padStart(4)} lose ${lose.toFixed(0).padStart(3)}% maxInv ${avg('maxInv').toFixed(1).padStart(5)} hype ${avg('hype').toFixed(0).padStart(4)} flip ${avg('flip').toFixed(0).padStart(3)} grades ${JSON.stringify(g)}`);
}

const DD = require('../engine.js'); const N = 300;
const res = [];
for (const sp of [4,6,8,10,14]) for (const dsp of [10,16,22]) for (const k of [0,0.3,0.6,1.0]) {
  const pol = (s, ph) => ({ spread: ph === 'drop' ? dsp : sp, lean: -k * s.inv });
  const rs = []; for (let i = 1; i <= N; i++) rs.push(DD.simulate(i, pol));
  const avg = f => rs.reduce((a, r) => a + f(r), 0) / N; const m = avg(r => r.profit);
  const sd = Math.sqrt(avg(r => (r.profit - m) ** 2));
  res.push([sp, dsp, k, m|0, sd|0, avg(r=>r.maxInv).toFixed(1), (avg(r=>r.profit<0)*100)|0, avg(r=>'AB'.includes(r.grade))*100|0]);
}
res.sort((a,b)=>b[3]/b[4]-a[3]/a[4]);
console.log('spread dropSpread lean | profit sd maxInv lose% A/B%');
res.slice(0,12).forEach(r=>console.log(r.join('\t')));
console.log('--- no lean, spread 10/10:'); console.log(res.find(r=>r[0]==10&&r[1]==10&&r[2]==0).join('\t'));

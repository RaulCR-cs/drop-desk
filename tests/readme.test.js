// the README's numbers, worked out again from the engine and results/.  node tests/readme.test.js
const fs = require('fs'), path = require('path');
const DD = require('../engine.js');
const ROOT = path.join(__dirname, '..');
const README = fs.readFileSync(path.join(ROOT, 'README.md'), 'utf8');
const load = n => JSON.parse(fs.readFileSync(path.join(ROOT, 'results', n + '.json'), 'utf8'));
const money = (v, plus = '+') => (v < 0 ? '−' : plus) + '$' + Math.round(Math.abs(v)).toLocaleString('en-US');
const plain = v => Math.round(v).toLocaleString('en-US');

// the strategy table, same rules as experiments/tune.js
const N = 300, table = {
  'Tight $2, no lean': () => ({ spread: 2, lean: 0 }),
  '$10, no lean': () => ({ spread: 10, lean: 0 }),
  "Desk bot: $10, $26 in the drop, lean against what it's holding": (s, ph) => ({ spread: ph === 'drop' ? 26 : 10, lean: -0.6 * s.inv }),
  'Wide $40': () => ({ spread: 40, lean: 0 }),
  'Tuned bot: $8, $40 in the drop, $9 after, hard lean': DD.tunedBot,
};
const quotes = Object.entries(table).map(([name, rule]) => {
  const rounds = Array.from({ length: N }, (_, i) => DD.simulate(i + 1, rule));
  const avg = k => rounds.reduce((a, r) => a + r[k], 0) / N;
  const swing = Math.sqrt(rounds.reduce((a, r) => a + (r.profit - avg('profit')) ** 2, 0) / N);
  const losing = rounds.filter(r => r.profit < 0).length / N;
  return `| ${name} | ${money(avg('profit'))} | $${plain(swing)} | ${Math.round(losing * 100)}% | ${+avg('maxInv').toFixed(1)} |`;
});

// what the search found before drops could flop, played on today's engine
const old = load('search-before').best;
let oldProfit = 0;
for (let i = 301; i <= 600; i++) {
  oldProfit += DD.simulate(i, (s, ph) => ({ spread: old[ph].spread, lean: old[ph].lean - old[ph].k * s.inv })).profit / N;
}

const before = load('search-before').found.test, search = load('search'), flow = load('flow'), tell = load('tell');
const { deskBot, tunedBot, flowBot } = tell.bots, told = flow.peekDrop.test;
const called = s => tell.rows.find(r => r.seconds === s).right;
quotes.push(
  `it averages ${money(tunedBot.profit)} (swinging about $${plain(tunedBot.sd)}) and loses ${Math.round(tunedBot.lose * 100)}% of rounds`,
  `It made ${money(before.profit)} a round on the unseen drops and lost ${Math.round(before.lose * N)} of ${N}.`,
  `Now that same strategy loses $${plain(-oldProfit)} a round on average`,
  `made ${plain(before.profit)} dollars a round by piling up hoodies. After drops could flop, its best made ${plain(search.found.test.profit)} dollars against the desk bot's ${plain(search.bot.test.profit)}.`,
  `still loses ${Math.round(tunedBot.lose * N)} of the ${N} unseen drops`,
  `ignoring flippers dropped it from ${money(flow.flow.test.profit)} to ${money(flow.flowAblate['no ff'])}.`,
  `2 seconds in for ${called(2)} of them and 3 seconds in for ${called(3)}, and they were never wrong`,
  `desk bot ${plain(deskBot.profit)} dollars, tuned bot ${plain(tunedBot.profit)}, flow bot ${plain(flowBot.profit)}, and ${plain(told.profit)} for a strategy told the direction`,
  `${called(1)} after 1 second, ${called(2)} after 2, ${called(3)} after 3, never wrong.`,
  `it makes ${money(flowBot.profit)} against ${money(tunedBot.profit)} and loses ${Math.round(flowBot.lose * N)} rounds instead of ${Math.round(tunedBot.lose * N)}.`,
  `the moment the drop starts makes ${money(told.profit)}`,
);

const missing = quotes.filter(q => !README.includes(q));
if (tell.rows.some(r => r.wrong)) missing.push('the flippers were wrong at least once');
const share = (flowBot.profit - tunedBot.profit) / (told.profit - tunedBot.profit);
if (share < 0.2 || share > 0.3) missing.push(`"about a quarter of the way there" is really ${share.toFixed(2)}`);
if (load('attribution').results.some(r => r.hold > r.flip)) missing.push('holding costs more than flippers in every strategy');
if (missing.length) { console.error("README doesn't match the results:\n" + missing.join('\n')); process.exit(1); }
console.log(`readme matches the engine and saved results (${quotes.length} lines)`);

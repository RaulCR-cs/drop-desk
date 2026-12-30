// drop desk game engine. pure logic, no DOM. the same block gets pasted into index.html
// (between the ENGINE markers) and loaded by experiments/tune.js in node.
// one tick = 0.1 s, a round is 900 ticks (90 s).
/* ENGINE START */
const DD = (() => {
  const TICKS = 900, DROP = 200, DROP_END = 400, START = 120, LIMIT = 30, SENS = 8;
  // chance the hype flops and the value drops instead of jumping. without it the drop always
  // went up at a known time and loading up on hoodies beforehand won every round (experiments/search.js).
  // hide: share of flipper trades the flow reading can't see. the game keeps it at 0 (experiments/hidden.js)
  // bite: most hoodies a flipper takes in one hit. wait: ticks your price has to stay wrong before they
  // hit it. extra: one more trader for experiments/bluff.js. the game keeps all three as they are here
  const cfg = { flop: 0.5, hide: 0, bite: 3, wait: 0, extra: null };
  function rngFrom(seed) {               // seeded random
    let a = seed >>> 0;
    const r = () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    r.g = () => { let u = 0; while (!u) u = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * r()); };
    return r;
  }
  const phaseOf = t => t < DROP ? 'pre' : t < DROP_END ? 'drop' : 'cool';

  function newRound(seed) {
    const r = rngFrom(seed);
    const jump = 35 + r() * 30;          // how far hype lifts the true value
    const settle = 0.5 + r() * 0.9;      // how much of the jump survives once hype fades
    const flop = r() < cfg.flop;         // the hype fails: the value falls and hypebeasts mostly sell
    return {
      seed, r, jump, settle, flop, dir: flop ? -1 : 1, t: 0, done: false,
      tv: START, est: START, last: START, cash: 0, inv: 0, maxInv: 0,
      wrongSide: null, wrongFor: 0,        // which way your price is wrong, and for how many ticks
      hist: [], trades: [],
      stats: { hype: 0, flip: 0, pickedLoss: { pre: 0, drop: 0, cool: 0 }, flipQty: { pre: 0, drop: 0, cool: 0 },
               shortAtDropPeak: 0, edge: 0, limitHits: 0, sumSpread: 0,
               // where the profit came from, adds up to the final profit
               edgeHype: 0, edgeFlip: 0, hold: 0 }
    };
  }

  // c = { spread, lean } from the player. returns the trades that happened this tick.
  function step(s, c) {
    if (s.done) return [];
    const r = s.r, ph = phaseOf(s.t), out = [], tv0 = s.tv;
    // same random numbers every tick whatever the player does, so a seed is always the same drop
    const uHype = r(), uTol = r(), uSide = r(), uFlip = r();
    // 1. hidden true value moves
    if (ph === 'pre') s.tv += r.g() * 0.25;
    else if (ph === 'drop') s.tv += (s.t < DROP + 30 ? s.dir * s.jump / 30 : 0) + r.g() * 1.1;
    else { const target = START + s.dir * s.jump * s.settle; s.tv += (target - s.tv) * 0.015 + r.g() * 0.6; }
    s.stats.hold += s.inv * (s.tv - tv0);   // hoodies you held (or owed) when the value moved
    // 2. player's quotes
    // bots get the same ±$30 lean as the slider
    const spread = Math.max(1, c.spread), mid = s.est + Math.max(-30, Math.min(30, c.lean));
    const bid = Math.round((mid - spread / 2) * 100) / 100, ask = Math.round((mid + spread / 2) * 100) / 100;
    const canSell = s.inv > -LIMIT, canBuy = s.inv < LIMIT;
    const trade = (who, side, qty, px) => {   // side: 'buy' = trader buys from you
      const sign = side === 'buy' ? -1 : 1;
      s.inv += sign * qty; s.cash -= sign * qty * px; s.last = px;
      s.maxInv = Math.max(s.maxInv, Math.abs(s.inv));   // every fill, so a peak undone in the same tick still counts
      const t = { t: s.t, who, side, qty, px, tv: s.tv }; s.trades.push(t); out.push(t);
      const e = qty * (side === 'buy' ? px - s.tv : s.tv - px);
      s.stats.edge += e;
      if (who === 'hype') s.stats.edgeHype += e; else s.stats.edgeFlip += e;
    };
    // 3. hypebeasts: random side, fewer when your spread is wide, and they won't pay silly prices
    const hRate = { pre: 0.22, drop: 0.7, cool: 0.3 }[ph] * Math.exp(-spread / SENS);
    if (uHype < hRate) {
      const buyP = s.flop ? { pre: 0.5, drop: 0.28, cool: 0.55 }[ph] : { pre: 0.5, drop: 0.72, cool: 0.45 }[ph], tol = -Math.log(1 - uTol) * 14;
      if (uSide < buyP) { if (canSell && ask < s.tv + tol) { trade('hype', 'buy', 1, ask); s.stats.hype++; } else if (!canSell) s.stats.limitHits++; }
      else { if (canBuy && bid > s.tv - tol) { trade('hype', 'sell', 1, bid); s.stats.hype++; } else if (!canBuy) s.stats.limitHits++; }
    }
    // 4. flippers: know the true value, only trade when your price is wrong
    const fRate = { pre: 0.05, drop: 0.32, cool: 0.08 }[ph];
    const wrong = s.tv > ask + 1 ? 'buy' : s.tv < bid - 1 ? 'sell' : null;
    s.wrongFor = wrong ? (wrong === s.wrongSide ? s.wrongFor + 1 : 1) : 0;
    s.wrongSide = wrong;
    if (uFlip < fRate && s.wrongFor > cfg.wait) {
      let side = null, gap = 0;
      // limits checked again here: a hypebeast may have just filled you up
      if (s.tv > ask + 1 && s.inv > -LIMIT) { side = 'buy'; gap = s.tv - ask; }
      else if (s.tv < bid - 1 && s.inv < LIMIT) { side = 'sell'; gap = bid - s.tv; }
      if (side) {
        const room = side === 'buy' ? s.inv + LIMIT : LIMIT - s.inv;
        const qty = Math.min(cfg.bite, room, 1 + Math.floor(gap / 6));
        trade('flip', side, qty, side === 'buy' ? ask : bid);
        // uFlip is under fRate here, so this picks a share of them without a new random number
        if (uFlip < fRate * cfg.hide) out[out.length - 1].hidden = true;
        s.stats.flip++; s.stats.pickedLoss[ph] += gap * qty; s.stats.flipQty[ph] += qty;
        s.est += 0.3 * (s.tv - s.est);   // you learn from being hit
      }
    }
    // the extra trader takes 1 hoodie a tick and looks just like a flipper to you
    const x = cfg.extra && cfg.extra(s, bid, ask);
    if (x === 'buy' ? s.inv > -LIMIT : x === 'sell' && s.inv < LIMIT) {
      trade('flip', x, 1, x === 'buy' ? ask : bid);
      out[out.length - 1].extra = true;
    }
    // 5. your read of the street price drifts toward the truth
    s.est += 0.03 * (s.tv - s.est) + r.g() * 0.12;
    if (out.length) s.est += 0.04 * (s.last - s.est);
    if (s.t === DROP + 40) s.shortAtDropPeak = s.inv;
    s.stats.sumSpread += spread;
    s.hist.push({ tv: s.tv, est: s.est, bid, ask, last: s.last, inv: s.inv, pnl: s.cash + s.inv * s.last });
    s.t++;
    if (s.t >= TICKS) s.done = true;
    return out;
  }

  function result(s) {
    const profit = s.cash + s.inv * s.tv, st = s.stats;
    const avgSpread = st.sumSpread / Math.max(1, s.t);
    const picked = st.pickedLoss.pre + st.pickedLoss.drop + st.pickedLoss.cool;
    let score = profit - Math.max(0, s.maxInv - 15) * 8;     // big inventory costs you grade points
    let grade = score >= 200 ? 'A' : score >= 100 ? 'B' : score >= 25 ? 'C' : score >= -75 ? 'D' : 'F';
    if (s.maxInv >= LIMIT && grade < 'C') grade = 'C';        // hit the limit: cap the grade at C, a good result here was just luck
    // pick the one lesson that explains the round best
    let lesson;
    const invHit = Math.abs(s.inv) * Math.abs(s.tv - s.last);
    if (st.hold < -250 && st.hold < st.edgeFlip) {
      const q = Math.abs(s.shortAtDropPeak), owed = s.shortAtDropPeak < 0;
      lesson = `Holding cost you more than flippers did: $${Math.round(-st.hold)} against $${Math.round(-st.edgeFlip)}. ` +
        (q >= 5 ? `Hypebeasts ${owed ? 'bought from' : 'sold to'} you in the drop, so you ${owed ? 'owed' : 'held'} ${q} hoodies as the value moved. ` : '') +
        `Lean against what you're holding to keep the pile small.`;
    }
    else if (st.pickedLoss.drop > 250 && st.pickedLoss.drop > picked * 0.5)
      lesson = `You got picked off during the drop: flippers took $${Math.round(st.pickedLoss.drop)} of value off you. Widen your spread when hype hits.`;
    else if (st.hype < 25)
      lesson = `${st.hype === 0 ? 'No hypebeasts' : st.hype === 1 ? 'Only 1 hypebeast' : 'Only ' + st.hype + ' hypebeasts'} traded with you. Your spread was so wide they went elsewhere. Bring it in so people actually trade with you.`;
    else if (s.maxInv >= 20 && profit > 0)
      lesson = `You made $${Math.round(profit)}, but you held ${s.maxInv} hoodies at once. Most of that came from betting on the price. Lean against your inventory to keep it small.`;
    else if (s.maxInv >= 20)
      lesson = `You held ${s.maxInv} hoodies at once. When you're long, lean your prices down so buyers take them off you. When you're short, lean up.`;
    else if (picked > 300)
      lesson = `Flippers kept catching your prices out of date ($${Math.round(picked)} lost to them). Keep your spread wide enough that being a bit wrong doesn't cost you.`;
    else if (profit > 0)
      lesson = `You earned the spread from ${st.hype} hypebeast trades and never held many hoodies at once.`;
    else {
      // small loss: name the bigger leak instead of repeating advice they might already follow
      const lead = `You lost $${Math.round(-profit)}${s.flop ? ' on a drop that flopped' : ''}.`;
      if (avgSpread < 6 || avgSpread > 25)
        lesson = `${lead} Try a middle spread (around $10) and lean against your inventory.`;
      else {
        const holdTxt = st.hold < 0 ? ` and holding cost $${Math.round(-st.hold)}` : '';
        lesson = `${lead} Hypebeasts paid you $${Math.round(st.edgeHype)}, but flippers took $${Math.round(-st.edgeFlip)}${holdTxt}. ` +
          (-st.edgeFlip >= -st.hold ? 'Go wider while hype is live.' : 'Lean harder against your pile while hype is live.');
      }
    }
    return { seed: s.seed, profit, maxInv: s.maxInv, endInv: s.inv, hype: st.hype, flip: st.flip, picked, pickedDrop: st.pickedLoss.drop,
             avgSpread, grade, lesson, trueEnd: s.tv, jump: s.jump, flop: s.flop,
             fromHype: st.edgeHype, fromFlip: st.edgeFlip, fromHold: st.hold };
  }

  // house strategy from the tuning runs: $10 spread, $26 while hype is live, lean against inventory.
  const deskBot = (s, ph) => ({ spread: ph === 'drop' ? 26 : 10, lean: -0.6 * s.inv });

  // what experiments/search.js found once drops could flop, rounded. spread $8 before the drop,
  // $40 while hype is live, $9 after, and a hard lean against inventory. no bet on direction.
  const tunedBot = (s, ph) => ({ pre: { spread: 8, lean: -2 * s.inv }, drop: { spread: 40, lean: -1.9 * s.inv },
                                 cool: { spread: 9, lean: -0.27 * s.inv } })[ph];

  // net hoodies flippers bought off you in the last 5 seconds. they know the true value so this is the tell
  // hypebeast flow added nothing (experiments/flow.js)
  function flipFlow(s, window = 50) {
    let n = 0;
    for (let i = s.trades.length - 1; i >= 0 && s.trades[i].t >= s.t - window; i--) {
      const tr = s.trades[i];
      if (tr.who === 'flip' && !tr.hidden) n += tr.side === 'buy' ? tr.qty : -tr.qty;
    }
    return n;
  }

  // what experiments/flow.js found, rounded: the tuned bot's spreads, plus moving its prices
  // $8 for every hoodie flippers bought off it in the last 5 seconds while hype is live ($3.70 after).
  const flowBot = (s, ph) => {
    const f = flipFlow(s);
    return ({ pre: { spread: 8, lean: -1.5 * s.inv }, drop: { spread: 40, lean: -1.9 * s.inv + 8 * f },
              cool: { spread: 8, lean: -0.6 - 0.27 * s.inv + 3.7 * f } })[ph];
  };

  function simulate(seed, policy) {        // run a full round with a policy(state) -> {spread, lean}
    const s = newRound(seed);
    while (!s.done) step(s, policy(s, phaseOf(s.t)));
    return result(s);
  }

  return { TICKS, DROP, DROP_END, START, LIMIT, cfg, phaseOf, newRound, step, result, simulate, rngFrom, deskBot, tunedBot, flipFlow, flowBot };
})();
/* ENGINE END */
if (typeof module !== 'undefined') module.exports = DD;

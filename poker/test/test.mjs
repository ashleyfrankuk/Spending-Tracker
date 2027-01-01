// Run with: node --test poker/test/test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { card, evaluate, categoryOf, freshDeck } from '../js/cards.js';
import { handName, parseRange, draws, equity } from '../js/odds.js';
import { newTable, newHand, act, options, STACK } from '../js/game.js';
import { botMove, advise, judge } from '../js/coach.js';

const cards = s => s.split(' ').map(card);
const cat = s => categoryOf(evaluate(cards(s)));

test('hand rankings', () => {
  const hands = ['As Kd 9h 7c 2s', 'As Ad 9h 7c 2s', 'As Ad 9h 9c 2s', 'As Ad Ah 7c 2s',
    'Ah 2d 3h 4c 5s', 'Ah Jh 9h 7h 2h', 'As Ad Ah 7c 7s', 'As Ad Ah Ac 2s', 'Ah 2h 3h 4h 5h'];
  hands.forEach((h, i) => assert.equal(cat(h), i, h));
  assert.ok(evaluate(cards('2s 3d 4h 5c 6s')) > evaluate(cards('As 2d 3h 4c 5s')));
  assert.ok(evaluate(cards('As Ad Kh 7c 2s')) > evaluate(cards('Ah Ac Qh 7d 2d')));
});

test('five-card category counts are exact', () => {
  const n = Array(9).fill(0), d = freshDeck();
  for (let a = 0; a < 52; a++) for (let b = a + 1; b < 52; b++) for (let c = b + 1; c < 52; c++)
    for (let e = c + 1; e < 52; e++) for (let f = e + 1; f < 52; f++)
      n[categoryOf(evaluate([d[a], d[b], d[c], d[e], d[f]]))]++;
  assert.deepEqual(n, [1302540, 1098240, 123552, 54912, 10200, 5108, 3744, 624, 40]);
});

test('ranges, draws and winning chances', () => {
  assert.equal(handName(cards('Kd Ah')), 'AKo');
  assert.deepEqual([...parseRange('QQ+ ATs+')], ['QQ', 'KK', 'AA', 'ATs', 'AJs', 'AQs', 'AKs']);
  assert.equal(draws(cards('Ah 7h'), cards('Kh 2h 9c')).outs.length, 9);
  assert.equal(draws(cards('9s 8d'), cards('7h 6c 2s')).outs.length, 8);
  assert.equal(draws(cards('9s 8d'), cards('6h 5c 2s')).outs.length, 4);
  const aa = equity(cards('As Ad'), [], [{ top: 1 }], 20000);
  assert.ok(Math.abs(aa - 0.852) < 0.015, String(aa));
});

test('side pots pay only what each player covered', () => {
  const t = newTable([['A', 'solid'], ['B', 'solid'], ['C', 'solid']]);
  newHand(t);
  t.players[t.toAct].stack = 50;
  const short = t.toAct;
  t.players[short].cards = cards('As Ad');
  const rest = [0, 1, 2].filter(i => i !== short);
  t.players[rest[0]].cards = cards('Ks Kd');
  t.players[rest[1]].cards = cards('Qs Qd');
  t.deck = cards('2c 7d 9h Js 3c').reverse();
  act(t, 'raise', 50);
  act(t, 'raise', options(t).maxTo);
  act(t, 'call');
  assert.ok(t.over);
  assert.equal(t.results.won[short], 150);
  assert.equal(t.results.won[rest[0]], 300);
  assert.equal(t.results.won[rest[1]], 0);
});

test('thousands of random hands finish and keep every chip', () => {
  const t = newTable(['solid', 'tight', 'caller', 'wild', 'solid', 'wild'].map((s, i) => [`P${i}`, s]));
  for (let h = 0; h < 3000; h++) {
    newHand(t);
    const before = t.players.reduce((s, p) => s + p.stack + p.total, 0);
    let steps = 0;
    while (!t.over) {
      const o = options(t), r = Math.random();
      const type = r < 0.2 ? 'fold' : r < 0.7 ? (o.canCheck ? 'check' : 'call') : 'raise';
      act(t, type, r > 0.93 ? o.maxTo : o.minTo + Math.random() * o.pot);
      assert.ok(++steps < 300, 'hand did not end');
    }
    assert.equal(t.players.reduce((s, p) => s + p.stack, 0), before);
    assert.ok(t.players.every(p => p.stack >= 0));
  }
  assert.ok(STACK > 0);
});

test('computer players and coach get through full hands', () => {
  const t = newTable(['solid', 'solid', 'tight', 'caller', 'wild', 'solid'].map((s, i) => [`P${i}`, s]));
  for (let h = 0; h < 60; h++) {
    newHand(t);
    while (!t.over) {
      if (t.toAct === 0) {
        const a = advise(t, 0);
        assert.ok(a.why && ['fold', 'check', 'call', 'raise'].includes(a.best));
        assert.ok(judge(a, a.best, t).grade === 'good');
        act(t, a.best, a.size);
      } else {
        const m = botMove(t);
        act(t, m.type, m.to);
      }
    }
  }
});

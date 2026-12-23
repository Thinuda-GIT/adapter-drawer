'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const A = require('./core.js');

const router = { name: 'Router', volts: 12, amps: 1.5, kind: 'DC', centre: '+', plug: '5.5x2.1' };
const with_ = (x) => ({ ...router, ...x });
const answer = (d, a) => A.match(with_(d), with_(a)).answer;

test('a perfect match is a yes', () => {
  assert.equal(answer({}, {}), 'yes');
  assert.equal(answer({}, { amps: 5 }), 'yes', 'more amps is fine');
  assert.equal(answer({ volts: 19.5 }, { volts: 19 }), 'yes', '19 V and 19.5 V laptops');
});

test('each dangerous difference is a no', () => {
  assert.equal(answer({}, { volts: 19 }), 'no');
  assert.equal(answer({}, { volts: 9 }), 'no');
  assert.equal(answer({}, { volts: 13 }), 'no');
  assert.equal(answer({}, { amps: 1 }), 'no');
  assert.equal(answer({}, { centre: '-' }), 'no');
  assert.equal(answer({}, { kind: 'AC' }), 'no');
  assert.equal(answer({}, { plug: '4.0x1.7' }), 'no');
  assert.equal(answer({ plug: '5.5x2.5' }, { plug: '5.5x2.1' }), 'no', 'the pin is too thick for the hole');
  assert.equal(answer({}, { plug: 'Micro-USB' }), 'no');
});

test('anything unknown means check, never yes', () => {
  for (const key of ['volts', 'amps', 'centre', 'plug']) {
    assert.equal(answer({}, { [key]: null }), 'check', `adapter ${key}`);
    assert.equal(answer({ [key]: null }, {}), 'check', `device ${key}`);
  }
  assert.equal(answer({}, { plug: '5.5x2.5' }), 'check', 'loose plug');
  assert.equal(answer({ amps: null }, { volts: 19 }), 'no', 'a known danger beats an unknown');
});

test('over every combination, yes is only given when it is safe', () => {
  const volts = [null, 5, 9, 12, 12.5, 19, 19.5], amps = [null, 0.5, 2], centre = [null, '+', '-'], plug = [null, '5.5x2.1', '5.5x2.5', 'Micro-USB'], kind = ['DC', 'AC'];
  const all = volts.flatMap((v) => amps.flatMap((a) => centre.flatMap((c) => plug.flatMap((p) => kind.map((k) => ({ name: 'x', volts: v, amps: a, centre: c, plug: p, kind: k }))))));
  let yes = 0;
  for (const d of all) for (const a of all) {
    const r = A.match(d, a);
    assert.ok(r.reasons.length >= 3);
    if (r.answer !== 'yes') continue;
    yes++;
    assert.ok(d.volts && a.volts && Math.abs(a.volts - d.volts) / d.volts <= 0.0501);
    assert.ok(d.amps && a.amps >= d.amps);
    assert.equal(d.kind, a.kind);
    assert.ok(d.plug && d.plug === a.plug);
    if (d.kind === 'DC' && d.plug !== 'Micro-USB') assert.ok(d.centre && d.centre === a.centre);
  }
  assert.ok(yes > 0);
});

test('the worst problem is listed first', () => {
  const r = A.match(router, with_({ centre: '-', plug: null }));
  assert.equal(r.reasons[0].ok, false);
  assert.match(r.reasons[0].text, /opposite way round/);
  assert.match(r.reasons[0].text, /centre is negative and the device needs positive/);
});

test('reads real label wording', () => {
  const cases = {
    'INPUT: 100-240V~ 50/60Hz 0.5A OUTPUT: 12V⎓1.5A': { volts: 12, amps: 1.5, kind: 'DC' },
    'AC/DC ADAPTER INPUT:100-240V~50/60Hz 0.6A Max OUTPUT:5.0V 2000mA': { volts: 5, amps: 2 },
    'O/P: DC 9V 600mA': { volts: 9, amps: 0.6, kind: 'DC' },
    'Output 19.5V === 3.34A 65W': { volts: 19.5, amps: 3.34, kind: 'DC' },
    'OUTPUT: 9V~ 1000mA INPUT: 230V~ 50Hz 80mA': { volts: 9, amps: 1, kind: 'AC' },
    '9VAC 1A': { volts: 9, amps: 1, kind: 'AC' },
    '12VDC 500mA center negative': { volts: 12, amps: 0.5, kind: 'DC', centre: '-' },
    'DC 12V 2A 5.5x2.1mm centre positive': { volts: 12, amps: 2, kind: 'DC', centre: '+', plug: '5.5x2.1' },
    'SORTIE : 12 V ⎓ 1,5 A': { volts: 12, amps: 1.5, kind: 'DC' },
    '100-240V 50/60Hz 1.2A 24V 2.5A': { volts: 24, amps: 2.5 },
    '12V 24W': { volts: 12, amps: 2 },
    'plug 2.5 x 5.5 mm, 19V/3.42A': { volts: 19, amps: 3.42, plug: '5.5x2.5' },
    'Micro-USB 5V 1A': { volts: 5, amps: 1, plug: 'Micro-USB' },
    'DC 7.5V .8A tip +': { volts: 7.5, amps: 0.8, kind: 'DC', centre: '+' },
    'positive tip 6V 1A': { volts: 6, amps: 1, centre: '+' },
    'hello': {},
    '': {},
  };
  for (const [text, want] of Object.entries(cases)) assert.deepEqual(A.parse(text), want, text);
});

test('notices chargers with several voltages', () => {
  assert.deepEqual(A.parse('OUTPUT: 5V⎓3A, 9V⎓3A, 15V⎓3A, 20V⎓2.25A'), { several: [5, 9, 15, 20] });
});

test('finds adapters that suit nothing', () => {
  const good = with_({ name: 'good' }), odd = with_({ name: 'odd', volts: 24 });
  assert.deepEqual(A.spare([router], [good, odd]).map((a) => a.name), ['odd']);
});

test('makes saved lists safe', () => {
  assert.deepEqual(A.clean({ name: ' <b>x</b> ', volts: '12,5', amps: -1, kind: 'nope', centre: '*', plug: 'x' }), { name: '<b>x</b>', volts: 12.5, amps: null, kind: 'DC', centre: null, plug: null });
  assert.equal(A.clean(null).name, 'No name');
  assert.equal(A.clean({ kind: 'AC', centre: '+' }).centre, null);
  assert.throws(() => A.openList('oops'), /not a saved list/);
  assert.throws(() => A.openList('{"a":1}'), /not a saved list/);
  const list = { devices: [router], adapters: [with_({})] };
  assert.deepEqual(A.openList(JSON.stringify(list)), list);
});

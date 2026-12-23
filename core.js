'use strict';
// Decides whether a power adapter is safe for a device. Runs in the browser and in Node.
// An item is { name, volts, amps, kind: 'DC' | 'AC', centre: '+' | '-' | null, plug: '5.5x2.1' | 'Micro-USB' | null }.
// Unknown numbers are null. For a device, amps is what it needs. For an adapter, it is the most it can give.

const AdapterDrawer = (() => {
  const VOLT_TOLERANCE = 0.05; // 19 V and 19.5 V are treated as the same. 12 V and 13 V are not
  const PLUGS = ['5.5x2.1', '5.5x2.5', '5.5x1.7', '4.8x1.7', '4.0x1.7', '3.5x1.35', '3.0x1.1', '2.5x0.7', '4.5x3.0', '6.5x4.4', '7.4x5.0', 'Micro-USB', 'Mini-USB'];

  const tidy = (n) => String(Math.round(n * 100) / 100);
  const round = (n, d) => Math.round(n * 10 ** d) / 10 ** d;
  const barrel = (plug) => { const m = /^(\d+(?:\.\d+)?)x(\d+(?:\.\d+)?)$/.exec(plug || ''); return m && { outer: +m[1], inner: +m[2] }; };
  const plugName = (plug) => (barrel(plug) ? plug.replace('x', ' × ') + ' mm' : plug);
  const spec = (i) => [i.volts ? `${tidy(i.volts)} V ${i.kind}` : `? V ${i.kind}`, i.amps ? `${tidy(i.amps)} A` : '? A'].join(', ');

  // ---- the rules ----
  // Returns { answer: 'yes' | 'check' | 'no', reasons: [{ ok: true | null | false, text }] }.
  // "yes" is only possible when every fact is known and fits.
  function match(device, adapter) {
    const reasons = [];
    const say = (ok, text) => reasons.push({ ok, text });

    if (device.kind !== adapter.kind) say(false, `The adapter gives ${adapter.kind} power and the device needs ${device.kind}.`);

    if (!device.volts || !adapter.volts) say(null, `Find the voltage on the ${device.volts ? 'adapter' : 'device'}. It must match.`);
    else {
      const off = (adapter.volts - device.volts) / device.volts;
      if (Math.abs(off) <= VOLT_TOLERANCE + 1e-9) say(true, `The voltage matches (${tidy(adapter.volts)} V${adapter.volts === device.volts ? '' : ` for a ${tidy(device.volts)} V device`}).`);
      else if (off > 0) say(false, `${tidy(adapter.volts)} V is too much for a ${tidy(device.volts)} V device. It can burn it out.`);
      else say(false, `${tidy(adapter.volts)} V is too little for a ${tidy(device.volts)} V device. It may not start, or may misbehave.`);
    }

    if (!device.amps || !adapter.amps) say(null, `Find the amps (A or mA) on the ${device.amps ? 'adapter' : 'device'}. The adapter's number must be the same or higher.`);
    else if (adapter.amps + 1e-9 >= device.amps) say(true, `It can supply enough current (${tidy(adapter.amps)} A, and the device needs ${tidy(device.amps)} A). Extra is fine: the device only takes what it needs.`);
    else say(false, `It can only supply ${tidy(adapter.amps)} A and the device needs ${tidy(device.amps)} A. The adapter can overheat.`);

    const d = barrel(device.plug), a = barrel(adapter.plug);
    const usb = (p) => p === 'Micro-USB' || p === 'Mini-USB';
    if (device.kind === 'DC' && adapter.kind === 'DC' && !(usb(device.plug) && usb(adapter.plug))) { // USB plugs are always wired the same way
      const word = { '+': 'positive', '-': 'negative' };
      if (!device.centre || !adapter.centre) say(null, `Check the plug symbol on the ${!device.centre && !adapter.centre ? 'device and the adapter' : device.centre ? 'adapter' : 'device'}. The centre must be the same on both. The wrong way round can destroy the device.`);
      else if (device.centre === adapter.centre) say(true, `The centre of the plug is ${word[device.centre]} on both.`);
      else say(false, `The plug is wired the opposite way round: the adapter's centre is ${word[adapter.centre]} and the device needs ${word[device.centre]}. This can destroy the device at once.`);
    }

    if (!device.plug || !adapter.plug) say(null, 'Check that the plug fits snugly. If you have to push hard, or it wobbles, it is the wrong size.');
    else if (d && a) {
      if (Math.abs(d.outer - a.outer) > 0.25) say(false, `The plug is the wrong size: ${plugName(adapter.plug)}, and the device takes ${plugName(device.plug)}.`);
      else if (a.inner < d.inner - 0.15) say(false, `The hole in the plug is too small for the pin (${tidy(a.inner)} mm, and the pin needs ${tidy(d.inner)} mm).`);
      else if (a.inner > d.inner + 0.15) say(null, `The plug goes in but is loose (${tidy(a.inner)} mm hole for a ${tidy(d.inner)} mm pin). It may cut out when moved.`);
      else say(true, `The plug fits (${plugName(adapter.plug)}).`);
    } else if (device.plug === adapter.plug) say(true, `The plug fits (${plugName(adapter.plug)}).`);
    else say(false, `The plug is different: ${plugName(adapter.plug)}, and the device takes ${plugName(device.plug)}.`);

    const answer = reasons.some((r) => r.ok === false) ? 'no' : reasons.some((r) => r.ok === null) ? 'check' : 'yes';
    const rank = (r) => (r.ok === false ? 0 : r.ok === null ? 1 : 2);
    return { answer, reasons: reasons.sort((p, q) => rank(p) - rank(q)) };
  }

  // Adapters that suit nothing on the list
  const spare = (devices, adapters) => adapters.filter((a) => devices.every((d) => match(d, a).answer === 'no'));

  // ---- read a label ----
  // Turns "INPUT: 100-240V~ 0.5A OUTPUT: 12V⎓1.5A" into facts. Only returns what it is sure about.
  function parse(text) {
    let t = ` ${text} `.replace(/(\d),(\d)/g, '$1.$2').replace(/\s+/g, ' ');
    const out = /(\bOUT ?PUT\b|\bO\/P\b|\bOUT\b|\bSEC(ONDARY)?\b|\bSORTIE\b|\bSALIDA\b|\bSA[IÍ]DA\b|\bAUSGANG\b|\bUSCITA\b|输出|輸出|出力)/i.exec(t);
    if (out) t = t.slice(out.index + out[0].length);
    t = t.replace(/(\bIN ?PUT\b|\bI\/P\b|\bPRI(MARY)?\b|\bENTR[EÉ]E\b|\bENTRADA\b|\bEINGANG\b|\bINGRESSO\b|输入|輸入|入力).*$/i, ' ');
    t = t.replace(/\d{3}\s*V?\s*(AC)?\s*[-–~]\s*\d{3}\s*V?\s*(AC|~)?[ ,]*(\d+\s*([-/]\s*\d+)?\s*Hz)?[ ,]*(max\.?)?\s*(\d*\.?\d+\s*m?A\b)?/gi, ' '); // the mains side
    t = t.replace(/\bAC\s*[-/]\s*DC\b|\bAC(?=\s*(power\s*)?(adapt[eo]r|supply|charger))/gi, ' ');

    const facts = {};
    const volts = [...new Set([...t.matchAll(/(\d+(?:\.\d+)?)\s*V(?!A\b)/gi)].map((m) => +m[1]))].filter((v) => v > 0);
    if (volts.length > 1) return { several: volts };
    if (volts.length) facts.volts = volts[0];
    const amps = /(\d*\.?\d+)\s*(m?)A(mps?)?(?![a-z])/i.exec(t);
    if (amps && +amps[1] > 0) facts.amps = round(+amps[1] / (amps[2] ? 1000 : 1), 4);
    const watts = /(\d+(?:\.\d+)?)\s*(W|VA)\b/i.exec(t);
    if (!facts.amps && watts && facts.volts) facts.amps = round(+watts[1] / facts.volts, 2);

    if (/⎓|=|⏤|-{2,}|\bDC|V\s*DC|\bVdc/i.test(t)) facts.kind = 'DC';
    else if (/~|∼|∿|\bAC\b|V\s*AC/i.test(t)) facts.kind = 'AC';

    const place = '(?:cent(?:er|re)|tip|inner|inside|pin)', sign = '(positive|negative|pos|neg|plus|minus|\\+|-(?!\\s*(?:pos|neg|plus|minus)))';
    const pole = new RegExp(`${place}[\\s:-]*${sign}`, 'i').exec(t) || new RegExp(`${sign}\\s*(?:on\\s*)?${place}`, 'i').exec(t);
    if (pole) facts.centre = /^(pos|plus|\+)/i.test(pole[1]) ? '+' : '-';

    const size = /(\d+(?:\.\d+)?)\s*(?:mm)?\s*[x×*]\s*(\d+(?:\.\d+)?)/i.exec(t);
    if (size) {
      const [o, i] = [Math.max(+size[1], +size[2]), Math.min(+size[1], +size[2])];
      if (o <= 10 && i >= 0.5) facts.plug = PLUGS.find((p) => { const b = barrel(p); return b && Math.abs(b.outer - o) < 0.06 && Math.abs(b.inner - i) < 0.06; }) || `${o.toFixed(1)}x${i.toFixed(1)}`;
    }
    if (/micro[\s-]?usb/i.test(t)) facts.plug = 'Micro-USB';
    if (/mini[\s-]?usb/i.test(t)) facts.plug = 'Mini-USB';
    return facts;
  }

  // Makes something safe out of anything, for example a list someone else saved
  function clean(raw) {
    const n = (v, max) => { const x = typeof v === 'string' ? parseFloat(v.replace(',', '.')) : v; return typeof x === 'number' && x > 0 && x <= max ? round(x, 4) : null; };
    const r = raw && typeof raw === 'object' ? raw : {};
    return {
      name: String(r.name ?? '').trim().slice(0, 60) || 'No name',
      volts: n(r.volts, 1000),
      amps: n(r.amps, 200),
      kind: r.kind === 'AC' ? 'AC' : 'DC',
      centre: r.kind !== 'AC' && ['+', '-'].includes(r.centre) ? r.centre : null,
      plug: PLUGS.includes(r.plug) || barrel(r.plug) ? r.plug : null,
    };
  }

  function openList(text) {
    let d;
    try { d = JSON.parse(text); } catch { throw new Error('That file is not a saved list.'); }
    if (!d || !Array.isArray(d.devices) || !Array.isArray(d.adapters)) throw new Error('That file is not a saved list.');
    return { devices: d.devices.slice(0, 500).map(clean), adapters: d.adapters.slice(0, 500).map(clean) };
  }

  return { match, spare, parse, clean, openList, spec, plugName, PLUGS };
})();

if (typeof module !== 'undefined') module.exports = AdapterDrawer;

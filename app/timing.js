// Opening times, shown over the page when the address ends in ?timing. Nothing is sent anywhere.
const on = new URLSearchParams(location.search).has('timing');
const rows = [], seen = new Set();
const ms = value => `${Math.round(value)} ms`;
function show(name, value) {
  rows.push(`${name} ${value}`);
  let box = document.querySelector('#timing');
  if (!box) { box = document.createElement('pre'); box.id = 'timing'; document.body.append(box); }
  const navigation = performance.getEntriesByType('navigation')[0];
  box.textContent = [`page ${ms(navigation?.responseEnd || 0)}`, ...rows].join('\n');
}
// The moment something is on the screen: after the next frame.
export function shown(name) {
  if (!on || seen.has(name)) return;
  seen.add(name);
  const asked = performance.now();
  requestAnimationFrame(() => { const channel = new MessageChannel(); channel.port1.onmessage = () => show(name, `${ms(performance.now())} (drawn ${ms(asked)})`); channel.port2.postMessage(0); });
}
export async function took(name, work) {
  if (!on) return work();
  const start = performance.now(), result = await work();
  show(name, `took ${ms(performance.now() - start)}, until ${ms(performance.now())}`);
  return result;
}
export function tookNow(name, work) {
  if (!on) return work();
  const start = performance.now(), result = work();
  show(name, `took ${ms(performance.now() - start)}, until ${ms(performance.now())}`);
  return result;
}

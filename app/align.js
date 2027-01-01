// Alignment belongs to a paragraph: state.aligns[n] is 'start', 'center' or 'end'; a missing one is 'start'.
const breaks = text => text.split('\n').length - 1;
const trim = aligns => aligns.slice(0, aligns.findLastIndex(align => align !== 'start') + 1);

// After an edit, paragraphs before and after the change keep their alignment, and new ones
// continue the paragraph they were typed in. The caret tells which of two equal breaks is new.
export function carryAligns(aligns, before, after, caret) {
  const shared = Math.min(before.length, after.length), same = n => before[before.length - 1 - n] === after[after.length - 1 - n];
  let head = 0, tail = 0;
  while (tail < Math.min(shared, after.length - caret) && same(tail)) tail++;
  while (head < shared - tail && before[head] === after[head]) head++;
  while (tail < shared - head && same(tail)) tail++;
  const first = breaks(before.slice(0, head)), last = breaks(before.slice(before.length - tail)), was = breaks(before) + 1, now = breaks(after) + 1;
  return trim(Array.from({ length: now }, (_, n) => aligns[n <= first ? n : n >= now - last ? was - now + n : first] || 'start'));
}
export function setAligns(aligns, from, to, align) {
  return trim(Array.from({ length: Math.max(aligns.length, to + 1) }, (_, n) => n >= from && n <= to ? align : aligns[n] || 'start'));
}

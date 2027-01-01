// The six master fonts hold Traditional characters, so with them Simplified writing is shown and
// exported in Traditional. Only what is drawn changes: the text itself stays as it was typed, and
// every character becomes exactly one, so caret, selection and lines stay true.
// The table comes from OpenCC (licenses/opencc.txt); scripts/build-traditional-table.py makes it
// and picks, for each character, the form that the fonts have.
const tableAddress = () => `${import.meta.env.BASE_URL}traditional/s2t-dcc7dae2.txt`;
let table = null, loading = null;

export function readTable(text) {
  const [pairs, both, shared, list] = text.split('\n'), chars = new Map(), phrases = new Map(), longest = new Map();
  const each = [...pairs];
  for (let i = 0; i < each.length; i += 2) chars.set(each[i], each[i + 1]);
  for (const entry of list.split('.')) {
    const [from, to] = entry.split(',');
    if (!from) continue;
    phrases.set(from, to || [...from].map(c => chars.get(c) || c).join(''));
    longest.set(from[0], Math.max(longest.get(from[0]) || 0, from.length));
  }
  // Characters that are written in one way of writing only tell which one a paragraph is in.
  const everyday = new Set(both), simplified = new Set([...chars.keys()].filter(c => !everyday.has(c)));
  const traditional = new Set([...chars.values()].filter(c => !chars.has(c))); for (const c of shared) traditional.delete(c);
  return { chars, phrases, longest, simplified, traditional };
}
// Resolves to false when it can't be had; asking again soon after gives the same answer.
export function loadTable() {
  if (!loading) loading = fetch(tableAddress()).then(r => { if (!r.ok) throw new Error('table'); return r.text(); })
    .then(text => { table = readTable(text); return true; })
    .catch(() => { setTimeout(() => { loading = null; }, 5000); return false; });
  return loading;
}
export const tableReady = () => !!table;

const count = (text, set) => { let n = 0; for (const c of text) if (set.has(c)) n++; return n; };
// kept: places whose character stays as typed; busy: a word still being composed, [from, to].
export function toTraditional(text, { kept = [], busy = null, using = table } = {}) {
  if (!using) return text;
  const { chars, phrases, longest, simplified, traditional } = using, stay = new Set(kept);
  const lean = part => Math.sign(count(part, simplified) - count(part, traditional)), whole = lean(text);
  let start = 0;
  return text.split('\n').map(part => {
    const from = start, way = lean(part) || whole;
    start += part.length + 1;
    let out = '';
    for (let i = 0; i < part.length;) {
      if (busy && from + i >= busy[0] && from + i < busy[1]) { out += part[i++]; continue; }
      const room = busy && from + i < busy[0] ? Math.min(part.length, busy[0] - from) - i : part.length - i;
      let size = Math.min(longest.get(part[i]) || 0, room), found;
      for (; size > 1; size--) if (found = phrases.get(part.slice(i, i + size))) break;
      if (!found) { const c = String.fromCodePoint(part.codePointAt(i)); size = c.length; found = chars.get(c) || c; if (found.length !== size) found = c; }
      for (let n = 0; n < size; n++) {
        // In Traditional writing 后, 里 or 干 are words of their own; only what can't be Traditional changes.
        const same = stay.has(from + i + n) || way < 0 && size > 1 && !simplified.has(part[i + n]) || way < 0 && size === 1 && !simplified.has(part[i]);
        out += same ? part[i + n] : found[n];
      }
      i += size;
    }
    return out;
  }).join('\n');
}

// A character typed again in the place of one that was changed is meant as typed: it is kept.
// Returns the places to keep after an edit, and what was just taken away, for the next edit.
export function carryKept(kept, before, after, caret, removed, shownBefore) {
  const grown = after.length - before.length;
  let first = 0;
  const limit = Math.min(before.length, after.length, caret, caret - grown);
  while (first < limit && before[first] === after[first]) first++;
  let last = 0;
  while (last < Math.min(before.length, after.length) - first && before[before.length - 1 - last] === after[after.length - 1 - last]) last++;
  const gone = before.slice(first, before.length - last), came = after.slice(first, after.length - last);
  const next = kept.filter(at => at < first).concat(kept.filter(at => at >= before.length - last).map(at => at + grown));
  if (!came && gone.length === 1) return { kept: next, removed: shownBefore[first] !== gone ? { at: first, char: gone } : null };
  const again = removed && (gone.length ? null : removed) || (gone.length === 1 && shownBefore[first] !== gone ? { at: first, char: gone } : null);
  if (again && again.at === first && came === again.char) return { kept: [...next, first].sort((a, b) => a - b), removed: null };
  return { kept: next, removed: null };
}

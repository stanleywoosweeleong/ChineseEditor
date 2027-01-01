import { apple, pointer } from './viewport.js';
import { createChoices } from './choices.js';
import { caretBox, indexAt, lineAt, rangeBoxes, step } from './text-layout.js';

const words = new Intl.Segmenter('zh', { granularity: 'word' });

// Length of the textarea's lines; half a cell to spare keeps rounding from breaking a column early.
const span = ({ vertical, perLine, size, gap, inline }) => vertical ? (perLine + .5) * (size + gap) : inline + gap + .25;

// Writing straight on the paper. The textarea lies over the paper with invisible text and
// takes the typing, input methods, clipboard and undo; what is seen (writing, caret and
// selection) is drawn from the same layout as the exported picture.
export function createEditor({ text, sheet, stage, workspace, caret, marks, choices: strip }, { onZoom, onMove, onCommit }) {
  let layout, scale = 1, zoomed = false, row, known = -1, composing = null, frame = 0;
  const touch = pointer, choices = createChoices(strip, text);
  const focused = () => document.activeElement === text;
  const head = () => text.selectionDirection === 'backward' ? text.selectionStart : text.selectionEnd;
  const place = (node, box) => {
    node.style.left = `${box.x * scale}px`; node.style.top = `${box.y * scale}px`;
    node.style.width = `${box.width * scale}px`; node.style.height = `${box.height * scale}px`;
  };

  function show() {
    if (!layout) return;
    const from = text.selectionStart, to = text.selectionEnd, active = focused();
    if (head() !== known) { known = head(); row = undefined; }
    const range = active && from !== to;
    // Phones tint the selection handles with the caret colour, so it returns for a selection.
    text.style.caretColor = range ? '#394d3b' : 'transparent';
    // An empty page shows its caret before the first tap, so it is clear where writing starts.
    caret.hidden = range || (!active && text.value !== '');
    const box = caretBox(layout, known, row);
    place(caret, layout.vertical ? { ...box, y: box.y - .75 / scale, height: 1.5 / scale } : { ...box, x: box.x - .75 / scale, width: 1.5 / scale });
    const boxes = range ? rangeBoxes(layout, from, to).map(b => [b, 'selected']) : [];
    if (composing) boxes.push(...rangeBoxes(layout, composing.start, composing.start + composing.length).map(b => [b, layout.vertical ? 'composing side' : 'composing']));
    marks.replaceChildren(...boxes.map(([b, name]) => { const mark = document.createElement('i'); mark.className = name; place(mark, b); return mark; }));
    lean(lineAt(layout, known, row).paragraph);
    onMove();
    // The word being typed, or after it the caret.
    if (!active || range && !composing) { choices.hide(); return; }
    const word = composing?.length ? boxes.at(-1)[0] : null, rect = sheet.getBoundingClientRect(), y = n => rect.top + n * scale;
    const at = word || (layout.vertical ? box : { y: box.y + box.height / 2 - layout.size * .6, height: layout.size * 1.2 });
    choices.follow({ top: y(at.y), bottom: y(at.y + at.height) }, layout.vertical ? undefined : y(at.y + at.height / 2), !!word);
  }
  // The textarea can hold one alignment only, so it takes that of the paragraph being written.
  function lean(paragraph) {
    const align = layout.lines.find(line => line.paragraph === paragraph)?.align || 'start', { vertical, margin, inline, gap } = layout;
    const room = inline + gap - span(layout), shift = margin + (align === 'center' ? room / 2 : align === 'end' ? room : 0);
    text.style.textAlign = align;
    text.style[vertical ? 'top' : 'left'] = `${shift * scale}px`;
  }
  function reveal() {
    if (!layout || !focused()) return;
    const c = caretBox(layout, head(), row), s = sheet.getBoundingClientRect(), w = workspace.getBoundingClientRect(), pad = Math.min(48, w.height / 5);
    const left = s.left + c.x * scale, top = s.top + c.y * scale, right = left + c.width * scale, bottom = top + c.height * scale;
    // Beside very large writing the caret can be longer than the room there is; then its middle shows.
    const shift = (from, to, start, end) => to - from > end - start ? (from + to - start - end) / 2 : Math.min(0, from - start) || Math.max(0, to - end);
    workspace.scrollTop += shift(top, bottom, w.top + pad, w.bottom - Math.max(pad, choices.room()));
    workspace.scrollLeft += shift(left, right, w.left + 14, w.right - 14);
  }
  function select(anchor, index, atRow) {
    if (anchor <= index) text.setSelectionRange(anchor, index, 'forward');
    else text.setSelectionRange(index, anchor, 'backward');
    known = index; row = atRow;
    show();
  }
  const hit = e => { const r = sheet.getBoundingClientRect(); return indexAt(layout, (e.clientX - r.left) / scale, (e.clientY - r.top) / scale); };

  // Mouse: place the caret, drag to select, double-click a word, triple-click a paragraph.
  let anchor = null;
  stage.addEventListener('mousedown', e => {
    if (e.button !== 0 || !layout || touch.matches) return;
    const box = workspace.getBoundingClientRect();
    if (e.clientX > box.left + workspace.clientWidth || e.clientY > box.top + workspace.clientHeight) return;
    e.preventDefault();
    text.focus({ preventScroll: true });
    const at = hit(e);
    if (e.detail === 2) {
      const word = [...words.segment(text.value)].find(w => w.index <= at.index && at.index < w.index + w.segment.length);
      if (word && word.segment !== '\n') { select(word.index, word.index + word.segment.length); return; }
    } else if (e.detail > 2) {
      const end = text.value.indexOf('\n', at.index);
      select(text.value.lastIndexOf('\n', at.index - 1) + 1, end < 0 ? text.value.length : end); return;
    }
    anchor = e.shiftKey ? (text.selectionDirection === 'backward' ? text.selectionEnd : text.selectionStart) : at.index;
    select(anchor, at.index, at.row);
  });
  addEventListener('mousemove', e => { if (anchor !== null) { const at = hit(e); select(anchor, at.index, at.row); reveal(); } });
  addEventListener('mouseup', () => { anchor = null; });
  // Before a long press the textarea lines up with the paragraph under the finger.
  stage.addEventListener('touchstart', e => { if (layout && e.touches.length === 1 && text.selectionStart === text.selectionEnd) lean(hit(e.touches[0]).paragraph); }, { passive: true });
  // Touch: a tap places the caret; the phone's own long press, handles and menu stay as they are.
  stage.addEventListener('click', e => {
    if (!touch.matches || !layout || (focused() && text.selectionStart !== text.selectionEnd)) return;
    // A tap beside the paper puts the keyboard away.
    if (!sheet.contains(e.target)) { text.blur(); return; }
    const at = hit(e);
    if (!focused()) text.focus({ preventScroll: true });
    if (at.index !== text.selectionEnd || text.selectionStart !== text.selectionEnd) select(at.index, at.index, at.row);
  });

  text.addEventListener('keydown', e => {
    if (!layout || e.isComposing || e.keyCode === 229 || e.ctrlKey || e.metaKey || e.altKey) return;
    const from = text.selectionStart, to = text.selectionEnd, forward = layout.vertical ? 'ArrowDown' : 'ArrowRight', back = layout.vertical ? 'ArrowUp' : 'ArrowLeft';
    let next;
    if (!e.shiftKey && from !== to && (e.key === forward || e.key === back)) next = { index: e.key === forward ? to : from };
    else next = step(layout, head(), head() === known ? row : undefined, e.key);
    if (!next) return;
    e.preventDefault();
    select(e.shiftKey ? (text.selectionDirection === 'backward' ? to : from) : next.index, next.index, next.row);
    reveal();
  });
  workspace.addEventListener('scroll', () => { if (choices.room()) show(); }, { passive: true });
  text.addEventListener('scroll', () => { text.scrollTop = 0; text.scrollLeft = 0; });
  text.addEventListener('compositionstart', () => { composing = { start: text.selectionStart, length: 0 }; text.classList.toggle('composing', apple); });
  text.addEventListener('compositionupdate', e => { if (composing) composing.length = (e.data || '').length; });
  text.addEventListener('compositionend', () => { composing = null; text.classList.remove('composing'); show(); onCommit(); });
  document.addEventListener('selectionchange', () => { if (focused() && anchor === null) { show(); cancelAnimationFrame(frame); frame = requestAnimationFrame(reveal); } });

  // The paper is enlarged while writing on a phone. It waits until the tap has been handled.
  let zoomTimer = 0;
  const zoom = on => { clearTimeout(zoomTimer); zoomTimer = setTimeout(() => { if (focused() === on) { zoomed = on && touch.matches; onZoom(zoomed); reveal(); } }, on ? 80 : 150); };
  text.addEventListener('focus', () => { show(); zoom(true); });
  text.addEventListener('blur', () => { const unfinished = composing; composing = null; text.classList.remove('composing'); show(); zoom(false); if (unfinished) onCommit(); });

  return {
    reveal, touch: () => touch.matches,
    // The word being composed, as [from, to].
    composing: () => composing && [composing.start, composing.start + composing.length],
    focus: () => text.focus({ preventScroll: true }),
    // First and last paragraph of the selection, or the one with the caret.
    paragraphs: () => [text.selectionStart, text.selectionEnd].map(at => text.value.slice(0, at).split('\n').length - 1),
    // Lay the textarea over the writing, so that input-method windows, selection handles
    // and the phone's menu appear in the right place.
    fit(next, nextScale) {
      layout = next; scale = nextScale;
      const { size, pitch, margin, gap, vertical, width, height, lines } = layout, px = n => `${n * scale}px`, style = text.style;
      style.writingMode = vertical ? 'vertical-rl' : 'horizontal-tb';
      // iPhone enlarges the whole app when a field under 16px is tapped.
      style.fontSize = touch.matches ? `${Math.max(16, size * scale)}px` : px(size);
      style.lineHeight = px(pitch); style.letterSpacing = px(gap);
      const edge = margin + size / 2 - pitch / 2, block = px(Math.max((lines.length + 1) * pitch, (vertical ? width : height) - margin - edge));
      style.width = vertical ? block : px(span(layout)); style.height = vertical ? px(span(layout)) : block;
      style.top = vertical ? '' : px(edge); style.left = vertical ? 'auto' : ''; style.right = vertical ? px(edge) : 'auto';
      text.scrollTop = 0; text.scrollLeft = 0;
      show();
    },
  };
}

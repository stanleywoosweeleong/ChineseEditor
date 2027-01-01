const segmenter = new Intl.Segmenter('zh', { granularity: 'grapheme' });
export const graphemes = text => Array.from(segmenter.segment(text), item => item.segment);

const punct = {'，':'︐','。':'︒','、':'︑','：':'︓','；':'︔','！':'︕','？':'︖','（':'︵','）':'︶','「':'﹁','」':'﹂','『':'﹃','』':'﹄','—':'︱','…':'︙'};
export const VERTICAL_FORMS = Object.values(punct).join('');
export const fontStack = font => `"${font}", "Noto Serif SC", serif`;
// Text past the end of the page is laid out too, so it can be seen and removed.
const SPARE_PAGES = 2;

// The fonts come in one thickness, so 粗細 draws round the edge of each stroke too, in proportion
// to the size. At the end of the slider 愛 and 靈 are still open; much further and they fill in.
export const WEIGHTS = 10;
const THICKEST = .03;
function put(c, edge, text, x, y) {
  c.fillText(text, x, y);
  if (edge) c.strokeText(text, x, y);
}

// Imported and calligraphy fonts often have no vertical punctuation, which would bring in marks
// from another typeface. Turn or move the font's own marks instead.
function paintOwnMark(c, edge, char, x, y) {
  if ('（）「」『』—…'.includes(char)) {
    c.save(); c.translate(x, y); c.rotate(Math.PI / 2); put(c, edge, char, 0, 0); c.restore();
    return;
  }
  const ink = c.measureText(char);
  const dx = (ink.actualBoundingBoxRight - ink.actualBoundingBoxLeft) / 2;
  const dy = (ink.actualBoundingBoxDescent - ink.actualBoundingBoxAscent) / 2;
  // A comma or stop low on the left moves to the upper right; a centred one stays put.
  if ('，。、'.includes(char)) put(c, edge, char, x - 2 * dx, y - 2 * dy);
  // ：；！？ stay upright, centred in the column.
  else put(c, edge, char, x - dx, y);
}

const prepare = (c, layout) => {
  c.font = `400 ${layout.size}px ${fontStack(layout.font)}`;
  c.textBaseline = 'middle';
  c.textAlign = layout.vertical ? 'center' : 'left';
  c.fontKerning = 'normal';
  if ('letterSpacing' in c) c.letterSpacing = layout.vertical ? '0px' : `${layout.gap}px`;
};

// The one layout: the screen, the caret and the exported picture all follow it.
// Canvas does not expose OpenType vertical advances. Use upright em cells for
// vertical Chinese; horizontal runs use the selected font's real shaping metrics.
// c is kept for measuring, so give it a context that nothing else draws on.
export function layoutText(c, state, width, height) {
  const size = Number(state.fontSize), pitch = size * Number(state.spacing), margin = state.margin;
  const vertical = state.orientation === 'vertical';
  const gap = size * Number(vertical ? state.verticalSpacing : state.horizontalSpacing);
  const inline = (vertical ? height : width) - 2 * margin, block = (vertical ? width : height) - 2 * margin;
  const layout = { font: state.font, ink: state.ink, weight: Number(state.weight) || 0, size, pitch, margin, vertical, gap, width, height, inline, lines: [], overflow: 0 };
  prepare(c, layout);
  // Width up to the end of the text, its last gap included. Older browsers add the gaps by hand.
  const spaced = 'letterSpacing' in c;
  layout.measure = text => vertical ? graphemes(text).length * (size + gap) : c.measureText(text).width + (spaced ? 0 : graphemes(text).length * gap);
  layout.perLine = Math.max(1, Math.floor((inline - size) / (size + gap) + 1e-6) + 1);
  layout.pageLines = Math.max(0, Math.floor((block - size) / pitch + 1e-6) + 1);
  const limit = layout.pageLines * (1 + SPARE_PAGES);
  let index = 0;
  for (const [paragraph, text] of state.text.split('\n').entries()) {
    const align = state.aligns?.[paragraph] || 'start';
    const add = (start, run) => {
      const row = layout.lines.length, room = inline - (run ? layout.measure(run) - gap : 0);
      layout.lines.push({ start, end: start + run.length, text: run, row, paragraph, align, over: row >= layout.pageLines, offset: align === 'center' ? room / 2 : align === 'end' ? room : 0 });
    };
    let run = '', count = 0, start = index;
    for (const char of graphemes(text)) {
      if (layout.lines.length >= limit) break;
      if (vertical ? count >= layout.perLine : run && layout.measure(run + char) - gap > inline) { add(start, run); start += run.length; run = ''; count = 0; }
      run += char; count++;
    }
    if (layout.lines.length >= limit) break;
    add(start, run);
    index += text.length + 1;
  }
  const over = layout.lines[layout.pageLines];
  // Empty lines alone past the end do not fill the page.
  if (over) layout.overflow = graphemes(state.text.slice(over.start).replace(/\s/g, '')).length;
  return layout;
}
// How far the lines reach past the page's left (vertical) or lower edge.
export const spill = layout => layout.lines.length > layout.pageLines ? Math.max(0, layout.lines.length * layout.pitch + 2 * layout.margin - (layout.vertical ? layout.width : layout.height)) : 0;

const across = (layout, line) => layout.margin + layout.size / 2 + line.row * layout.pitch;

export function paintText(c, layout) {
  prepare(c, layout);
  const edge = layout.size * THICKEST * Math.min(WEIGHTS, layout.weight) / WEIGHTS;
  if (edge) { c.lineWidth = edge; c.lineJoin = c.lineCap = 'round'; }
  const ownMarks = /^(custom|master)-/.test(layout.font);
  for (const line of layout.lines) {
    c.fillStyle = c.strokeStyle = line.over ? '#a5402a' : layout.ink;
    const begin = layout.margin + line.offset, middle = across(layout, line);
    if (layout.vertical) {
      const x = layout.width - middle;
      let y = begin + layout.size / 2;
      for (const char of graphemes(line.text)) {
        if (ownMarks && punct[char]) paintOwnMark(c, edge, char, x, y);
        else put(c, edge, punct[char] || char, x, y);
        y += layout.size + layout.gap;
      }
    } else if ('letterSpacing' in c || layout.gap === 0) put(c, edge, line.text, begin, middle);
    else {
      let prefix = '';
      for (const char of graphemes(line.text)) { put(c, edge, char, begin + layout.measure(prefix), middle); prefix += char; }
    }
  }
}

// Caret geometry. hint picks the line when an index ends one line and starts the next.
export function lineAt(layout, index, hint) {
  const hinted = layout.lines[hint];
  if (hinted && index >= hinted.start && index <= hinted.end) return hinted;
  return layout.lines.findLast(line => line.start <= index) || layout.lines[0];
}
function along(layout, line, index) {
  const before = line.text.slice(0, Math.max(0, index - line.start)), begin = layout.margin + line.offset;
  return before ? begin - layout.gap / 2 + layout.measure(before) : begin;
}
export function caretBox(layout, index, hint) {
  const line = lineAt(layout, index, hint), at = along(layout, line, index), middle = across(layout, line), half = layout.size * .55;
  return layout.vertical ? { x: layout.width - middle - half, y: at, width: 2 * half, height: 0 } : { x: at, y: middle - half, width: 0, height: 2 * half };
}
export function indexAt(layout, x, y) {
  const block = layout.vertical ? layout.width - x : y, inline = layout.vertical ? y : x;
  const row = Math.round((block - layout.margin - layout.size / 2) / layout.pitch);
  const line = layout.lines[Math.max(0, Math.min(layout.lines.length - 1, row))];
  let index = line.start, best = Infinity, at = line.start;
  for (const char of ['', ...graphemes(line.text)]) {
    at += char.length;
    const distance = Math.abs(along(layout, line, at) - inline);
    if (distance > best) break;
    best = distance; index = at;
  }
  return { index, row: line.row, paragraph: line.paragraph };
}
export function rangeBoxes(layout, from, to) {
  return layout.lines.filter(line => line.start < to && (line.end > from || (line.text === '' && line.start >= from))).map(line => {
    const start = along(layout, line, Math.max(from, line.start)), end = along(layout, line, Math.min(to, line.end));
    const length = Math.max(end - start, line.text ? 0 : layout.size * .3), middle = across(layout, line), half = layout.size * .6;
    return layout.vertical ? { x: layout.width - middle - half, y: start, width: 2 * half, height: length } : { x: start, y: middle - half, width: length, height: 2 * half };
  });
}
// Where an arrow key, Home or End leads; undefined when the key is not one of them.
export function step(layout, index, hint, key) {
  const line = lineAt(layout, index, hint);
  const move = (layout.vertical ? { ArrowDown: 'next', ArrowUp: 'previous', ArrowLeft: 1, ArrowRight: -1, Home: 'start', End: 'end' } : { ArrowRight: 'next', ArrowLeft: 'previous', ArrowDown: 1, ArrowUp: -1, Home: 'start', End: 'end' })[key];
  if (move === undefined) return undefined;
  if (move === 'start') return { index: line.start, row: line.row };
  if (move === 'end') return { index: line.end, row: line.row };
  if (move === 'next') {
    if (index < line.end) return { index: index + graphemes(line.text.slice(index - line.start))[0].length };
    const next = layout.lines[line.row + 1];
    return { index: !next ? index : next.start === index ? index + (graphemes(next.text)[0] || '').length : next.start };
  }
  if (move === 'previous') {
    if (index > line.start) return { index: index - graphemes(line.text.slice(0, index - line.start)).at(-1).length };
    const previous = layout.lines[line.row - 1];
    return { index: !previous ? index : previous.end === index ? index - (graphemes(previous.text).at(-1) || '').length : previous.end };
  }
  const target = layout.lines[line.row + move];
  if (!target) return { index: move < 0 ? line.start : line.end, row: line.row };
  const at = along(layout, line, index), middle = across(layout, target);
  return layout.vertical ? indexAt(layout, layout.width - middle, at) : indexAt(layout, at, middle);
}

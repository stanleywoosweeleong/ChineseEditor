const segmenter = new Intl.Segmenter('zh', { granularity: 'grapheme' });
const graphemes = text => Array.from(segmenter.segment(text), item => item.segment);

const punct = {'，':'︐','。':'︒','、':'︑','：':'︓','；':'︔','！':'︕','？':'︖','（':'︵','）':'︶','「':'﹁','」':'﹂','『':'﹃','』':'﹄','—':'︱','…':'︙'};
export const VERTICAL_FORMS = Object.values(punct).join('');
export const fontStack = font => `"${font}", "Noto Serif SC", serif`;

// Imported and calligraphy fonts often have no vertical punctuation, which would bring in marks
// from another typeface. Turn or move the font's own marks instead.
function paintOwnMark(c, char, x, y) {
  if ('（）「」『』—…'.includes(char)) {
    c.save(); c.translate(x, y); c.rotate(Math.PI / 2); c.fillText(char, 0, 0); c.restore();
  } else if ('，。、'.includes(char)) {
    // A mark low on the left moves to the upper right; a centred one stays put.
    const ink = c.measureText(char);
    const dx = (ink.actualBoundingBoxRight - ink.actualBoundingBoxLeft) / 2;
    const dy = (ink.actualBoundingBoxDescent - ink.actualBoundingBoxAscent) / 2;
    c.fillText(char, x - 2 * dx, y - 2 * dy);
  } else {
    // ：；！？ stay upright, centred in the column.
    const ink = c.measureText(char);
    c.fillText(char, x - (ink.actualBoundingBoxRight - ink.actualBoundingBoxLeft) / 2, y);
  }
}

// Canvas does not expose OpenType vertical advances. Use upright em cells for
// vertical Chinese; horizontal runs use the selected font's real shaping metrics.
export function paintText(c, state, width, height) {
  const size = Number(state.fontSize), line = size * Number(state.spacing), m = state.margin;
  const vertical = state.orientation === 'vertical';
  const gap = size * Number(vertical ? state.verticalSpacing : state.horizontalSpacing);
  c.fillStyle = state.ink;
  c.font = `400 ${size}px ${fontStack(state.font)}`;
  c.textBaseline = 'middle';
  c.fontKerning = 'normal';
  if ('letterSpacing' in c) c.letterSpacing = '0px';
  if (vertical) {
    let x = width - m - size / 2, y = m + size / 2;
    c.textAlign = 'center';
    const ownMarks = /^(custom|master)-/.test(state.font);
    for (const char of graphemes(state.text.replace(/\r\n?/g, '\n'))) {
      if (char === '\n') { x -= line; y = m + size / 2; continue; }
      if (y + size / 2 > height - m) { x -= line; y = m + size / 2; }
      if (x - size / 2 < m) return true;
      if (ownMarks && punct[char]) paintOwnMark(c, char, x, y);
      else c.fillText(punct[char] || char, x, y);
      y += size + gap;
    }
    return false;
  }
  c.textAlign = 'left';
  const nativeTracking = 'letterSpacing' in c;
  if (nativeTracking) c.letterSpacing = `${gap}px`;
  const measure = text => c.measureText(text).width + (nativeTracking ? -gap : Math.max(0, graphemes(text).length - 1) * gap);
  let y = m + size / 2;
  const paintLine = text => {
    if (y + size / 2 > height - m) return false;
    if (nativeTracking || gap === 0) c.fillText(text, m, y);
    else {
      // Older browsers: measure shaped prefixes and keep combining marks together.
      let prefix = '', index = 0;
      for (const char of graphemes(text)) {
        const x = m + c.measureText(prefix + char).width - c.measureText(char).width + index * gap;
        c.fillText(char, x, y); prefix += char; index++;
      }
    }
    y += line;
    return true;
  };
  for (const paragraph of state.text.replace(/\r\n?/g, '\n').split('\n')) {
    let run = '';
    for (const char of graphemes(paragraph)) {
      if (run && measure(run + char) > width - 2 * m) {
        if (!paintLine(run)) return true;
        run = '';
      }
      if (!run && measure(char) > width - 2 * m) return true;
      run += char;
    }
    if (run || paragraph === '') { if (!paintLine(run)) return true; }
  }
  return false;
}

const segmenter = new Intl.Segmenter('zh', { granularity: 'grapheme' });
const graphemes = text => Array.from(segmenter.segment(text), item => item.segment);

// Canvas does not expose OpenType vertical advances. Use upright em cells for
// vertical Chinese; horizontal runs use the selected font's real shaping metrics.
export function paintText(c, state, width, height) {
  const size = Number(state.fontSize), line = size * Number(state.spacing), m = state.margin;
  const vertical = state.orientation === 'vertical';
  const gap = size * Number(vertical ? state.verticalSpacing : state.horizontalSpacing);
  c.fillStyle = state.ink;
  c.font = `400 ${size}px "${state.font}", serif`;
  c.textBaseline = 'middle';
  c.fontKerning = 'normal';
  if ('letterSpacing' in c) c.letterSpacing = '0px';
  if (vertical) {
    let x = width - m - size / 2, y = m + size / 2;
    c.textAlign = 'center';
    const punct = {'，':'︐','。':'︒','、':'︑','：':'︓','；':'︔','！':'︕','？':'︖','（':'︵','）':'︶','「':'﹁','」':'﹂','『':'﹃','』':'﹄','—':'︱','…':'︙'};
    for (const char of graphemes(state.text.replace(/\r\n?/g, '\n'))) {
      if (char === '\n') { x -= line; y = m + size / 2; continue; }
      if (y + size / 2 > height - m) { x -= line; y = m + size / 2; }
      if (x - size / 2 < m) return true;
      c.fillText(punct[char] || char, x, y);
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

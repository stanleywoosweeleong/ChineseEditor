// With a separate keyboard, an iPhone or iPad floats the choices for the word being typed under
// that word, on glass. In the phone's dark mode they are white, and a page has no say in it:
// color-scheme and theme-color change neither this nor the keyboard. White on glass over paper can't
// be read, so while a word is being typed there is a dark strip across the paper behind them.
//
// To take it back: remove this file, #choices in style.css, and "choices" in editor.js.
import { apple, keyboardOpen } from './viewport.js';

// In the phone's points, measured on an iPhone: how tall the choices are, the clear space asked for
// above them, what the phone's own bar takes at the bottom of the screen, and what shows around them.
const TALL = 45, CLEAR = 6, FOOT = 60, AROUND = 4;
// Between two words the strip stays, so that it does not come and go with every word.
const REST = 1200;

export function createChoices(node, text) {
  const dark = matchMedia('(prefers-color-scheme:dark)'), measure = document.createElement('canvas').getContext('2d');
  let shown = false, timer = 0, top = 0;
  const wanted = () => apple && dark.matches && !keyboardOpen();
  // A page zoom makes a point of the phone smaller than a px of the page.
  const point = () => 1 / (window.visualViewport?.scale || 1);

  function hide() { clearTimeout(timer); timer = 0; shown = false; node.classList.remove('shown'); text.style.transform = ''; }

  // box is the word on the screen, with its underline; middle is the middle of its line, or of
  // nothing in 直書. Where the phone puts the choices depends on the invisible text in the field.
  function follow(box, middle, typing) {
    if (typing ? !wanted() : !shown) { if (shown) hide(); return; }
    const pt = point(), size = parseFloat(text.style.fontSize);
    measure.font = `400 100px ${text.style.fontFamily}`;
    const ink = measure.measureText('s'), line = ((ink.fontBoundingBoxAscent + ink.fontBoundingBoxDescent) / 100 || 1) * size / 2;
    const low = middle === undefined ? box.bottom : middle + line, high = middle === undefined ? box.top : middle - line;
    // Moving the invisible field down moves the choices away from the word.
    const shift = Math.max(0, box.bottom + CLEAR * pt - low), end = low + shift + TALL * pt;
    const above = end > document.documentElement.clientHeight - FOOT * pt && high - TALL * pt > 0;
    let from = above ? high - (TALL + AROUND) * pt : box.bottom + 1;
    const to = above ? box.top - 1 : end + AROUND * pt;
    if (!typing) from = Math.max(from, top);
    top = from;
    node.style.top = `${from}px`; node.style.height = `${to - (above ? from : box.bottom + 1)}px`;
    text.style.transform = typing && !above ? `translateY(${shift}px)` : '';
    shown = true;
    node.classList.add('shown');
    if (typing) { clearTimeout(timer); timer = 0; } else if (!timer) timer = setTimeout(hide, REST);
  }
  // The room to keep under the line being written.
  const room = () => shown ? (CLEAR + TALL + FOOT + 2 * AROUND) * point() : 0;
  return { follow, hide, room };
}

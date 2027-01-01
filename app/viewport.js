// The app is exactly as tall as the screen, in CSS alone (100dvh). Only the on-screen keyboard
// needs a measurement: it covers the page without making it shorter.
//
// visualViewport.scale is not used: with a page zoom chosen in the iPhone's Safari settings it
// reads 1.25 at rest, and a height multiplied by it pushes the app off the screen. How much
// narrower the view is than the page gives the pinch alone, whatever the page zoom.
export const pinch = (view, pageWidth) => { const by = pageWidth / view.width; return by > 1.02 ? by : 1; };

export function keyboardSpace(view, pageWidth, typing) {
  if (!view || !typing) return null;
  const by = pinch(view, pageWidth);
  // iPhone slides the page up when the keyboard opens; follow it, so the header stays in view.
  return { height: view.height * by, top: by === 1 ? Math.max(0, view.offsetTop) : 0 };
}

// To look at the keyboard layout on a computer: ?keyboard=320 leaves that much of the window
// uncovered while writing, as on a phone.
const uncovered = Number(new URLSearchParams(location.search).get('keyboard'));
export const pointer = uncovered ? { matches: true } : matchMedia('(pointer:coarse)');
// An iPad says it is a Mac, but a Mac has no touch screen.
export const apple = /iPhone|iPad|iPod/.test(navigator.userAgent) || /Mac/.test(navigator.platform) && navigator.maxTouchPoints > 1;
// On the screen, that is: with a separate keyboard only a low bar of the phone's own is there.
export function keyboardOpen() {
  const seen = window.visualViewport, page = document.documentElement;
  return !!uncovered || !!seen && page.clientHeight - seen.height * pinch(seen, page.clientWidth) > 120;
}
const view = () => uncovered && writing ? { width: document.documentElement.clientWidth, height: uncovered, offsetTop: 0 } : window.visualViewport;

// Writing counts as going on for a moment after the field is left, so that what follows from the
// keyboard closing happens in one step.
let writing = false, leaving;
const inField = () => !!document.activeElement?.matches('textarea,input:not([type=range],[type=file])');

export function fitWindow() {
  const root = document.documentElement, space = keyboardSpace(view(), root.clientWidth, writing);
  for (const [name, value] of [['--typing-height', space?.height], ['--typing-top', space?.top]]) {
    if (value === undefined) root.style.removeProperty(name); else root.style.setProperty(name, `${value}px`);
  }
}

export function followKeyboard() {
  window.visualViewport?.addEventListener('resize', fitWindow); window.visualViewport?.addEventListener('scroll', fitWindow);
  addEventListener('resize', fitWindow);
  document.addEventListener('focusin', () => { if (inField()) { clearTimeout(leaving); writing = true; } fitWindow(); });
  document.addEventListener('focusout', () => {
    clearTimeout(leaving);
    leaving = setTimeout(() => {
      if (inField()) return;
      writing = false;
      fitWindow();
      // iPhone can leave the page slid up after the keyboard has gone.
      if (scrollX || scrollY) scrollTo(0, 0);
    }, 150);
  });
  document.addEventListener('visibilitychange', fitWindow); addEventListener('pageshow', fitWindow);
  writing = inField();
  fitWindow();
}

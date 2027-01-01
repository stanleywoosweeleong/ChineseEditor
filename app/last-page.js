// A picture of the page as it was last drawn, kept on this device only, so that the next opening
// shows the writing at once, before its font has been read and unpacked. It carries a fingerprint
// of everything it was drawn from; when the page differs in any way, it is not shown.
const CACHE = 'inkstone-last-page-v1', ADDRESS = `${import.meta.env.BASE_URL}last-page`;
// Raise this when the same page would be drawn differently.
const DRAWING = 1;

export function fingerprint(page) {
  const text = JSON.stringify([DRAWING, page]);
  let a = 0xdeadbeef, b = 0x41c6ce57;
  for (let i = 0; i < text.length; i++) {
    const n = text.charCodeAt(i);
    a = Math.imul(a ^ n, 2654435761); b = Math.imul(b ^ n, 1597334677);
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return `${text.length}-${(a >>> 0).toString(36)}-${(b >>> 0).toString(36)}`;
}

export async function readLastPage(key) {
  try {
    const hit = await (await caches.open(CACHE)).match(ADDRESS);
    return hit?.headers.get('X-Page') === key ? await createImageBitmap(await hit.blob()) : null;
  } catch { return null; }
}

// True when it was kept. Failing is harmless: the next opening draws the page from its font.
export async function keepLastPage(key, page, width, height, colour) {
  const canvas = document.createElement('canvas'), c = canvas.getContext('2d');
  canvas.width = Math.floor(width * 1.5); canvas.height = Math.floor(height * 1.5);
  c.fillStyle = colour; c.fillRect(0, 0, canvas.width, canvas.height);
  c.drawImage(page, 0, 0, width * 1.5, height * 1.5);
  try {
    const picture = await new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', .92));
    if (!picture) return false;
    await (await caches.open(CACHE)).put(ADDRESS, new Response(picture, { headers: { 'Content-Type': 'image/jpeg', 'X-Page': key } }));
    return true;
  } catch { return false; }
  finally { canvas.width = canvas.height = 0; }
}

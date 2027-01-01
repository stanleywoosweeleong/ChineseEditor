// Read a font's own display name (Chinese first) from its OpenType name table.
// WOFF2 is Brotli-compressed, which browsers do not expose, so it keeps its file name.
async function nameTable(buffer) {
  const view = new DataView(buffer), signature = view.getUint32(0);
  const woff = signature === 0x774f4646;
  if (!woff && ![0x00010000, 0x4f54544f, 0x74727565].includes(signature)) return null;
  const count = view.getUint16(woff ? 12 : 4);
  for (let i = 0; i < count; i++) {
    const entry = woff ? 44 + i * 20 : 12 + i * 16;
    if (view.getUint32(entry) !== 0x6e616d65) continue;
    const offset = view.getUint32(entry + (woff ? 4 : 8));
    const stored = view.getUint32(entry + (woff ? 8 : 12));
    const bytes = buffer.slice(offset, offset + stored);
    if (!woff || stored === view.getUint32(entry + 12)) return bytes;
    return new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer();
  }
  return null;
}

export async function fontName(buffer, fallback) {
  try {
    const table = await nameTable(buffer);
    if (!table) return fallback;
    const view = new DataView(table), count = view.getUint16(2), strings = view.getUint16(4);
    const languages = [0x0404, 0x0c04, 0x1404, 0x0804, 0x1004, 0x0409];
    let best = fallback, bestRank = Infinity;
    for (let i = 0; i < count; i++) {
      const record = 6 + i * 12;
      if (view.getUint16(record) !== 3) continue;
      const language = languages.indexOf(view.getUint16(record + 4));
      const kind = [4, 1].indexOf(view.getUint16(record + 6));
      if (language < 0 || kind < 0) continue;
      const start = strings + view.getUint16(record + 10), length = view.getUint16(record + 8);
      const text = new TextDecoder('utf-16be').decode(new Uint8Array(table, start, length)).replace(/[\u0000-\u001f]/g, '').trim();
      const rank = language * 2 + kind;
      if (text && rank < bestRank) { best = text; bestRank = rank; }
    }
    return best;
  } catch { return fallback; }
}

"""Builds app/public/traditional/s2t-<hash>.txt from OpenCC's dictionaries.

  python3 scripts/build-traditional-table.py s2tdata.json STCharacters.txt TSCharacters.txt glyphs.json OUT_DIR

s2tdata.json   {"cn": [[simplified, traditional], ...], "tw": [[traditional, Taiwan form], ...], "hk": [...]},
               the dictionaries of opencc-js, flattened
ST/TSCharacters.txt  OpenCC's character tables with all their alternatives
glyphs.json    {font: "every character the master font draws"}

The table has four lines:
  1 pairs: simplified character, what it becomes
  2 those of them that are also ordinary Traditional characters (后, 里, 干 ...)
  3 characters that look like proof of Traditional writing but are used in Simplified too (著, 乾 ...)
  4 phrases, each followed by "," and its result, or "." when the characters alone give it
"""
import hashlib, json, os, sys
data, st_file, ts_file, glyph_file, out = sys.argv[1:]
data = json.load(open(data, encoding='utf8'))
table = lambda f: {a: b.split(' ') for a, b in (l.rstrip('\n').split('\t') for l in open(f, encoding='utf8') if '\t' in l)}
ST, TS = table(st_file), table(ts_file)
fonts = {k: set(v) for k, v in json.load(open(glyph_file, encoding='utf8')).items()}
every = set.intersection(*fonts.values())
wide = lambda s: len(s.encode('utf-16-le')) // 2
TW = {a: b for a, b in data['tw'] if len(a) == 1}
HK = {a: b for a, b in data['hk'] if len(a) == 1}
TW_BACK = {}
for a, b in list(TW.items()) + list(HK.items()): TW_BACK.setdefault(b, []).append(a); TW_BACK.setdefault(a, []).append(b)

def form(c, source=''):
    """Taiwan's form, or the nearest form of the same character that all six fonts have."""
    c = TW.get(c, c)
    if c in every: return c
    for other in TW_BACK.get(c, []):
        if other in every: return other
    return source if source in every else c

chars, phrases = {}, {}
for a, b in reversed(data['cn']):
    if len(a) != len(b): continue
    b = ''.join(form(y, x) for x, y in zip(a, b))
    if wide(a) != wide(b): continue
    if len(a) == 1: chars[a] = b
    else: phrases[a] = b
# Forms that OpenCC leaves alone and the fonts have under another code.
for c, f in {'着': '著', '棱': '稜', '硷': '鹼', '哗': '嘩', '叁': '參'}.items():
    if f in every and not chars.get(c, c) in every or c == '着': chars[c] = f
# 范 by itself is the surname far more often than 範, which comes in words (範圍, 模範).
chars.pop('范')
for name in ['余', '于']:
    for before, after in [('姓', ''), ('', '先生'), ('', '小姐'), ('', '太太'), ('', '老师'), ('', '老師')]:
        phrases[before + name + after] = before + name + after.replace('师', '師')
chars = {a: b for a, b in chars.items() if a != b or len(ST.get(a, [])) > 1}
def everyday(c):
    # Big5's first level: the 5401 commonest Traditional characters.
    try: code = int.from_bytes(c.encode('big5'), 'big')
    except UnicodeEncodeError: return False
    return 0xa440 <= code <= 0xc67e
ambiguous = {a for a in chars if everyday(a) or a == '着'}
traditional_only = {a for a, b in TS.items() if a not in b and a not in chars}
shared = {b for a, b in chars.items() if b != a and (b not in traditional_only or b in chars)}

single = lambda s: ''.join(chars.get(c, c) for c in s)
keep, longest = set(), {}
def convert(s):
    res, i = [], 0
    while i < len(s):
        for n in range(min(longest.get(s[i], 1), len(s) - i), 1, -1):
            if s[i:i + n] in keep: res.append(phrases[s[i:i + n]]); i += n; break
        else: res.append(chars.get(s[i], s[i])); i += 1
    return ''.join(res)
# Shortest first: a long phrase is kept only if characters and shorter phrases get it wrong.
while True:
    before = len(keep)
    for a in sorted(phrases, key=len):
        if a not in keep and convert(a) != phrases[a]: keep.add(a); longest[a[0]] = max(longest.get(a[0], 1), len(a))
    if len(keep) == before: break
text = '\n'.join([
    ''.join(a + b for a, b in sorted(chars.items())),
    ''.join(sorted(ambiguous)), ''.join(sorted(shared)),
    ''.join(a + ('.' if phrases[a] == single(a) else ',' + phrases[a] + '.') for a in sorted(keep))])
os.makedirs(out, exist_ok=True)
name = f"s2t-{hashlib.sha256(text.encode()).hexdigest()[:8]}.txt"
open(os.path.join(out, name), 'w', encoding='utf8').write(text)
print(name, len(text.encode()), 'bytes;', len(chars), 'characters,', len(ambiguous), 'ambiguous,', len(keep), 'of', len(phrases), 'phrases')
print('ambiguous', ''.join(sorted(ambiguous)))
print('shared', ''.join(sorted(shared))[:200])
# What still has no glyph: GB 2312 level 1, the 3755 commonest simplified characters.
common = [bytes([h, l]).decode('gb2312') for h in range(0xb0, 0xd8) for l in range(0xa1, 0xff) if not (h == 0xd7 and l > 0xf9)]
for k, have in fonts.items():
    miss = [chars.get(c, c) for c in common if chars.get(c, c) not in have]
    before = [c for c in common if c not in have]
    print(k, 'common', len(common), 'missing before', len(before), 'after', len(miss), ''.join(miss))

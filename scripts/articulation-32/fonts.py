"""Project presentation fonts recovered from the approved board files, never substituted.
BoardArial: the Arial program embedded in public/boards/cluster-letterheads.pdf (198 Latin characters).
Changeling Neo: subsets embedded in the letterhead file and in the InDesign SOM board (reference/ChangelingNeo-SOM-subset.cff).
Only the glyphs present in those subsets can be set. Missing glyphs raise an error instead of falling back."""
import io, json, re, tempfile
from pathlib import Path
import pymupdf as fitz
from fontTools.ttLib import TTFont
from fontTools.ttLib.tables._c_m_a_p import CmapSubtable

ROOT = Path(__file__).resolve().parents[2]
LETTERHEAD = ROOT / 'public/boards/cluster-letterheads.pdf'
REF = Path(__file__).resolve().parent / 'reference'
STD = json.load(open(REF / 'standards.json'))

def _letterhead_fonts():
    d = fitz.open(LETTERHEAD); out = {}
    for p in d:
        for x in p.get_fonts(full=True):
            if x[0] in out: continue
            name, ext, typ, buf = d.extract_font(x[0]); out[x[0]] = (name, ext, buf, x[4])
    # ToUnicode of BoardArial
    arial = [k for k, v in out.items() if 'Arial' in v[0]][0]
    obj = d.xref_object(arial); tu = int(re.search(r'/ToUnicode (\d+) 0 R', obj).group(1)); s = d.xref_stream(tu).decode('latin1'); m = {}
    for blk in re.findall(r'beginbfchar(.*?)endbfchar', s, re.S):
        for a, b in re.findall(r'<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>', blk): m[int(a, 16)] = chr(int(b[:4], 16))
    for blk in re.findall(r'beginbfrange(.*?)endbfrange', s, re.S):
        for a, b, c in re.findall(r'<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>', blk):
            for k in range(int(a, 16), int(b, 16) + 1): m[k] = chr(int(c, 16) + k - int(a, 16))
    return out, arial, m

def board_arial():
    """Arial as embedded in the approved letterhead, given a Unicode cmap so it can set new text."""
    fonts, xref, tounicode = _letterhead_fonts()
    t = TTFont(io.BytesIO(fonts[xref][2])); mac = t['cmap'].tables[0].cmap
    sub = CmapSubtable.newSubtable(4); sub.platformID, sub.platEncID, sub.language = 3, 1, 0
    sub.cmap = {ord(u): mac[code] for code, u in tounicode.items() if code in mac and len(u) == 1}
    t['cmap'].tables.append(sub)
    f = Path(tempfile.gettempdir()) / 'interface-board-arial.ttf'; t.save(f)
    return fitz.Font(fontfile=str(f)), set(sub.cmap), str(f)

def changeling():
    """Changeling Neo glyph sources in priority order."""
    fonts, _, _ = _letterhead_fonts(); out = [fitz.Font(fontbuffer=(REF / 'ChangelingNeo-SOM-subset.cff').read_bytes())]
    for k, (name, ext, buf, res) in fonts.items():
        if 'Changeling' in name: out.append(fitz.Font(fontbuffer=buf))
    return out

if __name__ == '__main__':
    a, chars, path = board_arial(); print('BoardArial', a.name, len(chars), 'chars; advance A', a.glyph_advance(ord('A')), 'has ×²–', [a.has_glyph(ord(c)) for c in '×²–·°'])
    for f in changeling(): print('Changeling', f.name, ''.join(c for c in 'ABCDEFGHIJKLMNOPQRSTUVWXYZ-|,7 abcdefghijklmnopqrstuvwxyz' if f.has_glyph(ord(c))), f.glyph_advance(ord('A')))

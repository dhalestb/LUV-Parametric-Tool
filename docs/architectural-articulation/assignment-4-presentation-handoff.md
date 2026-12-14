# Assignment 4 presentation: formats, templates, exports (handoff for Astra)

Status at this checkpoint: Stage A geometry is built and awaiting architectural review. Stage B and Stage C are not started.
The 7407 × 2160 pt SOM-format boards are discontinued for now. Every earlier board and illustration is preserved
(`public/boards/`, `public/architectural-articulation/production-3.1/`, `production-3.2/v1/Stage-A.pdf`, `production-3.2/v1/boards/`).
Nothing is pushed, merged or deployed.

## 1. The two formats

| | Assignment 4 Presentation Packet | Architectural Presentation Poster |
|---|---|---|
| Size | 22 × 11 in landscape, 1584 × 792 pt | 18 × 18 in, 1296 × 1296 pt |
| Background | black | black |
| Margin | 36 pt | 48 pt |
| Title | Changeling Neo 30 pt, filled, gold keyword then white, first glyph x 36, baseline 52 from top | Changeling Neo 36 pt, x 48, baseline 72 |
| Footer | Changeling Neo 9 pt outline, 0.3 pt line, #F7F6F5, left x 36, right edge 1548, baseline 772 | 10 pt outline, 0.33 pt line, left x 48, right edge 1248, baseline 1266 |
| Content area | y 84 to 752 | y 104 to 1240 |
| PDF | one coordinated multipage PDF (`sheet.packet`) | one PDF per poster |
| WebP, 150 ppi | 3300 × 1650 px | 2700 × 2700 px |
| PNG, 300 ppi | 6600 × 3300 px | 5400 × 5400 px |

The identity comes from `SOM - Design Space Exploration.pdf` (measured values in `scripts/articulation-32/reference/standards.json`):
gold-and-white Changeling Neo title, outlined Changeling Neo footer with the same two strings, the ten-colour palette, black ground.
The sizes above are the adaptation to the smaller sheets (SOM board: 100 pt title and 30 pt footer with a 1 pt outline on a 30 in tall sheet).
They are fixed in `scripts/presentation/standards.json`. Do not change them per board; compositions inside the content area are free.

Type inside the content area (all Arial Regular, as on the approved app boards): Heading 15 pt white capitals, Label 7.5 pt gold capitals,
Gold head 10 pt, Body 9/11.5, Caption 8, Note 8 #B9BEC6, Table 9/12.5, Table header 7.5, diagram labels 6.5 to 7 pt. Nothing below 6.5 pt.

## 2. Files

```
scripts/presentation/
  standards.json              formats, title/footer positions, styles, palette, export sizes
  sheet.py                    Sheet (page model), Canvas and Plan (vector drawing), export(), packet(), verify()
  idml.py                     IDML writer (frames, styles, swatches, links)
  a4_stepped_amphitheater.py  representative 22 × 11 sheet
  poster_template.py          reusable 18 × 18 poster, build() takes title, illustrations and captions
  indesign/finish-package.jsx opens each IDML in InDesign, re-finds links, saves INDD, exports PDF, writes a report
public/architectural-articulation/presentation/v1/
  packet/   A4-Stepped-Amphitheater-Site-Rule-Set.{pdf,webp,png,idml,json}   links/*.pdf (vector diagrams)
  posters/  Poster-Template-Exchange-Court.{pdf,webp,png,idml,json}          links/*.pdf
```

Python needs `pymupdf`, `fonttools`, `shapely`, `numpy`, `Pillow` (and the Stage A modules in `scripts/articulation-32`).
No font files are in the repository. `scripts/articulation-32/fonts.py` reads the Changeling Neo and Arial glyphs embedded in
`public/boards/cluster-letterheads.pdf` and in `scripts/articulation-32/reference/ChangelingNeo-SOM-subset.cff`.

## 3. Making a new sheet or poster

1. Render what the sheet needs from the model first (`scripts/articulation-32/drawings.py`), at a pixel size that gives at least
   300 ppi at the placed size: pixels = placed inches × 300. Never enlarge a preview. `Sheet.image` reports the effective ppi of
   every link and `verify` fails `rasterAt300` if one is lower.
2. Copy `a4_stepped_amphitheater.py` (packet) or call `poster_template.build(...)` (poster).
   - `s = Sheet('packet' | 'poster', '<File-Name>', 'packet' | 'posters')`
   - `s.title('GOLD KEYWORD', ' - WHITE REST')`, `s.footer()`
   - `s.panel(x0, x1, 'HEADING', 'GOLD LABEL')` returns the y where content starts
   - `s.image(path, x, y, w=…)` links a rendered PNG (optional pixel `crop`); nothing is copied or resampled
   - `s.diagram(key, x, y, w, h, draw)` draws vector linework with `Canvas`/`Plan` into `links/<sheet>-<key>.pdf` and places it
   - `s.put_text`, `s.put_para`, `s.put_lines` write editable text in a named style; `s.rule` draws a rule
   - `s.write()` writes PDF, WebP, PNG, IDML and the JSON report. `s.write(png=False)` skips the 300 ppi PNG.
3. `python -B scripts/presentation/<script>.py` and read `checks` in the JSON: page size, title and footer position, outline footer,
   raster ppi, WebP size.
4. Packet PDF: `sheet.packet([pdf1, pdf2, …], 'public/architectural-articulation/presentation/v1/packet/Assignment-4-Packet.pdf')`.
5. Website: use the `.webp` as the preview and link the `.pdf` for download. The 300 ppi PNG is an export, not a source;
   regenerate it from the PDF with `sheet.export(pdf, fmt)` instead of keeping extra copies.

Scales: state the scale in the caption and draw a bar. Plans use `Plan(canvas, x0, x1, z0, z1, ox, oy, feet_per_inch)`.
Ground floor: 1:240 (1 in = 20 ft) is mandatory. A 22 × 11 in sheet holds 440 × 220 ft; the campus is larger, so the ground floor
goes on coordinated sheets with a key plan and match lines (as `production-3.1/v1/Ground-tiles.pdf` did), never reduced.

## 4. InDesign

- The IDML holds live text frames (Title, Footer, Heading, Label, Gold head, Body, Note, Caption, Table, Table gold, Table header),
  the palette as RGB swatches named `Interface RRGGBB`, four layers (Background, Illustrations, Text, Title and footer) and
  linked, not embedded, graphics: model renders (PNG) and vector diagrams (PDF). Labels inside a diagram belong to the linked PDF.
- Link paths are absolute to this worktree (`windowsRoot` in `standards.json`, or `INTERFACE_WINDOWS_ROOT`). If the folder moves,
  run `finish-package.jsx` or relink in the Links panel.
- InDesign uses the installed Changeling Neo and Arial. Its title has the font's own kerning and can use any letter; the Python PDF
  can only use the letters embedded in existing PDFs (no F, J, Q, V, Z) and sets unknown pairs unkerned. Where they differ, the
  InDesign export is the authority.
- Native INDD: open the IDML and Save As, or run `finish-package.jsx`, which also writes `<name>-indesign.pdf` and
  `presentation/v1/indesign-report.txt` (missing links and fonts per document).
- The original `Assignment 4, SOM.indd` and the SOM boards are untouched. Reducing the SOM boards to these formats is a later,
  separate recomposition; do not scale them down.

## 5. Known limits at this checkpoint

- Poster template hero image (`05-court-axon.png`, 4400 px) lands at 264 ppi on 16.67 in. Render at 5000 px or more for final posters.
- The three final posters (corner, edge and internal cluster studies) are not made; the template is filled with Stage A court views.
- Model views keep material colours outside the ten-colour palette; diagrams and text use only the palette. Awaiting a decision.
- Fire access, accessibility, guards and loading are schematic and unverified. Client occupancy figures are not invented.

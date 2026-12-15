# N072 Waterfront Studio · B2.2 program revision

Local review under Design 7 brief revision 001. The architectural checkpoint is
`1037ef240660717ff632b1da022d92d6b4173d4b`. No architecture or grades changed.
The glass consultation room corner at Exit N4 remains open for review. All Centralized grades remain pending.

## Preview routes

Open [Current Architectural Studies](http://127.0.0.1:38419/site-development?workspace=articulation&review=b2-2-program#architectural-articulation)
or [original B2.2](http://127.0.0.1:38419/site-development?workspace=articulation&review=b2-2#architectural-articulation).
The bare Articulation URL now opens the program revision by request. The original investigation
is available through the archive, `review=investigation` and explicit `review=`.
`review=heights` still opens the inherited regions.

The inventory captured before editing is in `tmp/n072-program/before.json`. The matching
`verified-inventory.csv` lists before and after URLs, each file, both hashes and the HTTP result.
The counts below give each stage's own folder. Some reviews also link to shared files or related stages.

| Preview group | Stage | Review value | Prior files |
| --- | --- | --- | ---: |
| Overall Architecture | 3.1 | coordination | 126 |
| Landscape and Circulation | 3.2 A | landscape | 80 |
| Landscape and Circulation | 3.2 B1 | b1 | 19 |
| Development Archive | N072 original studio | b2-2 | 37 |
| Development Archive | N072 presentation | b2-1 | 31 |
| Development Archive | N072 pilot | b2 | 24 |
| Development Archive | 3 schematic studies | resolution | 105 |
| Development Archive | 2B.3 detailing | detail | 97 |
| Development Archive | 2B.2 client interiors | interiors | 608 |
| Development Archive | 2B.1 source geometry | source | 90 |
| Development Archive | 2B architecture and landscape | campus | 109 |
| Development Archive | 2A.1 descriptor studies | refinement | 20 |
| Development Archive | 2A interiors | development | 7 |
| Development Archive | 1A investigation | investigation | 5 |

All 1,728 inventoried files retained their SHA-256 hashes. The 1,376 prior public files include
18 shared files and a 3.1 Git attributes file. The latter is unlinked metadata and returns HTTP 400.
All other paths passed, including six new files. All 98 N072 files were downloaded and hash-checked.
The remaining public assets were checked by HTTP status and content length.

## Sheet 01

Run `python -B scripts/articulation-32/b2-2-program/program.py` in the existing presentation
environment. The script reuses the original board layout and packaged graphics, setting three
live text frames. Open only the new `tmp/n072-program/package/N072-01-Ground-Plan.idml`
in InDesign, resolve links from the adjacent Links folder, and save as INDD with the same stem.
Run the same command with `package` appended to assemble the portable ZIP and extract it for inspection.
Revised exports are under `public/architectural-articulation/production-3.2/v1/b2-2-program/`.
The viewer uses B2.2's original sheets 02 and 03, GLB, camera data and rendering sources.

- The three exported pages matched the supplied review PDF at 144 dpi. Against the prior set, only the three text areas changed.
- Each page measures 22 × 11 inches. Changeling Neo titles are 30 pt at (36, 52) pt. Outlined credits are 9 pt at baseline 772 pt. Gold labels are 11 pt and captions 12 pt. The 20 ft bar runs from 51 to 231 pt at y = 694 pt.
- The print PNG measures 6600 × 3300 pixels and WebP measures 3300 × 1650 pixels.
- InDesign 22.0.1.10 opened the three IDML and three INDD documents from a fresh extraction. All 17 graphics were available locally, all fonts were installed and no frame was overset. The 17 graphics and the four editable files for sheets 02 and 03 are byte-identical to the original package.
- Preview checks covered all original stage selectors, the height shortcut, the no-review default, older N072 bookmarks, anchor and query retention, reload, Back and Forward, keyboard activation, a 388 CSS pixel viewport and camera views L, K and Bank.


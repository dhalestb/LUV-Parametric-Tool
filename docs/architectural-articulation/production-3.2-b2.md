# The Interface | Production 3.2 B2 · N072 waterfront edge pilot
15 December 2026 · Brief revision 001 (`e1ec4b9`) · Design baseline B1 `1037ef240660717ff632b1da022d92d6b4173d4b` · For review, nothing committed

One proof of the drawing method: a furnished plan, a full occupied section and an eye-level view of N072, on three 22 × 11 in sheets drawn from one model. The saved buildings, placements, height regions, landscape, crossing, drive and descriptor formulas are unchanged; the B2 work adds only drawings, figures and test geometry.

## Files
- Sheets: `public/architectural-articulation/production-3.2/v1/b2/sheets/` with `B2-01-N072-Furnished-Plan`, `B2-02-N072-Occupied-Section`, `B2-03-N072-View-to-the-Bay` (`.pdf` vector, `.webp` 3300 × 1650, `.png` 6600 × 3300 at 300 ppi, `.json` measurements) and `B2-N072-Review.pdf` (all three).
- InDesign: `b2/B2-N072-package.zip` contains three IDML, three INDD saved in InDesign 2027, `Links/` (6 renders, 5 vector overlays), `Open-local.jsx`, `Readme.txt`. Links are relative (`file:Links/...`).
- Drawings: `b2/illustrations/` (renders), `b2/Drawings.json` (windows, cameras, scales), `b2/Vectors.json` (cut linework), `b2/Checks.json` (plan checks), `b2/Verification.json` (export and InDesign checks).
- Preview: `review=b2` (`src/components/articulation/B2Review.tsx`; Workspace.tsx gains one nav entry and one branch).
- Diagnostics: `production-3.2-b2-diagnostics.md`.

## Method (scripts/articulation-32/b2, run from that folder with Python 3)
1. `model.py`: one scene, Production 3.1 `Northern.glb` + B1 `Landscape.glb` + Miami context. Nothing is written back to the models.
2. `pilot.py`: seat positions read from the saved chairs and benches, plus a figure set for day and evening (representation only).
3. `checks.py`: 0.2 ft occupancy grid from saved geometry 0.35–6.6 ft above the floor; routes, widest clear passage, chair clearances, door data, stair data, proposals P1 and P2.
4. `b2draw.py plan | evening | mezz | section | stair | view`: renders at 37.5 px per ft (300 ppi at 1/8 in = 1 ft; mezzanine and evening at 1/16 in). Each call runs in under a minute.
5. `vec.py`: vector cut lines from the same model.
6. `sheets.py all`, then `sheets.py review`: sheets on the 22 × 11 master (`scripts/presentation/sheet.py`, `idml.py`), IDML package, combined PDF. B2 type sizes come from `b2/standards-b2.json` and are applied in memory, so the earlier templates are untouched.
7. `verify.py`: measures the exported PDFs.
8. InDesign: extract the zip to a fresh folder, open each IDML (or run `Open-local.jsx`), check preflight and links, save INDD.

For another study: change `PLAN`, `SEC`, `STAIR`, `MEZZP`, `VIEWS` in `b2draw.py`, the figure set in `pilot.py`, the test points in `checks.py`, and the texts in `sheets.py`.

## Typography (measured in the exported PDFs)
Title Changeling Neo 30 pt, gold keyword + white, x 36, baseline 52, horizontal. Footer Changeling Neo 9 pt outline 0.3 pt, baseline 772, left x 36, right edge 1548, wording as the master. Body Arial 11/14, annotations, legends and scale labels 10, table header 9.5, nothing below 9.5. The PDF title can only use the letters embedded from earlier boards (no F, J, Q, V, Z, no digits but 7), so the PDF titles read "BAY EDGE - …"; InDesign sets them in the installed font.

## Proposed (not approved)
- P1: open the 7 ft work-bay screen and transom 0-54 beside the consultation room. The saved route from the stair to N4 narrows to 2.68 ft at R1; with P1 a continuous route of at least 3.1 ft (100 ft) is found. Moving the room 1.5 ft toward the street also works (3.6 ft) but crowds its sliding door.
- P2: move the low team rail on the bay side of the critique table 1.8 ft toward the bay. The two bay-side chairs sit 0.6 ft from it.
- Evening use: same furniture, 22 people drawn on checked free floor. No capacity is claimed.

## Outstanding
- The saved stair is one straight flight of 16 risers with no landing and no return flight; the brief's return flight does not exist in the model. Confirm before carrying "first flight" (sheet 20) forward.
- S4 is not on sheet 20; it is the fourth Southern door (sheets 2, 6, 10). Not carried forward.
- One stair serves the mezzanine; a second route is not established. The mezzanine stairs still converge at N3 (B1).
- True north is unconfirmed; drawings use the project plan convention (bay below, north cluster left).
- Code compliance, guards, structure, accessibility and capacity are not verified.
- Preview not checked in a browser: the local dev server was not running. Start it with `node node_modules/next/dist/bin/next dev --hostname 127.0.0.1 --port 38419` and open `/site-development?workspace=articulation&review=b2`. TypeScript check not run.

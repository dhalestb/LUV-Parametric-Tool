# The Interface | Production 3.2 B2.1 · N072 presentation proof
15 December 2026 · Brief revision 001 (`e1ec4b9`) · B2 pilot kept unchanged · For review at the N072 presentation gate, nothing committed

Three N072 boards revised for a reviewer who has not seen the project, after `N072-Studio-Boards.pdf` (handoff package). The approved geometry, heights, exterior amphitheater, drive, descriptor formulas and master brief are unchanged. Neither core option is adopted; every Centralized grade stays pending Daniel's review. Technical findings that do not belong on the boards are in `production-3.2-b2-1-technical.md`.

## Files
- Boards: `public/architectural-articulation/production-3.2/v1/b2-1/sheets/` — `N072-01-Ground-Plan`, `N072-02-Studio-Section`, `N072-03-Inside-the-Studio` (`.pdf` vector, `.png` 6600 × 3300 at 300 ppi, `.webp` 3300 × 1650, `.json` layout record) and `N072-Studio-Boards.pdf` (all three).
- InDesign: `b2-1/N072-Studio-package.zip` (21 files): three INDD saved in InDesign 2027 from a fresh extraction, three IDML, `Links/` (7 renders, 6 vector overlays, relative `file:Links/…`), `Open-local.jsx`, `Readme.txt`.
- Renders: `b2-1/illustrations/`. Records: `Drawings.json`, `Vectors.json`, `Checks.json`, `Floor-integrity.json`, `View-study.json`, `Table-test.json`, `Verification.json`. Seawall evidence: `b2-1/evidence/`.
- Preview: `review=b2-1` (`src/components/articulation/B21Review.tsx`, one nav entry and one branch in `Workspace.tsx`). `review=b2` is unchanged.
- Scripts: `scripts/articulation-32/b2-1/` (copied from `b2/`; `b2/` untouched): `model.py` (corrections, waterfront connection), `floorcheck.py`, `viewsearch.py`, `tabletest.py`, `trace.py`, `b2draw.py`, `vec.py`, `checks.py`, `sheets.py`, `verify.py`, `standards-b21.json`.

## Method
`python -B floorcheck.py` → `b2draw.py plan | evening | mezz | section | stair | view` → `vec.py` → `checks.py` → `sheets.py all` → `sheets.py review` → `verify.py`. Extract the zip to a new folder, open each IDML in InDesign, check links, fonts and preflight, save INDD beside it, copy the INDD into `tmp/b2-1/package`, run `sheets.py review` again.

## Corrections at the source (model.py, `CORRECTIONS`)
The saved `Northern.glb` is not rewritten; the corrections are applied by the loader, so every drawing uses the same corrected geometry and the B2 display lift of floor finishes (+0.03 ft) is removed.
1. **Darker beige strip beside the stair (removed).** Element `room-within-volume/perimeter hall floor / N072-studio interior circulation aisle wearing surface`: 108 ft², X 1263.2–1266.8 × Z −1975 to −1945, material `walk` (exterior paving), top +1.403 ft, coplanar with the retained ground slab (z-fighting). It is the 3.6 × 30 ft analytical clearance probe ("interior circulation aisle", `route: true`, `scripts/articulation-interior-studies.cjs` line 159) emitted as a 0.12 ft wearing surface by `scripts/articulation-source/build.cjs` lines 470–494. Classification: analysis overlay turned into geometry; unintended.
2. **Pale area around it (filled).** The N-02 terrazzo finish omitted the same probe and stair footprint (336.3 ft², X 1256–1273 × Z −1975 to −1945), exposing the bare slab. The terrazzo continues at its own level, +1.433 ft, top surface only.
3. **Stair-head sill overlap (trimmed).** 2.1 ft² of the mezzanine finish lay flush under the steel sill; the finish now stops at the sill.
4. **Slab pads showing through the floor (buried).** Square pads on the retained slab (top +1.44) stood 0.007 ft above the +1.433 finish and appeared as pale squares once the display lift was removed (N-02/N-03 107 ft², N-05 60 ft²). Their tops and short sides inside the finish build-up are removed where a finish covers them.
The N-03 ash / N-02 terrazzo change at Z ≈ −1975 is a programme boundary and stays as a deliberate transition. After correction: N-02, N-03 and N-05 have no finish gap, foreign surface, coplanar overlap or protrusion; the only open area at the mezzanine is the 139.5 ft² stair opening, correctly classed as a void.

## Requirement for later studies (floor integrity)
Run `floorcheck.py` (or its rules) before any presentation render. Per occupied room: (1) the finish covers the footprint except real voids; (2) no exterior or analysis material on an occupied floor; (3) no coplanar overlaps between different elements; (4) nothing stands 0.005–0.05 ft above a finish. Fix failures in the model or its loader, never by lifting, masking or painting. Generator rule to adopt when the source generators are next revised (not applied here): clearance probes are analysis only — `build.cjs` must not emit wearing surfaces for `route` probes, and finishes must not subtract probe footprints. Analysis overlays never appear in presentation renderings.

## Proposed (not approved)
- Promenade connection to the seawall (gold): the context promenade stops 6.34–6.98 ft short of the seawall along the whole N072 frontage (121 stations; 6.49 ft at Section A2). A separate 1 ft deep strip meets the promenade at +0.653 and the wall top at +0.712. Water stays on the bay side. Shown in gold on sheet 02 and in `evidence/`.
- Evening gathering (sheet 01): figures on free floor; not a capacity.
- P1 (screen and transom 0-54) and P2 (rail shift) remain in the technical record only.

## Typography and export (measured, `Verification.json`)
Title Changeling Neo 30 pt gold + white, x 36, baseline 52, horizontal; credits 9 pt outlined 0.3 pt, baseline 772; header 10.5; labels 11; body 12/16; scale and notes 10; nothing under 10. 20 ft = 180.0 pt (sheets 01, 02); stair width 36.0 pt = 4 ft; floor to floor 83.25 pt = 9.25 ft; detail gap 175.31 pt = 6.49 ft at 3/8 in. Placed renders 300–400 ppi (locator 1256 ppi). No text collisions, none outside the margins, none of the removed terms.

## Astra handoff
The presentation standard to approve is the three boards in `b2-1/sheets`. Before applying it to S015 or N008: run the floor-integrity check, choose a camera with `viewsearch.py` (65–80° horizontal field, monitor clear of the meeting, stair and edge readable), draw stairs from tread elements, keep diagnostics in the technical record, and write one concrete observation per drawing. Do not start those studies until Daniel approves the N072 standard.

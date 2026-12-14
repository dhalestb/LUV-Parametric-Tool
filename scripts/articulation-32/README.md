# The Interface / Production 3.2 Stage A

Inter-cluster Stepped Amphitheater landscape. This folder builds a derivative on top of the Production 3.1 checkpoint `fa874e0e2177f9966d1b58fc26baa672338703d1`. It reads the two saved Miami clusters and `production-3.1/v1` and writes only to `public/architectural-articulation/production-3.2/v1`. It never edits either input.

Open the Preview with `?workspace=articulation&review=landscape#architectural-articulation`, or `production-3.2/v1/Report.html` for the index.

## What it makes

- `Landscape.glb`, `Landscape.3dm` — the new terraces, banks, half risers, ramps, planters, planting, drive, crossings and court as meshes. World feet, Y up; the GLB root carries the metre conversion; Rhino is X, −Z, Y in feet.
- `Miami-site.glb` — the Production 3.1 combined site with the four earlier `Exchange court` nodes left out of the scene and the new landscape added.
- `Landscape.json` — verified source parameters, attachment boundaries, levels, areas, vehicle geometry and checks.
- `illustrations/*.png`, `Illustrations.json` — model views without text, with the camera or window of each.
- `Stage-A.pdf` — ten 22 × 11 in review sheets, vector text over the model views.
- `Review.json`, `Report.html`, `Verification.json` — Preview record, index and read-back checks.

## Reproduction

Python 3.10+ with numpy, scipy, shapely, numba, mapbox_earcut, rhino3dm, Pillow, reportlab, pypdf. `pdftoppm` is optional (rejected-option panel). From the repository root:

```
python -B scripts/articulation-32/landscape.py
python -B scripts/articulation-32/drawings.py source axon
python -B scripts/articulation-32/drawings.py plans compare
python -B scripts/articulation-32/drawings.py sections views
python -B scripts/articulation-32/sheets.py
python -B scripts/articulation-32/release.py
```

`drawings.py` with no argument renders everything in one run and needs about 2 GB of memory. Flattened Production 3.1 meshes are cached in the system temp folder, not in the repository.

## Files

- `source.py` — reads the saved clusters and Production 3.1; recovers the `vertical-walls` territory, stages, banks, perimeter segments and formation parameters.
- `design.py` — the plan: strip, level fields, circulation, drive, court. All parameters are at the top.
- `mesh.py`, `landscape.py` — solids and exports.
- `raster.py`, `render.py`, `drawings.py` — one z-buffer renderer for plans, sections, axonometrics and perspectives.
- `sheets.py`, `release.py` — sheets, Preview record, verification.

## Rule

The saved Stepped Amphitheater rule is: banks rise away from a low stage, 0.96 ft (0.12 × 8 ft letter) for each 3.5 ft of offset. The extension applies the same rule with three kinds of stage: the court at the drive crossing, the inner court edge, and the developed terrace levels that already reach the two attachment boundaries. Levels sit on one 0.96 ft lattice from the court at +1.303 ft: 2.263, 3.223 (T1), 4.183, 5.143 (T2). Walking steps are the existing `garden half riser` module of 0.48 ft.

## Not verified

Fire department access and turning, site grades (the context street is 2 to 3 ft above the inherited site slab), structural loading, accessibility, guards, planting. Sheets are set in Helvetica when Windows Arial is not present; final typography belongs to Stage C. All Centralized grades remain pending. No descriptor formula is touched.

# The Interface | Miami Innovation Exchange
## Production 3.2 Stage A handoff / 13 December 2026

**Status** - Stage A complete and waiting for the owner's architectural review. Stages B and C have not been started. Nothing here is committed: the files below are untracked or modified in the worktree on `feature/architectural-articulation` at `fa874e0e2177f9966d1b58fc26baa672338703d1`.

**Scope** - A three-dimensional terraced landscape that extends the Stepped Amphitheater (rule id `vertical-walls`) from the Southern cluster `9071c4ff` to the Northern cluster `5012c4a1`, with a central fire and service drive, flush crossings and a shared court. Production 3.1 and the saved clusters are read-only inputs and are unchanged (see `Verification.json`).

## Where things are

- Outputs: `public/architectural-articulation/production-3.2/v1/`. Start with `Report.html` or `Stage-A.pdf`.
- Generator: `scripts/articulation-32/` (see its README for the run order).
- Preview: two small edits in `src/components/articulation/Workspace.tsx` and `SourceDevelopment.tsx` add the tab "Inter-cluster landscape · 3.2 Stage A" (`review=landscape`). It loads the Production 3.1 building GLBs and `production-3.2/v1/Landscape.glb` through `production-3.2/v1/Review.json`. All other tabs behave as before.
- Working diagnostics from the investigation: `tmp/stage-a/` (safe to delete).

## Findings that shaped the design

- The typology meets the polygon perimeter at four places only. Two face the court: Southern 41.4 ft from (1084.9, -2291.7) to (1098.5, -2254.8), and Northern 58.3 ft from (1219.3, -2062.7) to (1172.4, -2039.5). They do not face each other and sit 225 ft apart.
- Verified saved parameters: platform 0.75 ft, stage offset 0.8 ft, tread 3.50 / 3.52 ft measured, rise 0.96 ft, 8 banks, 8 ft letters.
- At both court-facing boundaries the developed Production 3.1 surface is T1 (3.22 ft) and T2 (5.14 ft). The T4 crown walks stop 27 to 28 ft inside. The extension therefore continues T2 and T1 and descends to a shared court at +1.30 ft.

## Decisions waiting for the owner

1. Approve or redirect the strip alignment, the T2 / T1 / court levels and the hammerhead position.
2. Confirm true north. Plans (Production 3.1 and Stage A) use Z to the right and X down, which mirrors the 3D views.
3. Confirm how the street grade should meet the site. The context street is 2 to 3 ft above the inherited slab.
4. Decide whether the Production 3.1 court deck, rain garden and canopy should be retired for good. They are only left out of the 3.2 site model.

## Not done, on purpose

No push, merge, deploy, video, packet regeneration, descriptor change or Centralized grade. Section 8 of the brief (ground floor, egress, cores, glazing, roofs, illustration defects) is untouched.

## Representative board for approval (presentation standards)

One board only, for comparison before any other board is regenerated:
`public/architectural-articulation/production-3.2/v1/boards/Stepped-Amphitheater-Site-Rule-Set.pdf`
(7407 × 2160 pt = 102.875 × 30 in), with `-7407x2160.png` (1:1, the app board-mode size), `-200ppi.png`
(20575 × 6000 px), `.json` (measured title, footer, fonts, image resolution) and `Title-footer-comparison.png`.

- Generator: `python -B scripts/articulation-32/board.py [print]` (needs `pymupdf`, `fonttools`; run after `landscape.py` and `drawings.py`).
- Standards measured from `SOM - Design Space Exploration.pdf` (InDesign 22.0 export) and from `public/boards/*.pdf` are recorded in
  `scripts/articulation-32/reference/standards.json`. `fonts.py` loads the only font data available: the Changeling Neo subsets embedded in
  the SOM PDF and in `public/boards/cluster-letterheads.pdf`, and the ArialMT subset embedded in the letterhead.
- Title: ChangelingNeo 100 pt, filled, gold keyword then white, first glyph x 96.2, baseline 148.5 from the top, tracking 0.
- Footer: ChangelingNeo 30 pt, outline text (render mode 1, 1 pt line, #F7F6F5), left x 96.23 baseline 2129.28, right edge 7362.69 baseline 2126.28.
- Not available, so not used or not exact: the full Changeling Neo font (no F, J, Q, V, Z capitals; pair kerning only where an existing
  title shows the pair), Minion Variable Concept (subtitle and gold heads on the SOM board), Minion Pro (SOM body text), Arial Bold.
  The panel typography follows the approved app board, which is ArialMT throughout.
- Stop here. The standards are not applied to any other board until this one is approved.

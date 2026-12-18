# The Interface | Production 3.2 B2 · technical diagnostics
15 December 2026 · Companion to production-3.2-b2.md · Values from b2/Checks.json and b2/Verification.json

## Baseline
- Branch feature/architectural-articulation, HEAD e1ec4b9 (brief 001, documentation), parent 1037ef2 (B1 design). Both present in history.
- 8Review.pdf and b1/Review.pdf have the same SHA-256 (2d32bb69…). Sheet 01 title 30 pt at x 36 / baseline 52; footer 9 pt outline 0.3 pt at baseline 772, right edge 1548.
- Northern.glb and B1 Landscape.glb hashes match B1 Review.json; N072.glb matches N072.json. No model file was written.

## N072 in the model
- Saved study window X 1224–1314, Z −2044 to −1938; rooms N-03 (ground, 2,035 ft² scheduled, 8.35 ft clear), N-05 (mezzanine, 1,614 ft², 11.25 ft clear), N-02. Levels +1.40 and +10.65. Five 5 ft field cells around (1275, −1985), as sheet 20.
- Stair: 15 treads, 16 risers, rise 0.578 ft, going 1.0 ft, width 4.0 ft, foot Z -1955.35, head Z -1970.88, X [1258.0, 1262.0], 1 flight, 0 landings.
- N4: centre [1295.75, -2040.88], outward [0.474, -0.88], 4.25 ft between jamb centres, 4.1 ft clear, leaf 4.17 ft, outward swing (saved).
- Consultation room: sliding leaf 3.67 ft on a 9.28 ft track. Washroom leaf 3.39 ft, inward.

## Route screen (0.2 ft grid; obstacles = saved model between 0.35 and 6.6 ft above the ground floor finish; clearance = distance to the nearest obstacle or floor edge. Geometric screening, not a code or accessibility review.)
| Route | Widest clear (ft) | 3 ft route |
|---|---|---|
| consultation-N4 | 2.68 | none; pinch at [1267.1, -1982.7] |
| critique-N4 | 3.20 | 46.4 ft, narrowest 3.12 ft |
| stairFoot-N4 | 2.68 | none; pinch at [1267.1, -1982.7] |
| stairFoot-northEdge | 3.96 | 14.2 ft, narrowest 3.96 ft |
| consultation-stairFoot | 4.00 | 31.1 ft, narrowest 3.12 ft |

With P1:
| Route | Widest clear (ft) | 3 ft route |
|---|---|---|
| consultation-N4 | 4.00 | 69.7 ft, narrowest 3.12 ft at [1290.5, -2035.9] |
| critique-N4 | 3.20 | 46.4 ft, narrowest 3.12 ft at [1290.5, -2035.9] |
| stairFoot-N4 | 4.80 | 100.3 ft, narrowest 3.12 ft at [1290.5, -2035.9] |
| stairFoot-northEdge | 3.96 | 14.2 ft, narrowest 3.96 ft at [1262.1, -1939.5] |
| consultation-stairFoot | 4.00 | 31.1 ft, narrowest 3.12 ft at [1263.1, -1954.1] |

## Chairs and figures
- Clear behind seat backs, every saved ground-floor chair (ft; none = more than 8 ft): N-02 studio 2 at (1270.7, -1965.9) none; N-02 studio 2 at (1268.1, -1968.9) 7.1; N-02 studio 3 at (1277.0, -1951.4) none; N-02 studio 3 at (1274.3, -1954.3) none; N-02 studio 5 at (1283.2, -1936.9) 0.6; N-02 studio 5 at (1280.6, -1939.8) 4.9; N-02 studio 13 at (1264.4, -1935.4) 0.4; N-03 studio 2 at (1284.9, -2012.8) none; N-03 studio 2 at (1284.6, -2016.5) none; N-03 studio 3 at (1277.9, -2034.7) none; N-03 studio 3 at (1277.5, -2038.4) none; N072 forum 2 at (1276.5, -1997.6) none; N072 forum 2 at (1280.6, -1998.0) 0.6; N072 forum 2 at (1276.3, -2000.0) none; N072 forum 2 at (1280.4, -2000.4) 0.6. The two bay-side critique chairs (0.6 ft) are the basis of P2; two N-02 chairs at the plan edge (0.6 and 0.4 ft) are outside this study.
- Standing figures: 24 checked, all on floor with radius at least 1.22 ft.

## Not performed
- Preview in a browser (dev server not running); TypeScript and lint.
- InDesign PDF export from the INDD files.
- Code, accessibility, guard, structural and capacity checks.

# The Interface | Production 3.2 B2.1 · N072 technical record
15 December 2026 · Kept off the presentation boards. Plan checks on a 0.2 ft occupancy grid of the corrected model, 0.35–6.6 ft above the floor (`b2-1/Checks.json`). Nothing here is a verified code, egress or accessibility finding.

## 1. Floor geometry beside the stair
See `production-3.2-b2-1.md`, "Corrections at the source". Evidence: `b2-1/Floor-integrity.json` (saved model versus corrected model, per room).

| Check | Saved model | Corrected |
|---|---|---|
| N-02 finish gap | 336.3 ft² exposed slab (X 1256–1273, Z −1975 to −1945) | 0 |
| N-02 foreign material | 108 ft² `walk` (probe wearing surface) | none |
| N-02 coplanar overlap | 101.9 + 5.8 ft² (probe on retained slab) | none |
| N-02/N-03 protrusion | 107.3 ft² slab pads at +1.439 | none |
| N-05 overlap / protrusion | 2.1 ft² sill on finish; 60.1 ft² pads at +10.689 | none |
| N-05 opening | 139.5 ft², void | 139.5 ft², void (stair) |

Two other N-02 finish holes lie outside the N072 window (64 ft² at X 1244–1254, Z −1908 to −1899; 228 ft² at X 1225–1248, Z −1925 to −1915); they are reported, not corrected.

## 2. Seawall gap (Section A)
The printed B2 Section A showed about 58.44 pt (6.49 ft at 1:96) between the promenade and the landward face of the seawall. Traced in plan, section and 3D (`b2-1/evidence/seawall-plan-section.png`, `seawall-3d-before-after.png`): the Miami context `Site` surface ends 6.34–6.98 ft short of the `Retaining Wall` along the whole N072 frontage (Z −2052 to −1932, 121 one-foot stations, mean 6.63 ft). At Z −1983.5 the site ends at X 1369.13 (+0.653) and the wall face is at X 1375.61 (top +0.712); water starts at X 1377.7 under the wall (−2.9). Site, landscape and building layers contain nothing in the gap; clipping and cut depth were checked by cutting the context directly. This is a real gap, not a display error. A separate proposed connection (`model.waterfront()`, 1 ft deep, meeting each surface at its own level) is drawn in gold and stays a proposal. The ground below it is not in the site model and is left unfilled.

## 3. Routes (unchanged by the corrections)
- Review (critique) table to Exit N4: a continuous route at least 3 ft wide, 46.4 ft long, narrowest 3.12 ft at (1290.5, −2035.9).
- Stair foot to Exit N4: no 3 ft route; the widest continuous route is 2.68 ft, restricted at (1267.1, −1982.7) between the stair side of the consultation room and N4. The same restriction governs consultation room to N4 (2.68 ft).
- Neither result establishes an independent second means of egress from the mezzanine or discharge to the street. The mezzanine is served by one stair, and the stairs still converge at N3 (B1 finding retained). Stair foot to the north edge toward N3: 3.96 ft, 14.2 ft long.

## 4. Proposals (both unapproved)
**P1 — work-bay screen and transom 0-54, tested together.** Screen X 1259.22–1265.99, Z −1985.17 to −1983.34, +1.40 to +5.90; borrowed-light transom above it, +5.90 to +8.30. Opening both gives the stair foot a continuous 3 ft route to N4 (100.3 ft, narrowest 3.12 ft at the N4 approach; widest clear 4.8 ft). Moving the consultation room 1.5 ft toward the street instead gives 3.6 ft but crowds its sliding door.

**P2 — review table, rail fixed first** (`b2-1/Table-test.json`). The table and its four chairs moved toward the street in the grid only, rail and bay wall as saved:

| Table shift | Clear behind each bay-side chair | Street-side chairs | Review table → N4 |
|---|---|---|---|
| 0 (saved) | 0.6 ft | open | 3.2 ft |
| 0.6 ft | 1.2 ft | open | 3.2 ft |
| 1.2 ft | 1.8 ft | open | 3.2 ft |
| 1.8 ft | 2.4 ft | open / 7.7 ft | 3.2 ft |

Compared with the earlier P2 (rail moved 1.8 ft toward the bay, table fixed): both give about 2.4 ft behind the bay-side chairs. The rail shift leaves 3.0 ft between rail and bay wall; the table shift keeps the rail and wall untouched and does not change the review table route. Neither is adopted.

## 5. Interior view camera (`b2-1/View-study.json`)
The B2 camera (eye 1265.0, +6.65, −1956.0; 111.7° horizontal field) was kept as the origin. 300 candidates were scored: sideways ±3 ft, 0–8 ft back along the sight line, ±10° turn, 65/72/80° horizontal field, eye 5.4 ft. Positions further back stand behind the stair and lose the room; the chosen standing position is 1 ft back, no sideways shift, turned 12° toward the stair, 78° horizontal field (eye 1264.5, +6.80, −1955.1). The large monitor beside the consultation room hides 10.8% of the room's area in that view, all of it a strip of the acoustic back lining; none of the people in the meeting are hidden. Stair, mezzanine edge and bay window remain in view. The locator on sheet 03 is drawn from this camera.

## 6. Checks not performed or not possible here
- Preview at `http://127.0.0.1:38419/site-development?workspace=articulation&review=b2-1`: the dev server was not running; the page could not be loaded.
- Full project TypeScript check: `node_modules` is not readable in this environment. The new and edited components parse with `tsc --noResolve`; the only errors are missing React/CSS type declarations.

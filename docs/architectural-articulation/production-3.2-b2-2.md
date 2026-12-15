# The Interface · N072 waterfront studio

15 December 2026 · Production 3.2 B2.2 · Local review only

Brief revision 001. Architectural checkpoint B1 `1037ef240660717ff632b1da022d92d6b4173d4b`. Documentation HEAD `e1ec4b923dd954877a04e2c6eeed40cdf3df6e6e` on `feature/architectural-articulation`. B2 and B2.1 are local predecessors. This review follows the N072 Waterfront Revision supplied after B2.1. It supersedes the suspended paving strip for this study. The master brief still describes the pilot as proposed. This revision awaits Daniel's review. All Centralized grades remain pending his floor-by-floor confirmation.

## Reading the three sheets

Assignment 4 §2.4 relates a particular use to the structure, envelope, circulation and floor connections. For Client C, sheet 01 pairs daytime work and consultation with the evening gathering study. Sheet 02 cuts the enclosure, occupied floors, consultation ceiling, stair and water's edge. Sheet 03 looks past the stair to the meeting table and bay. Evening figures illustrate a use, without assigning capacity. P1 and P2 from B2.1 remain outside the geometry. The existing route limitations and separate core studies remain unresolved. No egress, accessibility or construction certification is implied.

## Site and evidence

Use `public/architectural-articulation/production-3.2/v1/b2-2/` for all files below. The two input meshes are the registered Production 3.1 `Northern.glb` and `Miami-site.glb`. Northern 5012c4a1 and Southern 9071c4ff, their source coordinates and the six height regions are untouched. The delivered working scene crops the Northern building around N072. It is a local detail model, without adjacent buildings, the rest of the campus or remote shoreline.

The original Miami Site triangles terminate before the inside face of the Retaining Wall. At the waterfront leg of Section A, Z −1983.5, the former edge at X 1369.114 and wall at X 1375.607 left 6.493 ft open. The original Water surface began at X 1377.693, under the wall at this section. It stopped short at the southern end. Section clipping did not create those mismatches. The derived ground follows the saved levels, rising from +0.653 ft at the old mesh edge to the +0.712 ft cap. Its upper surface carries the paving material all the way to the wall. Bay water at −2.897 ft begins at the outer face, X 1378.637 here.

| Check line | Z in feet | Original land gap in feet | Corrected joints in the GLB |
| --- | ---: | ---: | --- |
| South | −2052 | 6.977 | Both closed |
| A | −1983.5 | 6.493 | Both closed |
| North | −1932 | 6.946 | Both closed |

The saved wall and surface levels are model evidence. The infill, continuous paving and water trim are design assumptions. The context includes adjoining terrain from Z −2088 to −1888 with the source breakpoints retained, and the far water crop widens for the horizon. The diagram closes solids at a graphic cut of −4.5 ft. This arbitrary lower limit specifies no wall depth, footing, foundation or bathymetry. The thin paving line is a drawing convention. No site survey was available to establish as-built conditions.

- `Frontage.json` records closed-shell checks and 481 transverse slices every 0.25 ft through the 120 ft frontage. Former gaps range from 6.342 to 6.977 ft. Maximum discrepancy before export was below 0.00000004 ft.
- `evidence/Export-seams.json` repeats all slices on the serialized GLB. Both joints coincide at every sample. Maximum wall coordinate change from float conversion is 0.000051 ft.
- `evidence/Frontage.png` shows plan, Section A and both ends. `evidence/Bank.png` looks from the water toward the building. `evidence/Shore.png` looks along the promenade. Shoreline labels apply to the registered model only.

## Cuts, floors and representation

The B2.1 corrected Northern loader feeds the drawings and the exported scene. `Floor-integrity.json` compares the saved and derived finishes in the N072 test window. N-02 and N-03 show no uncovered floor. The 139.5 ft² N-05 stair opening remains. No foreign probe surface, coplanar finish overlap or protruding slab pad was detected within that scope. Two previously documented areas outside the study window remain outside this check. `Checks.json` carries forward B2.1 interior access measurements, including historic tests, without adopting those changes.

The 64 solid cut segments around the restroom and N4 agree with B2. The earlier plan emphasized glazing and omitted the solid vector layer. Daytime and evening cuts now include the partitions, returns and jambs. The arcs use the open leaf axes and nearest jamb to infer pivots. The inward restroom swing and outward N4 swing are drawing conventions tied to those modeled elements. One stair arrow on each level is distinct from the exit arrows.

`Vectors.json` supplies the overlay geometry. The separate ceiling underside is at +9.753 ft at X 1271.5. The mezzanine datum is +10.653 ft above the project datum. The neutral window leader ends on the cut glass at X 1280.627 and Y 5.05. Cyan outlines indicate cut glass. Retained ground, seawall and water appear in A and its enlargement. Inland B intersects ground only. Hatching, cut strokes, door arcs, stair breaks, section keys, dimensions, labels, overhead lines, scale bars and the view cone are vector additions. The studio perspective and viewport have no drawn overlays.

## Camera and delivery

`N072-Waterfront.glb` uses metres with Y up. Blender maps project feet to metres along X, −Z, Y. `N072-Waterfront.blend` contains 226 meshes, procedural materials, lighting and cameras with no external image textures. It reopened with camera L and Cycles at 5400 × 2290, 40 samples. `evidence/Cameras.json` records the GLB SHA-256, poses, lenses and Blender 5.2.6 LTS version. K and L are eye-level tests. L places the meeting between the stair and the monitor while keeping the high opening and bay in view. The monitor and architecture stayed in place. Two standing figures were omitted from daytime staging. People are illustrative 3D scale figures.

Camera L is at (1262.90, 6.65, −1961.55) ft, about 5 ft 3 in above the ground floor. Its horizontal field of view is 106°. `evidence/Viewport.png` is the 2160 × 916 Three.js WebGL canvas from the same camera. GLB shading is simpler than Cycles. The print render is `illustrations/N072-view-toward-bay.png`. The board locator uses that camera's position, axis and field of view.

The three files in `sheets/` each have PDF, 6600 × 3300 print PNG and 3300 × 1650 WebP versions. `N072-Studio-Boards.pdf` combines them. Print at actual size on 22 × 11 in stock. The 20 ft bar measures 180 pt, 9 ft 3 in measures 83.25 pt and the 4 ft detail bar measures 108 pt. The 4 ft stair measures 36 pt in the ground plan and 18 pt on the mezzanine. The perspective spans 18 in at 300 ppi. `Verification.json` records type and sheet checks. No physical print was measured.

Extract `N072-Studio-package.zip` before opening a layout. It includes three INDD, three IDML and 17 graphics in Links. InDesign 2027 opened both sets from a new extraction with the supplied local relinking routine, installed typefaces and zero overset frames. Titles and captions remain live. Drawing annotations are in the linked vector PDFs. The fonts are not distributed. If a link needs rebinding, use the included Open-local.jsx on the extracted folder. Verification used this Windows installation only.

## Revisit

Choose Site Development → Architectural Articulation → N072 waterfront studio · B2.2, then expand **Compare model and camera views**. Local address `http://127.0.0.1:38419/site-development?workspace=articulation&review=b2-2#architectural-articulation`. To restart, run `node node_modules/next/dist/bin/next dev --hostname 127.0.0.1 --port 38419` in the worktree. Place development logs under .next/cache to avoid a refresh loop.

The source is in `scripts/articulation-32/b2-2/`. From the worktree root use the B2.1 Python dependencies and run studio.py, drawing.py with plan evening mezz section stair, cuts.py and scene.py. Run render_studio.py with KL, shore and final using Blender Python with Cycles and OptiX. Run evidence.py and sheets.py all, then sheets.py review. Build INDD from the working IDML under tmp/b2-2/package using InDesign and repeat sheets.py review before verify.py. With Preview running, preview.cjs checks the boards and camera buttons, captures the viewport and compares the 20 linked responses byte for byte. `evidence/Downloads.json` lists their hashes.

The application TypeScript project `tsconfig.site-integration.json` passes. The repository-wide check reports four errors in existing vendor snapshots. These concern missing amphitheaterInteractiveTypes and linearGalleryPopulation modules and an implicit parameter type. No vendor source was changed.


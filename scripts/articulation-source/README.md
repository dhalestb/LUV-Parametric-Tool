# Miami source geometry development

Production 2B.1 reads the Northern and Southern design archives from `public/approved-miami-clusters`. The completed geometry and evidence belong in `public/architectural-articulation/production-2b1/v1`. Open **Site Development → Architectural Articulation → Source geometry development** to review the exports.

## Geometry

The authoritative solid is the archived, fused Rule B architecture in world feet. The individual named letter-derived components locate the faces and edges for operations. Their geometric union differs from the fused original at joints and seams. The finish step therefore cuts the fused original with measured profiles from those components and attaches the new occupied, circulation and landscape features to the resulting shell. The component ledger preserves original IDs and references every operation. The independent removal layer represents the Boolean difference against the finished shell. Reconstructed and added layers reference elements from the finished model.

## Reproducing this derivative

Run these existing-project Node scripts from the worktree root. The two clusters can be processed sequentially to control memory usage. The normal review loads the stored files directly.

1. Run `node scripts/articulation-source/source-audit.cjs 0` and repeat with `1`. These compare the original fused solid with its component union.
2. For each pair `0 Northern` and `1 Southern`, run `build.cjs <index>` in this scripts directory, followed by `finish.cjs <name>`, `routes.cjs <name>`, `measure.cjs <name>` and `fields.cjs <name>`, each using Node from the worktree root. The finish step preserves the polygon height regions. The route check reopens the finished GLB.
3. Run `node scripts/articulation-source/descriptors.cjs <name> <stage> <scope>` for each cluster, for both `original` and `final`, and for both `studies` and `whole`. Published and refined methodologies come from the established evaluator. Centralized awaits architectural review.
4. Run `presentation.cjs`, `site-check.cjs`, `walkthroughs.cjs`, `verify.cjs` and `report.cjs`, in that order, from this scripts directory using Node from the worktree root. These reopen the assets, assemble site context, test the exterior camera tracks, write the camera manifest and validate all models and drawings.
5. Run `node scripts/test-articulation-browser.cjs <local-preview-origin> --source` with a running development server. The test opens an isolated browser profile.

The GLB root converts feet to metres. The OBJ uses the original world coordinates in feet and a Y-up axis. Decompress the OBJ beside `Miami.mtl`. Each building’s JSON holds its provenance and fitted elements. `Review.json` holds camera positions and paths. `Report.html` includes floor-by-floor use, unresolved areas, design decisions, physical measurements and distinct published and refined evaluations.

The 2 ft planning survey estimates enclosed and program areas. Separate 1 ft bearing samples and clearance solids test specified spaces. The report identifies partial walking routes, inaccessible terminal portions and core provisions requiring further design.

# The Interface / Production 3.1

This folder builds a derivative of the local Production 3 checkpoint `2cd06dcfd72d3162774be5094bedbcd45fdc9d67`. The two saved Miami assets remain read-only. The only generated directory for this stage is `public/architectural-articulation/production-3.1/v1`.

Open the local Site Development workspace with `?workspace=articulation&review=coordination#architectural-articulation`. The report index is `Report.html`. Consult `Coordination.html` for opening decisions, inventory, egress and study results and `Standards.html` for color verification.

## Reproduction

The drawings and models are ready to open. To deliberately rebuild the derivative, run these steps from the repository root in the existing Windows environment with the project modules, Python with ReportLab, Pillow and pypdf, and Windows Arial. Use an empty 3.1 output directory for a fresh test in an isolated checkout. The steps write files with matching names in that directory.

1. Run `node scripts/articulation-31/build.cjs Northern` and repeat for Southern. These read the Production 3 meshes. No Proto-Form or polygon generators run.
2. Run `organization.cjs`, `access.cjs`, `draw.cjs` in that order with Node and the same building argument for each building. Run `draw.cjs` again for each building with a second argument `render` for the six model-based review views.
3. Run `rhino.cjs` once for each of Northern, Southern, S015, N072 and N008. Run `evaluate.cjs` once for each of S015, N072 and N008. The prior furnished evaluations come from the checkpoint. Existing evaluator modules supply the three other stages.
4. Run `campus.cjs`, `check.cjs`, `walks.cjs`, `models.cjs` with Node in that order. Run `measure.cjs` for each building, followed by `ground.cjs` and `paired.cjs` once. For large models use `node --max-old-space-size=4900`.
5. Run `python -B scripts/articulation-31/packet.py` followed by `python -B scripts/articulation-31/handoff.py`. The latter runs the review reports, assembly package checks, palette checks and output manifest. Run `node scripts/articulation-31/browser.cjs http://127.0.0.1:38419` against the local server for the isolated browser smoke test.

World records use X/Z in feet and vertical Y. The Rhino transformation is X, −Z, Y in feet. The model kits share a separate local millimeter origin. Verify scale and fabrication tolerances before production.

The door panel movements, threshold substitutions and S3 reception reveal are design proposals. Preserve the original archives and review the `Openings.json` records before accepting a change. The inspection paths and sampled clearances do not establish code compliance. All Centralized scores remain pending.

## Rejected exchange court drawing option

**Archive only.** The owner rejected this drawing-only proposal. The developed 3D models retain the earlier landscape. See the [development handoff](../../docs/architectural-articulation/production-3.1-handoff.md) before resuming.

For revisions to the plans alone, run the following with the Production 3.1 evidence in place.

```
python -B scripts/articulation-31/packet.py --drawings-only
python -B scripts/articulation-31/handoff.py --drawings-only
python -B scripts/articulation-31/verify.py
```

This keeps the model archives, model views and posters intact. The drawings show a proposed change to the court, including the relocation of the planted pocket. Sheets 03, 05, 09, the ground master and the separate vehicle study share one set of court coordinates. Gold crossbars mark proposed transitions to existing upper walks. They are schematic symbols and do not set the number of risers. Sheets 10 and 11 retain the measured route checks. Dotted links from the exterior landings are proposals.

The sampled turning paths in Exchange-court.json use illustrative rigid bodies at approximately half-foot or half-degree intervals inside the court. The approach from the street, bay maneuvers, overhead clearances, curb grades, accessibility, equipment deployment, structural loading and fire department review remain open. No changes are made to the saved site or cluster geometry.

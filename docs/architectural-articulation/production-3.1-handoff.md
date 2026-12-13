# The Interface | Miami Innovation Exchange
## Production 3.1 development handoff / 13 December 2026

**Developed 3D baseline** - `feature/architectural-articulation` in `C:\Users\DHale\Documents\Codex\Cursor-APP\checkpoints\architectural-articulation`. Leave the primary checkout and Production Build untouched.

**Preservation commit** - The local commit that added this handoff. Resolve its full SHA even after subsequent branch changes with `git log -1 --diff-filter=A --format=%H -- docs/architectural-articulation/production-3.1-handoff.md`. Its Production 3 parent is `2cd06dcfd72d3162774be5094bedbcd45fdc9d67`.

**Rejected drawing-only proposal** - The 26 ft drive, turnaround, loading bay, crossing, exit links and curved terraces are rejected. Retain for reference only. The developed 3D models keep the earlier landscape. This decision supersedes "option" in the archived reports.

## Files to open

Use `public/architectural-articulation/production-3.1/v1/` for all files below.

- **3D** - `Miami-site.glb` includes context. `Campus.glb`, `Campus.obj.gz` and `Miami.mtl` cover the combined site. Each of `Northern`, `Southern`, `S015`, `N072` and `N008` has GLB, 3DM, compressed OBJ and JSON records. Study fabrication kits are `*-model.zip`. OBJ uses feet with Y up, Rhino uses feet with Z up and GLB has a metre conversion at its root.
- **Drawings** - Open `Report.html` for the index, `Interface.pdf` for 26 sheets and `Posters.pdf` for three posters. The rejected option appears on sheets 03, 05 and 09, `Ground.pdf`, `Ground-tiles.pdf` and `Exchange-court.pdf`. Keep `Exchange-court.json` as drawing evidence only. Sheets 10-11 and `Openings.json` distinguish tested landing approaches from proposed onward paths. Door modifications still need approval.
- **Evidence** - `Coordination.html`, `Standards.html`, `Verification.json`, `Site-checks.json`, `Cameras.json` and the building audit, organization and access files document checks. The 12 `*-evaluation.json` records preserve physical measurements, versions and separate published and refined results across four stages. Preserve the 16 earlier alternatives in `public/architectural-articulation/production-2a1/v1/`. **All Centralized grades remain pending the owner's floor-by-floor confirmation.** Preserve formulas and diagnostics separately.

## Protected inputs and implementation

- Read-only inputs in `public/approved-miami-clusters/` are Northern `5012c4a1.json.gz` (`5012c4a1-c9c8-490d-a589-4da25ead3604`) and Southern `9071c4ff.json.gz` (`9071c4ff-1a81-4931-a4ad-2c19ac53835a`). Use Saved cluster forms via `src/components/polygonExperiment/approvedMiamiClusters.ts`. Preserve placement, source hashes, L/U/V geometry, original roofs and polygon-specific street/intermediate/water caps of 60/40/20 ft. Preserve the 15 Proto-Form studies. Never regenerate these inputs.
- Preview entry points are `src/components/articulation/Workspace.tsx` and `SourceDevelopment.tsx`. Under `scripts/articulation-31/`, see `base.cjs` for inheritance, `build.cjs` for fit-out, support, Southern arrival and doors, `organization.cjs` for typologies, `access.cjs` for routes and `evaluate.cjs` for descriptor stages. `packet.py`, `exchange.py` and `court_geometry.py` contain the drawing proposal.
- Under `scripts/`, see `articulation-interiors/{gardens,terrace-platforms,gallery-envelope,rooms,circulation}.cjs`, `articulation-detail/{gardens,connections}.cjs` and `articulation-3/{envelope,detail}.cjs`. Keep the Stepped Amphitheater outdoors, planted and walkable along its highest terrace. Preserve both occupied gallery levels, internal stairs, open exterior gallery gardens and glazing only at qualifying partial returns. Retain Room Within Volume's letter-supported suspended rooms and open space below, continuous Flat-Deep floors and the open Southern Vertical Void Lobby. No new independent masses, raised roofs or invented Void Field allocation.
- Retain S015 as Southern clinical dry review and handoff beside fabrication, N072 as waterfront design and consultation, and N008 as internal software commons connected to N001 by circulation. Preserve study boundaries, section planes and gold outlines. Study IDs differ from program-zone IDs.

## Outstanding decisions

Resolve five unlinked bay samples (one Northern, four Southern), independent alternatives, stair connections, door interventions and onward public discharge. All six measured floor envelopes fall below the studio's 20-30% core target. Reconcile protected circulation, services and blocked or unmatched glazing returns without consuming atriums or exterior walks. Accessibility, structure, fire access and fabrication still require review.

## Local Preview and recovery

From the worktree root in PowerShell, run `node node_modules/next/dist/bin/next dev --hostname 127.0.0.1 --port 38419`. Open [Production 3.1](http://127.0.0.1:38419/site-development?workspace=articulation&review=coordination#architectural-articulation) or the [drawing index](http://127.0.0.1:38419/architectural-articulation/production-3.1/v1/Report.html). No geometry rebuild is needed.

The current `node_modules` is a junction to the Miami presets worktree. Leave it intact. A checkout without dependencies can use the tracked npm lockfile and Node 24. Next regenerates `.next/` and `next-env.d.ts`. Run `python -B scripts/articulation-31/verify.py` with pypdf for read-only validation. Six meshes in `public/architectural-articulation/production-2b/v1/review/` (N-F20, S-F16, S-F18, S-F20, S-F22, S-F25) are historical, unreferenced review files.

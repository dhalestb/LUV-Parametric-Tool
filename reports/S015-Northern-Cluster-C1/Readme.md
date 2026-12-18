# S015 Northern Cluster | Option C.1

Design 7 Revision 002 · 16 December 2026 · Proposal only  
Architectural checkpoint `494e541dbec81d84399edc7e406ade03187a400c`  
Worktree `checkpoints/architectural-articulation` on `feature/architectural-articulation` at `3bd9efd4b3ed14d0254ab48f865c84569e1677e8`

Open [the boards](S015-C1-Boards.pdf) at actual size. The earlier [Option C presentation](../S015-Northern-Cluster-Proof/S015-Northern-Cluster-Boards.pdf) remains the graphic reference. The location follows the [site comparison](../S015-Northern-Cluster-Proof/handoff.md). The name Northern Cluster is for review. Source names, coordinates and identifiers stay registered.

In the [technical record](S015-C1-Technical.pdf), pages 1–4 compare the stair arrangements and three floors. Pages 5–6 show the upper folds, local openings and true cuts through both third flights. The foreground ceiling on Board 02 is 15.44 ft closer than the F1 cut. Pages 7–8 cover the middle lift stop and Bay 5 support proposal. Pages 9–10 list decisions and verification limits.

Open [the three scenes](S015-C1-Coordination.glb) or extract [individual models](S015-C1-Views.zip). Compare 02 and 03 in the same view. Scene 02 preserves the return. Scene 03 tests an opening through original geometry for routing only. Both scenes include an unapproved interior proposal. The [measurements](S015-C1-Measures.json) give the location transform, stair coordinates and routes. The [editable archive](S015-C1-Editable.zip) includes print and web output, InDesign 2027 files and links. Extract before opening. Fonts are excluded.

Review C.1b separately from the wall decision. Neither branch demonstrates compliant independent exits. Elevator equipment, step-free public discharge, structural design, guards, door details, occupancy, fire protection, site access, facade, program displacement, N4, core choices, true north and all Centralized grades remain pending. No approved model, grade, board, website or master brief has been replaced.

## F1 section correction · C.1b remains provisional

See the [registered comparison and model slice](S015-C1-Rendering-Comparison.pdf) for the original Option C section, the earlier C.1 output and the corrected C.1 rendering. The [archived boards](History/Before-section-fix/S015-C1-Boards.pdf) are retained for testing.

The C.1 section renderer and its detail renderer both excluded context behind local Z −46 ft during triangle selection and clipping. Option C retained context to −55 ft. The wall face at local X 20, Y 18 ft is at Z −47.80 ft. Its material was present and the face points toward the camera. The old view therefore showed the black paper through the stair. Reproducing that image exactly and removing just the rear limit restored the existing surfaces. The front cut stays at +11.34 ft in the main section and −4.10 ft through F1.

Only Board 02 and the F1 detail on technical page 6 changed visually. The now visible surfaces extend from Z −46.003 to −48.048 ft in the occupied section. Black areas with no underlying surface in the intact model remain visible. No stair, ceiling, wall, registration, lighting or material has been edited. No architectural decisions have been adopted.

See the [repeatable check](../../scripts/articulation-32/s015-c1/README.md) and [verification results](Verification.json). The GLB, model archive, measurements and standalone Boards 01 and 03 are unchanged.

# S015 Northern Cluster · C.1b section check

The proposal remains provisional under Design 7 Revision 002. Run from the architectural worktree root. Use the existing Python runtime with NumPy, SciPy, Numba, Pillow and PyMuPDF.

```powershell
py -3.12 -m venv .venv
$python = ".\.venv\Scripts\python.exe"
& $python -m pip install -r scripts/articulation-32/requirements-review.txt
& $python -B scripts/articulation-32/s015-c1/test_section_visibility.py -v
```

To check a new set of PDFs in a review folder before delivery, run the following from the same session.

```powershell
& $python -B scripts/articulation-32/s015-c1/section_visibility.py tmp/s015-c1/review
```

The default input is `reports/S015-Northern-Cluster-C1`. A folder without the coordination GLB uses the model from that default location. The archived PDFs in `History/Before-section-fix` are negative controls. The old occupied section and the F1 detail must fail. F2 must pass in both versions.

## Rendering contract

- Use `section_mesh` for Board 02 and both details. Limit drawing extents in X and Y and cut the foreground at the specified local Z. Allow the depth buffer to select the nearest remaining model face at each pixel. A fixed rear plane can cut through an angled wall.
- The active local renderers in `scripts/articulation-32/s015-c1` call `check_render` on coverage and depth before writing the two-dimensional sections. The board and technical builders call `check_asset` on the image files. The local verification script runs `check_exports` on the actual PDFs.
- The reference reads scene 02 of the saved C.1 GLB, in metres, converts to local feet and cuts per pixel independently of the render mesh crop. A wall at X 20, Y 18 ft must still be visible at Z approximately −47.80 ft. The full section and both detail views are compared across their entire registered images. Depth checks allow a one-pixel neighbour for float32 riser-edge ties. The release tests require zero missing or unexpected pixels.
- This check is specific to the C.1b cameras, image sizes, black paper, model encoding and page positions. Recheck registration against the approved model before changing these parameters. Do not accept a new missing patch by changing the tolerance. Intentional cutaways use a different scene.

For a clean build, see the [review handoff](../../../docs/architectural-articulation/reproducing-n072-s015.md).

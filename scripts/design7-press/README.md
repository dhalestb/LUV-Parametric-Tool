# Design 7 · final widescreen presentation

The viewer uses the published order in `public/presentation-assets/index.json`. Start at `/composition-presentation?presentationBoard=screen`. Six chapter dividers remain navigation aids. The 57 numbered items include three playable films. The PDF uses three frames per film. Old tabs 41 and 43 showed the same workspace study. Only the earlier slot is active. The original published assets remain available for recovery.

## Run and verify

Use the repository's Node version, then run `npm ci`, `npm run build`, `node scripts/design7-press/verify.cjs` and `npm start`. The static assets are ready to serve without access to the author's local sources. The verification script checks unique full board files, order, replacement positions and the decoded size of each tier. Open the presentation in a clean profile to avoid any personal board overrides. Use **Boards** to navigate. Select a zoom above 100% and drag to inspect a detail.

## Reproduce the masters

Production inputs live in the separately retained Design7-Press archive. It contains the published Checkpoint snapshot, Sources, candidates.json and Log. The repository intentionally excludes the author's private working files, installed fonts and archival PDFs. Preserve those inputs alongside the scripts. Keep a clean copy before updating a board.

Use Windows with Python 3.12, PyMuPDF, Pillow with LittleCMS and WebP, NumPy and the original Windows Arial, Calibri, Times New Roman, Segoe UI and Georgia families. From the archive root run the following, substituting the path of this checkout.

```powershell
$repo = 'C:/path/to/checkout'
$tools = "$repo/scripts/design7-press"
python "$tools/press.py"
python "$tools/finish.py"
python "$tools/review.py"
python "$tools/vector.py"
python "$tools/publish.py" $repo
```

The full run uses the preserved live-page print exports and film frames. To rerender only specific sheets pass their original tab positions to press.py, e.g. `press.py 1 37`. For a new edition, update the source mapping and approved regions before running. publish.py replaces only the catalog and three static tiers for this edition. Inspect the diff before committing. Browser local overrides are independent of that release. Do not use a historical chunk backup to overwrite the current edition.

## Evidence and quality

The local manifest maps each position to a source, revision, print method, per-placement PPI and SHA-256. Page dimensions are 1777.68 × 518.4 points. PNGs have a 300 PPI tag and an sRGB profile. Every full web file is 7407 × 2160. Previews are 2560 pixels wide, thumbnails 500. Status A means a vector source was placed. B means a high-resolution raster was available. C means a reconstruction using verified source components. D indicates rebuilt labels or diagrams with limited original imagery. E retains the available board in its native form inside the PDF. Its web and PNG samples cannot recover missing detail. The short PDF is a raster convenience copy.

The vector audit compares original and final PDF page operations independently of recovery status. It uses Native-Sources.json in the local archive to link related authoring files. Only active items count. Where supplied reference art differs from a published revision, both are archived separately. Keep the HTML files with any embedded SVG extracts because the HTML can include additional resolution options. The master PDF carries an sRGB output intent, without any PDF/A conformance claim.

This edition preserves the published historical studies and their limitations. No design approval, grade or new calculation is implied.

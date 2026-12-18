# The Interface · N072 and S015 developer handoff

Read [Design 7 Architectural Brief, Revision 002](Design-7-Architectural-Brief.md) before development. Its matching TXT is a reading copy. The architectural baseline is `494e541dbec81d84399edc7e406ade03187a400c`. The Markdown and reading copy are preserved through `3bd9efd4b3ed14d0254ab48f865c84569e1677e8`. Run `git rev-parse HEAD` to identify the current checkout. Preservation does not confer design approval.

## Local Preview

Use a short Windows checkout path, Git, Node 24.21.0 and npm 11.19.0. The repository contains large binary files. The following downloads only the requested branch and its history. Run all later commands at the repository root.

```powershell
git clone --single-branch --branch feature/architectural-articulation https://github.com/dhalestb/LUV-Parametric-Tool.git LUV-AA
Set-Location LUV-AA
npm ci
npm run dev -- --hostname 127.0.0.1 --port 39437
```

- [N072 · Bay Edge B2.2](http://127.0.0.1:39437/site-development?workspace=articulation&review=b2-2#architectural-articulation) uses the revised first board and combined review under `public/architectural-articulation/production-3.2/v1/b2-2-program`. The other sheets, model, camera views, rendering sources and earlier package remain in `b2-2`. See [program revision](production-3.2-b2-2-program.md) for native production.
- [S015.1 · stair coordination](http://127.0.0.1:39437/site-development?workspace=articulation&review=s015-coordination#architectural-articulation) is the earlier web study. The original site data calls the source Southern, cluster `9071c4ff`. The [Northern Cluster naming record](../../reports/S015-Northern-Cluster-Proof/handoff.md) explains the review designation. No mirroring or relocation is authorized. The other original Miami cluster is `5012c4a1`. Both are saved in `public/approved-miami-clusters`.
- **S015 Northern Cluster C.1** is a [separate local review package](../../reports/S015-Northern-Cluster-C1/Readme.md). Open [the corrected boards](../../reports/S015-Northern-Cluster-C1/S015-C1-Boards.pdf), [technical record](../../reports/S015-Northern-Cluster-C1/S015-C1-Technical.pdf) and [F1 comparison](../../reports/S015-Northern-Cluster-C1/S015-C1-Rendering-Comparison.pdf). Open the coordination GLB in a multi-scene viewer or extract the separate GLBs from the Views ZIP. Scene 01 is a cutaway, 02 retains the wall and 03 tests a conditional opening. The archived clipping failure in `History/Before-section-fix` is a test input. Keep C.1 separate from the production website.

A fresh browser can load these reviews using repository files. No local studies or original typography generator runs are required. The application TypeScript check is `node node_modules/typescript/bin/tsc --noEmit -p tsconfig.site-integration.json --incremental false`. The unrestricted root config also includes incomplete historical vendor snapshots. Leave them unchanged.

## Verification and reproduction

Use 64-bit CPython 3.12. The review dependencies are independent of the Preview. Run the following before launching browser QA, which writes its own temporary folders.

```powershell
py -3.12 -m venv .venv
$python = ".\.venv\Scripts\python.exe"
& $python -m pip install --only-binary=:all: -r scripts/articulation-32/requirements-review.txt
& $python -B scripts/articulation-32/s015-c1/checkpoint.py
```

The command checks [asset hashes](review-assets.json), ZIP integrity, both copies of the brief and the three section regression tests. Text hashes normalize line endings. Binary hashes use the exact bytes. The old section and the old F1 detail must be rejected. The corrected full image and both stair details must match the intact model. The saved clip check covers the wall at local X 20, Y 18 ft.

For a complete C.1 model and sheet build, run the following in a fresh checkout after dependency setup. Use Windows with Arial and Arial Bold installed for the comparison. The build refuses to reuse previous S015 work folders. It reconstructs geometry indices, furniture and clearance data from saved models, then writes only working derivatives under `tmp`. No serialized Python caches are needed.

```powershell
& $python -B scripts/articulation-32/s015-c1/checkpoint.py --rebuild
```

The result is in `tmp/s015-c1/review`. The check compares the regenerated GLB and three print PNGs to the saved files and reads the scenes with Three.js. PDF identifiers and ZIP timestamps may change. Rendering library or font changes can affect exact comparisons. Investigate differences before accepting new references. For optional native packaging use licensed InDesign 2027, Arial, Changeling Neo and Myriad Pro. Run `scripts/articulation-32/s015-c1/native.ps1`, then `& $python -B scripts/articulation-32/s015-c1/zipproof.py`, then the same PowerShell script with `verify` and finally `& $python -B scripts/articulation-32/s015-c1/verify.py`. The native verification temporarily renames the generated Links directory. The saved packages already include linked graphics. Licensed fonts and Adobe applications are external. For historical Cycles source edits, use a separate Blender environment with bpy 5.2.6. Never install its NumPy into the review environment.

With the Preview running and Chrome installed, optional browser checks use disposable profiles. Set `CHROME_PATH` if needed. Run these after the rebuild or in a separate test checkout.

```powershell
node scripts/articulation-32/s015-coordination/preview.cjs http://127.0.0.1:39437
node scripts/articulation-32/b2-2/preview.cjs http://127.0.0.1:39437
```

## Preservation scope

The generators are in `scripts/articulation-32`. The `s015-middle`, `s015-stair-review`, `s015-north-proof` and `s015-c1` folders preserve the study sequence alongside the earlier S015 and N072 sources. The input GLB and four figure PDFs are in `fixtures/architectural-articulation/s015`. The rebuild stages those figures for the earlier section script. Previous review outputs are in `reports/S015-*`. Historical proof scripts may expect their original native application layouts and preflight records. The supported clean entry points are above.

All required review assets are in Git. Large examples include the 44.2 MB C.1 model, 44.0 MB S015 coordination archive and the older 95.5 MB Production 2B.3 Southern render model. Keep future high-resolution working renders, runtime installations, Adobe font libraries and scratch caches outside Git. Browser profiles, raw prompts, course reference uploads and private local studies are excluded.

C.1b remains provisional. The wall passage, stair coordination, independent exits, headroom, elevator and step-free access, supports, program displacement, façade, landscape and vehicle access, north orientation, N4 and all other unconfirmed decisions remain open. All Centralized grades await floor-by-floor confirmation. N008 has not begun.

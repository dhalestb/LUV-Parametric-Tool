# Miami Workspace alternatives

This checkpoint preserves six review alternatives on the two approved Miami polygons. The original [Northern and Southern archives](../../public/approved-miami-clusters/) remain the approved arrangements. The review alternatives have independent IDs and do not require browser storage.

| Study | Northern coverage | Southern coverage | Saved inputs |
| --- | ---: | ---: | --- |
| [Cascaded Terraced Plates](views/cascade.png) | 91.18% | 91.45% | [Settings](improved-cas/cascade-settings.json) |
| [Folded Undulating Work Surface](views/folded.png) | 90.07% | 90.34% | [Settings](improved-fold/folded-settings.json) |
| [Seven typologies](views/mixed.png) | 92.11% | 90.88% | [Settings](improved-mix/mixed-settings.json) |

Coverage measures the horizontal projection of finished architecture, counting overlapping stories once. Each study directory contains a summary and a compressed JSON archive per cluster. Each archive includes source letters, architecture, and a territory plan. [Measurements](views/measures.json) include field counts, unused areas, and regional height checks.

The mixed study assigns 10% each to Linear Edge Gallery, Vertical Void Lobby and Flat-Deep Plan Plate, 20% to Open Hall, 25% to Void Edge and 12.5% each to Cascaded and Folded. Folded covers 65.35% and 54.00% of its respective mixed territories because the square fields cannot fill every tapered end. Circulation between separate bodies remains under review.

## Open the comparison

Open [views/index.html](views/index.html) from the local checkout, or run `node reports/miami-workspace-review/preview.cjs` from the repository root and visit [the comparison](http://127.0.0.1:39519/). This viewer serves only saved images and measurements.

## Run the generator

Use Node.js 24 with the committed lockfile. Run these commands in a fresh checkout from the repository root.

```sh
npm ci
npm run dev -- --hostname 127.0.0.1 --port 39518
```

In a new browser profile, open [Site Development](http://127.0.0.1:39518/site-development) and select **Restore approved Miami clusters** under **Saved cluster forms** to view the original pair. In the [polygon generator](http://127.0.0.1:39518/experiment/site-polygon-morphogenesis#site-generation-methods), use **Import Site JSON** to load a linked settings file. Select **Typology Area Distribution** to inspect the allocations. These studies use seed 2041, a 90° cut angle and clustering 100. The descriptor comparison workflow is separate.

## Verify and replay

Run the verifier alone to check the original pair, the six saved geometries and the preview measurements. To regenerate all six, choose a new output directory for each run. The generator creates files exclusively and will stop if a result file already exists.

```sh
node reports/miami-workspace-review/verify.cjs
node scripts/test-polygon-tier-workspaces.cjs
node --max-old-space-size=8192 scripts/test-miami-tier-composition.cjs miami-replay all
node reports/miami-workspace-review/verify.cjs miami-replay
```

The replay comparison checks geometry hashes, assignments, coverage, containment and the 60/40/20 ft height limits. Generated study IDs may change. Neither verification command opens a browser or accesses visitor study stores.

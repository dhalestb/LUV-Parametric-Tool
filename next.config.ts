import type { NextConfig } from "next";
import path from "node:path";
import { existsSync } from "node:fs";
import downloads from "./scripts/architectural-downloads.json";

// Child processes resolve these files from disk, outside the server bundle.
const manifoldRuntime = [
  "./node_modules/manifold-3d/package.json",
  "./node_modules/manifold-3d/manifold.js",
  "./node_modules/manifold-3d/manifold.wasm",
];
const geometryWorkerRuntime = [
  ...manifoldRuntime,
  "./node_modules/typescript/package.json",
  "./node_modules/typescript/lib/typescript.js",
  "./node_modules/three/package.json",
  "./node_modules/three/build/{three.cjs,three.module.js,three.core.js}",
  "./node_modules/three-mesh-bvh/package.json",
  "./node_modules/three-mesh-bvh/build/index.umd.cjs",
  "./node_modules/sharp/package.json",
  "./node_modules/sharp/dist/**/*",
  "./node_modules/@img/colour/**/*",
  "./node_modules/@img/sharp-*/**/*",
  "./node_modules/detect-libc/**/*",
  "./node_modules/semver/**/*",
];
const sharedWorkerSources = [
  "./proof/{input.json,field-config.cjs,render.cjs,rule-amphitheater.cjs,rule-validation.cjs,abstract-validation.cjs}",
  "./scripts/{amphitheater-interactive-worker,amphitheater-interactive-organization,ts-test-register}.cjs",
  "./scripts/source-*.cjs",
  "./scripts/{experimental-opening-profile,anchored-room,live-perimeter-room,room-contour-plan,seal-curved-walls,join-v-flanks,full-corner-joints,corner-pier,join-curved-neighbors,perimeter-letter-panels,join-level-plates,suspended-polygon-room,full-perimeter-lofts,upright-opening-profile,room-edge-platforms}.cjs",
  "./src/components/{officeWorkspaceGeometry,letterGeometry3d,architecturalLetterSizing,letterVolumeLayout}.ts",
  "./src/components/workspace-rules/*.geometry.ts",
  "./src/components/workspace-rules/{open-hall-workspace,void-edge-workspace.rules,void-edge-planar}.ts",
];

// Proto-Form launches standalone geometry workers that Next cannot trace from imports.
const protoFormRuntime = [
  './node_modules/typescript/{package.json,lib/typescript.js}',
  './node_modules/manifold-3d/{package.json,manifold.js,manifold.wasm}',
  './node_modules/three/{package.json,build/*}',
  './node_modules/three-mesh-bvh/{package.json,build/index.umd.cjs}',
  './node_modules/sharp/{package.json,lib/**/*,dist/**/*}',
  './node_modules/{@img,detect-libc,semver}/**/*',
];

const architectureRuntime = [
  './scripts/*.cjs','./proof/*.cjs','./proof/input.json',
  './src/components/*.ts','./node_modules/typescript/lib/**','./node_modules/typescript/package.json',
  './node_modules/manifold-3d/**','./node_modules/three/**','./node_modules/three-mesh-bvh/**'
];

const siteWorkers = [
  "./scripts/*.cjs",
  "./public/experiment-designs/0aef1f14-66a5-45b3-a2ba-a31248841e7f/{input,rule-a}.json",
  "./public/experiment-designs/17cb9692-eb78-4a54-9314-7e3de823daa7/rule-a.json",
  "./vendor/architectural-board/**/*",
  "./vendor/typology-proof-20261121/**/*",
  "./fixtures/inserted-plate/**/*",
  "./public/experiment-inputs/**/*",
  "./public/samples/miami-waterfront.glb",
  "./src/components/polygonExperiment/*.json",
  "./src/components/polygonExperiment/*.ts",
  "./src/components/siteDevelopment/hybridization.ts",
  "./src/components/siteDevelopment/types.ts",
  "./src/components/lattice/types.ts",
  "./src/components/evaluations/descriptorV2.ts",
  "./reports/multi-typology-first-proof-20261121/dependencies.json",
  "./reports/void-field-integration-20261123/executed-dependencies.json",
  "./node_modules/{manifold-3d,three,three-mesh-bvh,typescript,sharp,@img,detect-libc,semver}/**/*",
];

const nextConfig: NextConfig = {
  // Release the compiler process before type checking large review builds.
  experimental: { webpackBuildWorker: true, cpus: 2 },
  // Serve local originals in a full checkout. Vercel omits only the listed
  // download files, so their existing URLs resolve to this exact Git revision.
  async redirects() {
    const revision = process.env.VERCEL_GIT_COMMIT_SHA || "ab56351af1db2b3d1793d6154a2288071bad25de";
    if (!/^[a-f0-9]{40}$/i.test(revision)) throw new Error("Invalid archive revision");
    const origin = "https://raw.githubusercontent.com/dhalestb/LUV-Parametric-Tool";
    return downloads
      .map(file => `/architectural-articulation/${file}`)
      .filter(source => !existsSync(path.join(process.cwd(), "public", source)))
      .map(source => ({
        source,
        destination: `${origin}/${revision}/public${source}`,
        permanent: false,
      }));
  },
  distDir: process.env.LUV_NEXT_DIST_DIR || ".next",
  outputFileTracingIncludes: {
    '/api/proto-form/workspace': [...protoFormRuntime, './vendor/proto-form/{scripts,proof}/**/*', './vendor/proto-form/src/components/**/*.ts', './vendor/proto-form/data/published-studies/open-hall-v1.6.0.json'],
    '/miami-workspace-review/views/*': ['./reports/miami-workspace-review/views/*'],
    '/api/proto-form/gathering-preserved': [...protoFormRuntime, './vendor/proto-form/vendor/gathering-preserved/**/*', './vendor/proto-form/scripts/gathering-plate-*.cjs', './vendor/proto-form/proof/input.json'],
    '/api/proto-form/lobby-generate/preview': architectureRuntime,
    '/api/proto-form/lobby-generate': [...protoFormRuntime, ...architectureRuntime, './vendor/proto-form/vendor/lobby-*/**/*', './data/lobby-proof/study-10.json.gz'],
    '/api/proto-form/lobby-final-studies': ['./vendor/proto-form/data/lobby-final-studies/**/*'],
    '/api/proto-form/amphitheater/gallery-clearance': [...protoFormRuntime, './vendor/proto-form/src/server/presentation-gallery-clearance.cjs', './vendor/proto-form/data/{presentation-review,lobby-final-studies}/**/*'],
    "/api/evaluations-50e47fa/engine/*": manifoldRuntime,
    "/api/png-percentages": ["./node_modules/{tesseract.js,tesseract.js-core}/**/*", "./hybrid-library/eng.traineddata"],
    "/experiment/site-polygon-morphogenesis/{design,orientation,site-rules,shared-site-rules,site-typology-handoff}": siteWorkers,
    "/experiment/site-polygon-morphogenesis/checkpoint": ["./fixtures/site-development-checkpoint/miami-session.json.gz"],
    "/api/amphitheater": [
      ...architectureRuntime, "./data/lobby-proof/study-10.json.gz",
      ...geometryWorkerRuntime, ...sharedWorkerSources,
      "./data/published-studies/open-hall-v1.6.0.json",
      "./src/components/{geometryGenerator,compositionEngine}.ts",
      "./src/components/workspace-rules/{cascaded-*,folded-undulating-*}.ts",
    ],
    "/api/lobby-generate": [...geometryWorkerRuntime, "./vendor/lobby-bf7fc3c/**/*", "./vendor/lobby-bfce854/**/*", "./data/lobby-generated/v1/*.json"],
    "/api/gathering-preserved": [
      ...geometryWorkerRuntime,
      "./vendor/gathering-preserved/**/*",
      "./scripts/gathering-plate-closure-validator.cjs",
      "./scripts/gathering-plate-level-receivers.cjs",
    ],
    "/api/lobby-final-studies": ["./data/lobby-final-studies/v1/**/*"],
    "/api/presentation-review": ["./data/presentation-review/v1/**/*", "./data/lobby-final-studies/v1/**/*"],
    "/api/amphitheater/gallery-clearance": [...manifoldRuntime, "./src/server/presentation-gallery-clearance.cjs", "./data/presentation-review/v1/**/*"],
  },
  typescript: { tsconfigPath: "tsconfig.site-integration.json" },
  webpack(config, { isServer }) {
    if (!isServer) {
      // The locked Study 194 and Study 41 helpers require Three.js as CommonJS. Resolve
      // those imports to the same browser build used by the site viewer.
      config.module.rules.push({
        test: /(?:full-perimeter-lofts|room-edge-platforms|source-void-field|source-vertical-envelope|source-face-normal-facade|source-atrium-openings|experimental-opening-profile)\.cjs$/,
        include: path.resolve("vendor/architectural-board/scripts"),
        resolve: { alias: { three$: path.join(path.dirname(require.resolve("three")), "three.module.js") } },
      });
    }
    return config;
  },
  serverExternalPackages: ["manifold-3d", "rhino3dm", "tesseract.js"],
  // A package-lock.json in the user home directory was being treated as the
  // workspace root, so the dev server never emitted the app routes.
  outputFileTracingRoot: path.resolve(process.cwd()),
};

export default nextConfig;

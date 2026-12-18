// Run from the repository root in a full checkout before publishing a preview.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const root = "public/architectural-articulation/";
const files = require("./architectural-downloads.json");
const excluded = fs.readFileSync(".vercelignore", "utf8").split(/\r?\n/)
  .filter(line => line.startsWith(root));
const downloads = new Set(files.map(name => root + name));
assert.equal(downloads.size, files.length);
assert.deepEqual(excluded, [...downloads], "Archive redirects must match deployment exclusions");
let bytes = 0;
for (const file of downloads) {
  assert.match(file, /^[\w./-]+\.(glb|zip|obj\.gz|stl|3dm|blend|idml)$/);
  assert.equal(path.posix.normalize(file), file);
  bytes += fs.statSync(file).size;
}

// CampusScene resolves the models of every version relative to production 2B.
const campus = root + "production-2b/v1/";
let checked = 0;
for (const name of fs.readdirSync(root, {recursive:true})) {
  if (path.basename(name) !== "Review.json") continue;
  const review = JSON.parse(fs.readFileSync(path.join(root, name), "utf8"));
  if (!review.buildings) continue;
  const assets = [review.site.shared, ...review.buildings.flatMap(b => Object.values(b.assets || {}))];
  for (const {file} of assets) {
    const model = path.posix.join(campus, file);
    assert(!downloads.has(model) && fs.existsSync(model), "Viewer needs " + model);
    checked++;
  }
}
assert(checked > 0);
console.log({ downloads: downloads.size, bytes, viewerReferences: checked });

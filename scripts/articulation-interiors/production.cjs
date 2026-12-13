const path = require('node:path');
const {
  spawnSync
} = require('node:child_process');
const {
  names
} = require('./project.cjs');
const root = path.resolve(__dirname, '../..');
function run(script, ...args) {
  const result = spawnSync(process.execPath, ['--max-old-space-size=6400', path.join(__dirname, script + '.cjs'), ...args], {
    cwd: root,
    stdio: 'inherit'
  });
  if (result.error) throw result.error;
  if (result.status !== 0) throw Error(script + ' ' + args.join(' ') + ' exited ' + result.status);
}
for (const name of names) {
  run('build', name);
  run('survey', name);
  for (const stage of ['previous', 'final']) run('evaluate', name, stage, 'studies');
  run('evaluate', name, 'final', 'whole');
  run('views', name);
  run('details', name);
}
run('export');
run('typology-review');
run('verify-typology');
run('../articulation-source/site-check', '--interiors');
run('campus-views');
for (const name of names) run('components', name);
for (const name of [...names, 'Campus']) run('verify', 'objects', name);
run('report');
run('verify');

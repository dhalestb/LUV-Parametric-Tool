import {writeLibrary, type DesignReference} from './alternatives';
import {restoreBrowserDesign, type BrowserDesign} from './browserDesigns';
import {restoreOrientation, savedClusterSelection, writeSiteSelection, type OrientationResult} from './orientationStore';
import {setDisplayMode} from './architecturalDisplay';

const approved = [
  {id: '5012c4a1-c9c8-490d-a589-4da25ead3604', sha256: 'c750e978d6b89b7a20ff561787cd1d538d27e045008db79e457c9de18267436c'},
  {id: '9071c4ff-1a81-4931-a4ad-2c19ac53835a', sha256: '51cab52895c1395f921865b9f2880c827bbac843725dc80972265a7b5f4fab1c'},
];

type ClusterArchive = {
  version: number;
  reference: DesignReference;
  orientation: OrientationResult;
  design: BrowserDesign;
};

export function approvedMiamiSite(designs: DesignReference[]) {
  return designs.find(design => design.publishedAt && approved.some(cluster => cluster.id === design.id))?.site;
}

async function restoreCluster({id, sha256}: typeof approved[number]) {
  const response = await fetch('/approved-miami-clusters/' + id.slice(0, 8) + '.json.gz');
  if (!response.ok) throw Error('Could not load saved cluster ' + id.slice(0, 8));
  const downloaded = await response.blob();
  const header = new Uint8Array(await downloaded.slice(0, 2).arrayBuffer());
  // Some static hosts apply HTTP gzip decoding before the application receives the file.
  const bytes = header[0] === 0x1f && header[1] === 0x8b
    ? await new Response(downloaded.stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
    : await downloaded.arrayBuffer();
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  if (Array.from(digest, b => b.toString(16).padStart(2, '0')).join('') !== sha256)
    throw Error('Saved cluster checksum failed for ' + id.slice(0, 8));
  const {version, reference, orientation, design}: ClusterArchive = JSON.parse(new TextDecoder().decode(bytes));
  if (version !== 1 || orientation.id !== id || reference.id !== id || reference.status !== 'complete' ||
      orientation.zoneId !== reference.zoneId || reference.orientationHash !== orientation.geometryHash ||
      design.architecture.parentOrientationId !== id || design.architecture.parentGeometryHash !== orientation.geometryHash ||
      reference.architectureId !== design.architecture.id) throw Error('Cluster references do not match for ' + id.slice(0, 8));
  await restoreBrowserDesign(id, design);
  await restoreOrientation(orientation);
  return reference;
}

export async function restoreApprovedMiamiClusters() {
  const restored: DesignReference[] = [];
  for (const cluster of approved) restored.push(await restoreCluster(cluster));
  writeLibrary(library => {
    const designs = [...(library.designs ?? [])];
    for (const reference of restored) {
      const index = designs.findIndex(item => item.id === reference.id);
      if (index < 0) designs.push(reference);
      else {
        const existing = designs[index];
        if (existing.orientationHash !== reference.orientationHash || existing.architectureId !== reference.architectureId)
          throw Error('A different local design already uses ' + reference.id);
        designs[index] = {...existing, publishedAt: existing.publishedAt ?? reference.publishedAt};
      }
    }
    return {...library, designs};
  });
  setDisplayMode('architecture');
  writeSiteSelection(savedClusterSelection(restored.map(r => ({id:r.id, zoneId:r.zoneId, geometryHash:r.orientationHash}))));
}

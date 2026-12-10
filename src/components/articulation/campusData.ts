export const campusRoot = '/architectural-articulation/production-2b/v1/';
export type XYZ = [number, number, number];
export type Ring = [number, number][];
export type Pose = {
  name: string;
  eye: XYZ;
  target: XYZ;
  fov: number;
  building?: string;
  room?: string;
  mode?: Display;
  landscape?: boolean;
  context?: boolean;
};
export type Route = {
  name: string;
  kind: string;
  space?: string;
  points: XYZ[];
  target?: XYZ;
  targets?: XYZ[];
  length?: number;
  checks?: number;
  blocked?: number;
  complete?: boolean;
};
export type Floor = {
  level: number;
  area: number;
  net: number;
  core: number | null;
  services: number | null;
  aisle: number | null;
  rings: Ring[];
};
export type Landscape = {
  id: string;
  area: number;
  level: number;
  classification: string;
  rings: Ring[];
};
export type Metrics = {
  published: Record<string, number | null>;
  refined: Record<string, number | null>;
  measures: Record<string, number | null>;
  review?: {
    file: string;
    sha256: string;
  };
};
export type Room = {
  id: string;
  field?: string;
  region?: string;
  kind: string;
  program: string;
  programName?: string;
  typology?: string;
  source: string;
  scope?: Ring[];
  ring: Ring;
  floors: Floor[];
  garden: Landscape[];
  priority?: number[];
  selected?: string;
  alternatives?: ({
    id: string;
  } & Metrics)[];
  fittings?: string[];
};
export type Building = {
  name: string;
  file: string;
  sha256: string;
  parent: string;
  hash: string;
  scale: number;
  datum: number;
  polygon: Ring;
  rooms: Room[];
  paths: Route[];
  network: {
    arrival: [number, number];
    unlinked: string[];
  };
  fields: {
    id: string;
    purpose: string;
    reason: string;
  }[];
  schedule: {
    parcel: number;
    interventions: number;
    retainedPlan: number;
    publicWay: number;
  };
  checks: {
    role: string;
    cap: number;
    above: number;
    corrected: number;
  }[];
};
export type Totals = {
  name: string;
  method: string;
  schedule: {
    level: number;
    gross: number;
    net: number;
    core: number;
    services: number;
    aisle: number;
    unclassified: number;
    coreReserve: number;
    plannedCorePercent: number;
  }[];
  levels: {
    level: number;
    covered: number;
    largest: number;
    largestAir: number;
    clearAir: number;
    doubleArea: number;
    doubleVolume: number;
    rays: number;
    clearRays: number;
    reach: number;
  }[];
  sectors: Record<string, number>;
  landscape: Record<string, number>;
};
export type Evaluation = {
  id: string;
  optionsFile?: string;
  current: Metrics;
  alternatives: ({
    id: string;
    description?: string;
  } & Metrics)[];
};
export type Site = {
  models: string[];
  shared: {
    file: string;
    sha256: string;
  };
  layers: Landscape[];
  route: Route;
  aerial: Route[];
};
export type Plate = {
  file: string;
  title: string;
  building: string;
  kind: string;
};
export const programColor: Record<string, string> = {
  tech: '#76aaa2',
  finance: '#aa9cc3',
  bio: '#8eae86',
  shop: '#c2956c',
  design: '#bc869c',
  shared: '#d8bd7a'
};
export const displayModes = ['Materials', 'Neutral model', 'Program distribution', 'Interior architecture', 'Structure and cores', 'Envelope', 'Circulation', 'Landscape', 'Descriptor evidence', 'Original saved forms'] as const;
export type Display = typeof displayModes[number];
export async function getData<T>(file: string, signal: AbortSignal): Promise<T> {
  const res = await fetch(campusRoot + file, {
    signal
  });
  if (!res.ok) throw Error('Unavailable ' + file + ' (' + res.status + ')');
  return res.json();
}
export function download(name: string, blob: Blob) {
  const url = URL.createObjectURL(blob),
    a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}
export async function combinedGlb() {
  const gltf = await getData<{
    buffers: {
      uri?: string;
      byteLength: number;
    }[];
    bufferViews: {
      buffer: number;
      byteOffset: number;
      byteLength: number;
    }[];
  }>('Campus.gltf', new AbortController().signal);
  const buffers: Uint8Array<ArrayBuffer>[] = [];
  let length = 0;
  for (let i = 0; i < gltf.buffers.length; i++) {
    const uri = gltf.buffers[i].uri;
    if (!uri) throw Error('Missing model buffer URL');
    const r = await fetch(campusRoot + uri);
    if (!r.ok) throw Error('Missing model data');
    const bytes = new Uint8Array(await r.arrayBuffer());
    const bin = 28 + new DataView(bytes.buffer).getUint32(12, true);
    for (const view of gltf.bufferViews.filter((v: {
      buffer: number;
    }) => v.buffer === i)) {
      view.byteOffset = length + view.byteOffset - bin;
      view.buffer = 0;
    }
    buffers.push(bytes.subarray(bin));
    length += bytes.length - bin;
  }
  gltf.buffers = [{
    byteLength: length
  }];
  const json = new TextEncoder().encode(JSON.stringify(gltf)),
    n = Math.ceil(json.length / 4) * 4,
    prefix = new Uint8Array(n + 28);
  prefix.fill(32, 20, 20 + n);
  prefix.set(json, 20);
  const dv = new DataView(prefix.buffer);
  for (const [i, v] of [[0, 0x46546c67], [4, 2], [8, prefix.byteLength + length], [12, n], [16, 0x4e4f534a], [20 + n, length], [24 + n, 0x004e4942]]) dv.setUint32(i, v, true);
  download('The Interface — campus.glb', new Blob([prefix, ...buffers], {
    type: 'model/gltf-binary'
  }));
}

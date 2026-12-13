'use client';
import './campus.css';

import { useEffect, useRef, type MutableRefObject } from 'react';
import * as T from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { loadSiteFromArrayBuffer } from '../siteDevelopment/siteImport';
import type { Model } from './AnalysisScene';
import { campusRoot, programColor, download, type Building, type Site, type Display, type Pose, type Route, type XYZ } from './campusData';
type Settings = {
  building: string;
  mode: Display;
  landscape: boolean;
  context: boolean;
  room: string;
  fov: number;
  speed: number;
};
export type Controls = {
  frame: () => void;
  pose: () => Pose;
  move: (pose: Pose) => void;
  play: (route: Route, paused: boolean) => void;
  pause: () => void;
  capture: () => void;
  obj: () => Promise<void>;
};
type Props = Settings & {
  buildings: Pick<Building, 'name' | 'scale' | 'polygon' | 'rooms' | 'file' | 'sha256'>[];
  site: Pick<Site, 'shared'>;
  roleFilter?: string;
  showCourt?: boolean;
  comparisonColor?: string;
  models: Model[];
  api: MutableRefObject<Controls | null>;
  ready: (s: string) => void;
  onEnd: () => void;
};
const vec = (v: XYZ) => new T.Vector3(...v);
export default function CampusScene(props: Props) {
  const host = useRef<HTMLDivElement>(null),
    values = useRef(props);
  values.current = props;
  useEffect(() => {
    const el = host.current;
    if (!el) return;
    const abort = new AbortController(),
      scene = new T.Scene(),
      developed = new T.Group(),
      original = new T.Group();
    scene.add(developed, original);
    scene.background = new T.Color('#cdd9d8');
    const camera = new T.PerspectiveCamera(48, 1, .08, 9000),
      gl = new T.WebGLRenderer({
        antialias: true,
        preserveDrawingBuffer: true
      });
    gl.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
    gl.outputColorSpace = T.SRGBColorSpace;
    el.appendChild(gl.domElement);
    const controls = new OrbitControls(camera, gl.domElement);
    controls.enableDamping = false;
    controls.maxDistance = 3200;
    controls.minDistance = .3;
    scene.add(new T.HemisphereLight(0xfff8e7, 0x8c989a, 2.15));
    const sun = new T.DirectionalLight(0xfff1dd, 2.55);
    sun.position.set(-.65, 1, .49);
    scene.add(sun);
    const meshes: T.Mesh[] = [];
    const samples = new T.Group();
    scene.add(samples);
    let sampling = false;
    let siteRoot: T.Group | undefined,
      loadingSite = false,
      siteFailed = false,
      previous = '',
      previousFrame = '',
      active = true,
      animation = 0,
      last = 0,
      needs = true;
    let selected: {
      route: Route;
      line: T.Vector3[];
      distance: number[];
      length: number;
      elapsed: number;
      paused: boolean;
    } | null = null;
    const roomMap = new Map(props.buildings.flatMap(b => b.rooms.map(r => [r.id, r] as const)));
    const dispose = (root: T.Object3D) => {
      const mats = new Set<T.Material>();
      root.traverse(o => {
        if (o instanceof T.Mesh) {
          o.geometry.dispose();
          for (const m of Array.isArray(o.material) ? o.material : [o.material]) mats.add(m);
        }
      });
      mats.forEach(m => m.dispose());
    };
    function frame() {
      const v = values.current,
        buildings = props.buildings.filter(b => v.building === 'Both' || b.name.startsWith(v.building));
      const room = roomMap.get(v.room);
      const pts = room ? room.ring : buildings.flatMap(b => b.polygon);
      if (!pts.length) return;
      const box = new T.Box3();
      pts.forEach(([x, z]) => box.expandByPoint(new T.Vector3(x, 0, z)));
      const center = box.getCenter(new T.Vector3());
      center.y = room ? 8 : 16;
      const length = Math.max(box.max.x - box.min.x, box.max.z - box.min.z, 28);
      const dist = length * (room ? 1.55 : 1.13) / Math.min(1, camera.aspect);
      camera.up.set(0, 1, 0);
      camera.position.copy(center).addScaledVector(new T.Vector3(1.12, .92, .67).normalize(), dist);
      controls.target.copy(center);
      controls.update();
      selected = null;
      needs = true;
    }
    const changed = () => {
      needs = true;
    };
    controls.addEventListener('change', changed);
    controls.addEventListener('start', () => {
      if (selected) selected.paused = true;
    });
    function size() {
      const rect = el!.getBoundingClientRect();
      gl.setSize(Math.max(1, rect.width), Math.max(1, rect.height));
      camera.aspect = Math.max(.1, rect.width / Math.max(1, rect.height));
      camera.updateProjectionMatrix();
      needs = true;
    }
    const ro = new ResizeObserver(size);
    ro.observe(el);
    size();
    frame();
    async function loadModel(file: string, hash: string, name: string) {
      const res = await fetch(campusRoot + file, {
        signal: abort.signal
      });
      if (!res.ok) throw Error('Missing ' + file);
      const bytes = await res.arrayBuffer();
      const got = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)), n => n.toString(16).padStart(2, '0')).join('');
      if (got !== hash) throw Error('Model checksum mismatch ' + file);
      const {
        scene: root
      } = await new GLTFLoader().parseAsync(bytes, campusRoot);
      if (!active) {
        dispose(root);
        return;
      }
      root.scale.setScalar(1 / .3048);
      root.name = name;
      const sourceMaterials = new Set<T.Material>();
      root.traverse(o => {
        if (!(o instanceof T.Mesh)) return;
        const m = o.material as T.MeshStandardMaterial;
        sourceMaterials.add(m);
        o.material = m.clone();
        o.material.flatShading = true;
        o.material.needsUpdate = true;
        o.userData.color = o.material.color.getHex();
        o.userData.building = name;
        meshes.push(o);
      });
      sourceMaterials.forEach(m => m.dispose());
      developed.add(root);
      previous = '';
      needs = true;
    }
    async function siteModel() {
      if (loadingSite || siteRoot || siteFailed) return;
      loadingSite = true;
      try {
        const r = await fetch('/samples/miami-waterfront.glb', {
          signal: abort.signal
        });
        if (!r.ok) throw Error('Miami site unavailable');
        const o = await loadSiteFromArrayBuffer(await r.arrayBuffer(), 'miami-waterfront.glb');
        if (!active) {
          dispose(o.root);
          return;
        }
        siteRoot = o.root;
        siteRoot.scale.setScalar(props.buildings[0].scale);
        scene.add(siteRoot);
        previous = '';
        needs = true;
      } catch (e) {
        if (active) {
          siteFailed = true;
          props.ready(String(e));
        }
      } finally {
        loadingSite = false;
      }
    }
    function source() {
      if (original.children.length || !values.current.models.length) return;
      for (const m of values.current.models) {
        const positions = new Float32Array(m.parts.reduce((s, p) => s + p.mesh.positions.length, 0)),
          ix = new Uint32Array(m.parts.reduce((s, p) => s + p.mesh.indices.length, 0));
        let i = 0,
          j = 0;
        for (const {
          mesh
        } of m.parts) {
          positions.set(mesh.positions, i);
          for (const x of mesh.indices) ix[j++] = x + i / 3;
          i += mesh.positions.length;
        }
        const g = new T.BufferGeometry();
        g.setAttribute('position', new T.BufferAttribute(positions, 3));
        g.setIndex(new T.BufferAttribute(ix, 1));
        g.computeVertexNormals();
        const obj = new T.Mesh(g, new T.MeshStandardMaterial({
          color: '#e2dacd',
          flatShading: true
        }));
        obj.name = m.c.name.split(' ')[0];
        original.add(obj);
      }
    }
    async function measured() {
      if (sampling || samples.children.length) return;
      sampling = true;
      try {
        for (const b of props.buildings) {
          const name = b.name.split(' ')[0],
            r = await fetch(campusRoot + name + '-samples.json', {
              signal: abort.signal
            });
          if (!r.ok) throw Error('Missing measured floor samples');
          const data: [number, number, number, number, number, string][] = await r.json();
          if (!active) return;
          const groups = new Map<string, typeof data>();
          for (const row of data) {
            const group = groups.get(row[5]) ?? [];
            group.push(row);
            groups.set(row[5], group);
          }
          for (const [room, rows] of groups) {
            const g = new T.BoxGeometry(2.87, .08, 2.87),
              m = new T.MeshBasicMaterial(),
              obj = new T.InstancedMesh(g, m, rows.length),
              matrix = new T.Matrix4();
            for (const [i, [x, y, z, h]] of rows.entries()) {
              matrix.makeTranslation(x, y + .12, z);
              obj.setMatrixAt(i, matrix);
              obj.setColorAt(i, new T.Color(h >= 16 ? '#268f92' : '#e1be70'));
            }
            obj.userData = {
              name,
              room
            };
            samples.add(obj);
          }
        }
        previous = '';
        needs = true;
      } catch (e) {
        if (active) props.ready(String(e));
      } finally {
        sampling = false;
      }
    }
    function style(v: Props) {
      const isSource = v.mode === 'Original saved forms';
      if (isSource) source();
      original.visible = isSource;
      original.children.forEach(o => o.visible = v.building === 'Both' || o.name === v.building);
      developed.visible = !isSource;
      samples.visible = v.mode === 'Descriptor evidence';
      if (samples.visible) void measured();
      samples.children.forEach(o => o.visible = (v.building === 'Both' || o.userData.name === v.building) && (!v.room || v.room === o.userData.room));
      if (v.context) void siteModel();
      if (siteRoot) siteRoot.visible = v.context;
      for (const m of meshes) {
        const {
            role = '',
            space = '',
            building,
            color
          } = m.userData,
          r = roomMap.get(space),
          land = /landscape/.test(role);
        const district = v.mode === 'Descriptor evidence';
        const vis = v.mode === 'Structure and cores' ? /structure|core|service/.test(role) : v.mode === 'Envelope' ? /roof|glaz|envelope|guard/.test(role) : v.mode === 'Circulation' ? /circulation|stair|landscape deck|core/.test(role) : v.mode === 'Landscape' ? land || role === 'guard' : v.mode === 'Interior architecture' ? !!r && !/roof|retained|landscape|envelope/.test(role) : district ? !!r && /floor|circulation|interior wall/.test(role) : true;
        m.visible = Boolean(vis && (building !== 'Site' || v.showCourt !== false) && (!v.roleFilter || role === v.roleFilter) && (v.landscape || !land) && (v.building === 'Both' || building === v.building) && (!v.room || space === v.room));
        const mat = m.material as T.MeshStandardMaterial;
        mat.color.set(v.mode === 'Neutral model' ? '#ddd7cc' : v.mode === 'Program distribution' ? programColor[r?.program ?? ''] ?? (r ? '#d7b267' : '#aeb4af') : district ? '#caac70' : color);
        if (v.comparisonColor) mat.color.set(v.comparisonColor);
      }
      camera.fov = v.fov;
      camera.updateProjectionMatrix();
      needs = true;
    }
    function position(p: Pose) {
      selected = null;
      camera.position.copy(vec(p.eye));
      camera.fov = p.fov;
      camera.updateProjectionMatrix();
      controls.target.copy(vec(p.target));
      controls.update();
      needs = true;
    }
    function path(r: Route, paused: boolean) {
      if (r.points.length < 2) return;
      if (selected?.route.name === r.name && !paused && selected.elapsed < selected.length) {
        selected.paused = false;
        return;
      }
      const line = r.points.map(vec),
        distance = [0];
      for (let i = 1; i < line.length; i++) distance.push(distance[i - 1] + line[i].distanceTo(line[i - 1]));
      selected = {
        route: r,
        line,
        distance,
        length: distance.at(-1)!,
        elapsed: 0,
        paused
      };
      advance(0);
    }
    function advance(dt: number) {
      if (!selected) return;
      const s = selected;
      if (!s.paused) s.elapsed = Math.min(s.length, s.elapsed + dt * values.current.speed * (s.route.kind === 'cinematic' ? 5 : 1));
      const at = (t: number) => {
        let i = 1;
        while (i < s.line.length - 1 && s.distance[i] < t) i++;
        const ratio = Math.max(0, Math.min(1, (t - s.distance[i - 1]) / (s.distance[i] - s.distance[i - 1] || 1)));
        return {
          i,
          ratio,
          p: s.line[i - 1].clone().lerp(s.line[i], ratio)
        };
      };
      const pose = at(s.elapsed),
        eye = pose.p;
      let target: T.Vector3;
      if (s.route.targets) target = vec(s.route.targets[pose.i - 1]).lerp(vec(s.route.targets[pose.i]), pose.ratio);else if (s.route.target) target = vec(s.route.target);else {
        const dir = at(Math.min(s.elapsed + 2.4, s.length)).p.sub(at(Math.max(0, s.elapsed - .2)).p);
        dir.y *= .15;
        if (dir.lengthSq() < .00001) dir.copy(s.line.at(-1)!).sub(s.line.at(-2)!);
        target = eye.clone().addScaledVector(dir.normalize(), 6);
      }
      camera.position.copy(eye);
      controls.target.copy(target);
      controls.update();
      needs = true;
      if (s.elapsed >= s.length && !s.paused) {
        s.paused = true;
        values.current.onEnd();
      }
    }
    async function obj() {
      const {
        OBJExporter
      } = await import('three/examples/jsm/exporters/OBJExporter.js');
      const copy = developed.clone(true);
      for (const grp of [...copy.children]) if (values.current.building !== 'Both' && grp.name !== values.current.building) copy.remove(grp);
      copy.updateMatrixWorld(true);
      const materials = new Map<string, T.MeshStandardMaterial>();
      copy.traverse(o => {
        if (o instanceof T.Mesh) {
          const mat = (o.material as T.MeshStandardMaterial).clone();
          mat.name = String(o.userData.material || 'stone');
          mat.color.set(o.userData.color);
          o.material = mat;
          materials.set(mat.name, mat);
        }
      });
      const text = new OBJExporter().parse(copy);
      download('Interface.mtl', new Blob([[...materials].map(([name, m]) => 'newmtl ' + name + '\nKd ' + m.color.toArray().join(' ') + '\nd ' + m.opacity + '\n').join('\n')], {
        type: 'text/plain'
      }));
      download('Interface.obj', new Blob(['# Y-up original world feet\nmtllib Interface.mtl\n', text], {
        type: 'text/plain'
      }));
      materials.forEach(m => m.dispose());
    }
    props.api.current = {
      frame,
      pose: () => ({
        name: 'Camera',
        eye: camera.position.toArray(),
        target: controls.target.toArray(),
        fov: camera.fov
      }),
      move: position,
      play: path,
      pause: () => {
        if (selected) selected.paused = true;
      },
      obj,
      capture: () => {
        const size = gl.getSize(new T.Vector2()),
          dpr = gl.getPixelRatio();
        gl.setPixelRatio(1);
        gl.setSize(3840, Math.round(3840 / Math.max(.2, camera.aspect)), false);
        gl.render(scene, camera);
        gl.domElement.toBlob(b => {
          if (b) download('Interface-camera.png', b);
        });
        gl.setPixelRatio(dpr);
        gl.setSize(size.x, size.y, false);
        needs = true;
      }
    };
    async function load() {
      try {
        for (const b of props.buildings) await loadModel(b.file, b.sha256, b.name.split(' ')[0]);
        await loadModel(props.site.shared.file, props.site.shared.sha256, 'Site');
        if (active) props.ready('Models ready');
      } catch (e) {
        if (active) props.ready(String(e));
      }
    }
    void load();
    function draw(t: number) {
      if (!active) return;
      const v = values.current,
        k = [v.building, v.mode, v.landscape, v.context, v.room, v.fov, v.models.length, v.roleFilter, v.showCourt, v.comparisonColor].join('/');
      if (k !== previous) {
        style(v);
        previous = k;
      }
      const framing = v.building + '/' + v.room;
      if (previousFrame !== framing) {
        frame();
        previousFrame = framing;
      }
      if (selected && !selected.paused) advance(Math.min(.08, (t - last) / 1000));
      last = t;
      if (needs) {
        gl.render(scene, camera);
        needs = false;
      }
      animation = requestAnimationFrame(draw);
    }
    animation = requestAnimationFrame(draw);
    return () => {
      active = false;
      abort.abort();
      cancelAnimationFrame(animation);
      props.api.current = null;
      ro.disconnect();
      controls.dispose();
      dispose(scene);
      gl.dispose();
      gl.domElement.remove();
    };
  }, [props.buildings, props.site, props.api, props.ready]);
  return <div className="campus-viewport" aria-label="Developed architectural model" ref={host} />;
}

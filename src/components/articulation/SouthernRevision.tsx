'use client';

import {useEffect, useRef, useState} from 'react';

const base = '/architectural-articulation/production-3.2/v1/s015-1/';
const model = 'S015-Southern-Corner';
const sheets = [
  ['01-Plan', 'Ground floor and upper inspection gallery'],
  ['02-Section', 'Both flights of F1 and the occupied galleries'],
  ['03-Handoff', 'Eye-level view of the glazed handoff bench'],
];

function SouthernModel() {
  const ref = useRef<HTMLCanvasElement>(null);
  const [message, setMessage] = useState('Loading model…');
  const select = useRef<(key:string)=>void>(()=>{});
  const [view, setView] = useState('Handoff');
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const controller = new AbortController();
    const cleanup: Array<()=>void> = [];
    const options = {signal:controller.signal};
    async function load(target:HTMLCanvasElement) {
      const [T, {GLTFLoader}, {OrbitControls}, poses, bytes] = await Promise.all([
        import('three'), import('three/examples/jsm/loaders/GLTFLoader.js'),
        import('three/examples/jsm/controls/OrbitControls.js'),
        fetch(base+'evidence/Cameras.json',options).then(r=>r.json()),
        fetch(base+model+'.glb',options).then(r=>r.arrayBuffer())
      ]);
      if (options.signal.aborted) return;
      const scene = new T.Scene();
      scene.add((await new GLTFLoader().parseAsync(bytes,'')).scene);
      const dispose = () => scene.traverse(node => {
        if (!(node instanceof T.Mesh)) return;
        node.geometry.dispose();
        for (const m of [node.material].flat()) m.dispose();
      });
      if (options.signal.aborted) {dispose(); return;}
      cleanup.push(dispose);
      const camera = new T.PerspectiveCamera(48,5400/2290,.025,2400);
      const renderer = new T.WebGLRenderer({canvas:target,antialias:true});
      renderer.setSize(2160,916,false);
      const controls = new OrbitControls(camera,target);
      const draw = () => renderer.render(scene,camera);
      controls.addEventListener('change', draw);
      cleanup.push(()=>{controls.dispose();renderer.dispose();});
      scene.background = new T.Color(0x253239);
      const sun = new T.DirectionalLight(0xffeedc,1.6);
      sun.position.set(8,6,-3);
      scene.add(sun,new T.HemisphereLight(0xfffdf6,0xdad4ce,2.1));
      select.current = key => {
        const pose = poses.cameras[poses.selected];
        const interior = key === 'Handoff';
        const upper = key === 'Upper gallery';
        camera.fov = interior ? 360/Math.PI*Math.atan(Math.tan(pose.fovHorizontalDeg*Math.PI/360)/camera.aspect) : 44;
        camera.position.fromArray(interior ? pose.eye : [1187,upper ? 180 : 165,-2403]).multiplyScalar(.3048);
        controls.target.fromArray(interior ? pose.at : [1187,upper ? 30 : 1,-2452]).multiplyScalar(.3048);
        if(interior) controls.target.lerp(camera.position,.71);
        renderer.clippingPlanes = interior ? [] : [new T.Plane(new T.Vector3(0,-1,0),(upper ? 36 : 6.5)*.3048)];
        camera.updateProjectionMatrix();
        controls.update();
        draw();
        setView(key);
      };
      select.current('Handoff');
      setMessage('Drag to orbit · Right-drag to pan · Scroll to zoom');
    }
    load(canvas).catch(()=>{if(!options.signal.aborted) setMessage('3D view unavailable. Download the GLB or open the boards.');});
    return ()=>{controller.abort();cleanup.forEach(fn=>fn());};
  },[]);
  return <>
    <div className="aa-tools">
      {['Handoff','Ground floor','Upper gallery'].map(name=><button type="button" key={name}
        aria-pressed={view===name} onClick={()=>select.current(name)}>{name}</button>)}
      <span role="status">{message}</span>
    </div>
    <canvas ref={ref} aria-label="Southern Corner 3D study" style={{width:'100%',height:'auto',aspectRatio:'5400 / 2290'}}/>
  </>;
}

export default function SouthernRevision({coordinated = false}: {coordinated?: boolean}) {
  const issue = coordinated ? '/architectural-articulation/production-3.2/v1/s015-coordination/' : base;
  const pages = coordinated ? [
    ['01-Ground-Plan', 'Ground plan and upper gallery with both stair entrances'],
    ['02-Occupied-Section', 'Occupied section through F1 and the consultation space'],
    ['03-Sample-Desk', 'Sample desk from the gallery'],
  ] : sheets;
  const [show, setShow] = useState(false);
  return <section className="campus aa-program" aria-label={coordinated ? 'S015.1 Stair coordination' : 'S015.1 Southern Corner'}>
    <header className="campus-title">
      <div><small>Healthcare and Manufacturing · Design review</small><h3>S015.1 Southern Corner{coordinated && ' · Stair coordination'}</h3></div>
      <span>F1, F2 and the independent upper exit remain under review</span>
    </header>
    <div className="campus-links aa-board-links">
      <a href={issue+'sheets/S015-Boards.pdf'}>All three boards (PDF)</a>
      <a href={issue+'S015-Record.pdf'}>Technical record (PDF)</a>
      <a href={issue+'S015-Editable.zip'} download>InDesign package</a>
      <a href={base+model+'.glb'} download>Model (GLB)</a>
      <a href={base+model+'.blend'} download>Blender scene</a>
      {coordinated && <a href={issue+'Coordination.json'} download>Stair and bench measurements</a>}
      <a href={base+'evidence/Study.json'} download>Measurements</a>
    </div>
    {coordinated && <p>The plans and model show the existing layout. Proposed equipment moves appear only in the technical record. The stair turns, supports and upper arrivals remain under review.</p>}
    <details onToggle={event=>setShow(event.currentTarget.open)}>
      <summary>3D model and camera views</summary>
      {show && <SouthernModel/>}
    </details>
    {pages.map(([id,title])=>{
      const url = issue+'sheets/S015-'+id;
      return <figure key={id} style={{margin:'1rem 0'}}>
        <a href={url+'.pdf'}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={url+'.webp'} alt={title} width={3300} height={1650} style={{width:'100%',height:'auto'}}/>
        </a>
        <figcaption>{title} · <a href={url+'.pdf'}>Vector PDF</a> · <a href={url+'.png'} download>Print PNG</a> · <a href={url+'.webp'} download>WebP</a></figcaption>
      </figure>;
    })}
  </section>;
}

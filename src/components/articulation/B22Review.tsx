'use client';

import {useEffect, useRef, useState} from 'react';
import './campus.css';

const base = '/architectural-articulation/production-3.2/v1/b2-2/';
const model = 'N072-Waterfront.glb';
const sheets = [
  ['N072-01-Ground-Plan', 'Ground plan, mezzanine and evening gathering'],
  ['N072-02-Studio-Section', 'Studio section, stair and waterfront edge'],
  ['N072-03-Inside-the-Studio', 'Inside the studio from the stair'],
];
type Camera = {eye:number[], at:number[], fovHorizontalDeg:number};

function ModelView() {
  const ref = useRef<HTMLCanvasElement>(null);
  const [view, setView] = useState('L');
  const [status, setStatus] = useState('Loading scene…');
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    let cancelled = false;
    const controller = new AbortController();
    const release: Array<() => void> = [];
    async function draw(target:HTMLCanvasElement) {
      const [T, {GLTFLoader}, cameras, bytes] = await Promise.all([
        import('three'), import('three/examples/jsm/loaders/GLTFLoader.js'),
        fetch(base+'evidence/Cameras.json', { signal:controller.signal }).then(r=>r.json()),
        fetch(base+model, { signal:controller.signal }).then(r=>r.arrayBuffer())
      ]);
      if (cancelled) return;
      const {scene:group} = await new GLTFLoader().parseAsync(bytes, '');
      const scene = new T.Scene();
      scene.add(group);
      scene.traverse(node => {
        if (!(node instanceof T.Mesh)) return;
        const materials = Array.isArray(node.material) ? node.material : [node.material];
        materials.forEach(m => { if (m.transparent) m.depthWrite = false; });
        release.push(()=>{ node.geometry.dispose(); materials.forEach(m=>m.dispose()); });
      });
      if (cancelled) { release.forEach(fn=>fn()); return; }
      const pose:Camera = cameras.cameras[view];
      const aspect = view==='Bank' ? 2400/1320 : 5400/2290;
      const fov = 360 / Math.PI * Math.atan(Math.tan(pose.fovHorizontalDeg * Math.PI / 360) / aspect);
      const camera = new T.PerspectiveCamera(fov, aspect, .025, 2400);
      camera.position.fromArray(pose.eye).multiplyScalar(.3048);
      camera.lookAt(new T.Vector3().fromArray(pose.at).multiplyScalar(.3048));
      const light = new T.DirectionalLight(0xffeedc,1.6);
      light.position.set(8,1.8,1.5);
      scene.add(light,new T.HemisphereLight(0xfffdf6,0xdad4ce,2.1));
      scene.background = new T.Color(0xc4deef);
      const renderer = new T.WebGLRenderer({canvas:target,antialias:true,preserveDrawingBuffer:true});
      release.push(()=>renderer.dispose());
      renderer.setSize(view==='Bank'?1200:2160,view==='Bank'?660:916,false);
      renderer.render(scene,camera);
      setStatus('Camera '+view+' · GLB viewport');
    }
    draw(canvas).catch(()=>{if (!cancelled) setStatus('Viewport unavailable. Use the saved capture or download the model.');});
    return ()=>{cancelled=true;controller.abort();release.forEach(fn=>fn());};
  }, [view]);
  return <>
    <div className="aa-tools">{[['L','Board view'],['K','Alternate'],['Bank','Waterfront']].map(([id,label])=>
      <button key={id} type="button" aria-pressed={view===id} onClick={()=>{if(view!==id){setStatus('Loading scene…');setView(id);}}}>{label}</button>)}
      <span role="status">{status}</span>
    </div>
    <canvas ref={ref} aria-label="N072 model viewport" style={{display:'block',width:'100%',height:'auto'}}/>
  </>;
}

export default function B22Review() {
  const [show, setShow] = useState(false);
  return <section className="campus" data-b22-review>
    <header className="campus-title"><div><small>Production 3.2 B2.2 · N072</small><h3>Bay edge · Waterfront studio</h3></div>
      <span>For review · Ground and paving meet the seawall.</span></header>
    <p className="campus-links">
      <a href={base+'sheets/N072-Studio-Boards.pdf'}>All three boards (PDF)</a> · <a href={base+'N072-Studio-package.zip'} download>InDesign package</a> · <a href={base+model} download>Model (GLB)</a> · <a href={base+'N072-Waterfront.blend'} download>Blender scene</a> · <a href={base+'illustrations/N072-view-toward-bay.png'}>Full render</a>
    </p>
    <details onToggle={event=>setShow(event.currentTarget.open)}>
      <summary style={{cursor:'pointer'}}>Compare model and camera views</summary>
      <p className="campus-links"><a href={base+'evidence/Viewport.png'}>Matching viewport</a> · <a href={base+'evidence/K.png'}>Alternate view</a> · <a href={base+'evidence/L.png'}>Selected view</a> · <a href={base+'evidence/Bank.png'}>Waterfront perspective</a> · <a href={base+'evidence/Frontage.png'}>Shoreline plan and cuts</a> · <a href={base+'evidence/Cameras.json'}>Camera data</a></p>
      {show && <ModelView/>}
    </details>
    {sheets.map(([file, title]) => <figure key={file} style={{margin:'1rem 0'}}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={base+'sheets/'+file+'.webp'} alt={title} width={3300} height={1650} style={{width:'100%',height:'auto',background:'#000'}}/>
      <figcaption>{title} · <a href={base+'sheets/'+file+'.pdf'}>Vector PDF</a> · <a href={base+'sheets/'+file+'.png'} download>Print PNG</a> · <a href={base+'sheets/'+file+'.webp'} download>WebP</a></figcaption>
    </figure>)}
  </section>;
}

// The program revision uses the same geometry, camera controls and sheet identifiers.
export {base, model, ModelView, sheets};

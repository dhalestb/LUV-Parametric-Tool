'use client';

import {useState} from 'react';
import {base, model, ModelView, sheets} from './B22Review';

const revision = '/architectural-articulation/production-3.2/v1/b2-2-program/';
const drawings = sheets.map(([name, title], index) => ({
  name, title, url: (index === 0 ? revision : base) + 'sheets/' + name,
}));
const sources = [
  ['N072-plan-ground', 'Ground plan'], ['N072-plan-mezzanine', 'Mezzanine'],
  ['N072-plan-evening', 'Evening plan'], ['N072-section-A', 'Section A'],
  ['N072-section-B-stair', 'Section B'], ['N072-view-toward-bay', 'Full render'],
];
const views = [
  ['Viewport', 'Matching viewport'], ['L', 'Selected view'], ['K', 'Alternate view'],
  ['Bank', 'Waterfront perspective'], ['Frontage', 'Shoreline plan and cuts'], ['Shore', 'Shoreline'],
];

export default function ProgramReview() {
  const [show, setShow] = useState(false);
  return <section className="campus aa-program" aria-label="N072 program revision">
    <header className="campus-title">
      <div><small>B2.2 · Program revision</small><h3>N072 Waterfront Studio</h3></div>
      <span>Client C · Exit N4 clearance remains under review</span>
    </header>
    <div className="campus-links aa-board-links">
      <a href={revision + 'sheets/N072-Studio-Boards.pdf'}>All three boards (PDF)</a>
      <a href={revision + 'N072-Studio-package.zip'} download>InDesign package</a>
      <a href={base + model} download>Model (GLB)</a>
    </div>
    <details onToggle={event => setShow(event.currentTarget.open)}>
      <summary>3D model and camera views</summary>
      {show && <ModelView/>}
    </details>
    <details>
      <summary>Individual sheets and image exports</summary>
      {drawings.map(({name, title, url}, i) => <div className="campus-links" key={name}>
        <span>0{i+1} · {title}</span>
        <a href={url + '.pdf'}>Vector PDF</a>
        <a href={url + '.png'} download>Print PNG</a>
        <a href={url + '.webp'} download>WebP</a>
      </div>)}
    </details>
    <details>
      <summary>Rendering sources and camera images</summary>
      <div className="campus-links">
        <a href={base + 'N072-Waterfront.blend'} download>Blender scene</a>
        {sources.map(([file, label]) => <a key={file} href={base + 'illustrations/' + file + '.png'}>{label}</a>)}
      </div>
      <div className="campus-links">
        {views.map(([file, label]) => <a key={file} href={base + 'evidence/' + file + '.png'}>{label}</a>)}
      </div>
    </details>
    <details>
      <summary>Verification files</summary>
      <div className="campus-links">
        {drawings.map(({url, name}, i) => <a href={url + '.json'} key={name}>Sheet 0{i+1} checks</a>)}
      </div>
      <div className="campus-links">
        <span>Shared model · B2.2</span>
        {['Checks', 'Drawings', 'Floor-integrity', 'Frontage', 'Vectors', 'Verification',
          'evidence/Cameras', 'evidence/Export-seams'].map(file =>
          <a key={file} href={base + file + '.json'}>{file.replace('evidence/', '').replace('-', ' ')}</a>)}
      </div>
    </details>
    {drawings.map(({name, title, url}, i) => <figure key={name}>
      <a href={url + '.pdf'}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img loading={i === 0 ? 'eager' : 'lazy'} src={url + '.webp'} alt={title + ' (vector PDF)'}
          width={3300} height={1650}/>
      </a>
      <figcaption>0{i+1} · {title} · <a href={url + '.pdf'}>Vector PDF</a></figcaption>
    </figure>)}
  </section>;
}


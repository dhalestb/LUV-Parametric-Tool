'use client';

import { useState } from 'react';
import CentralizedVerification from '../evaluations-v50e47fa/CentralizedVerification';
import type { ImportedObj } from '../lattice/types';
import { readVersion, type StudyMesh } from './productionTwoData';
import { campusRoot } from './campusData';
export default function CampusReview({
  id,
  record
}: {
  id: string;
  record: {
    file: string;
    sha256: string;
  };
}) {
  const [objects, set] = useState<ImportedObj[]>(),
    [busy, setBusy] = useState(false),
    [message, note] = useState(''),
    [refined, choose] = useState(false);
  async function start() {
    setBusy(true);
    try {
      const mesh = await readVersion<StudyMesh>(record.file, new AbortController().signal, record.sha256, campusRoot),
        faces = [];
      for (let i = 0; i < mesh.indices.length; i += 3) faces.push({
        vertices: mesh.indices.slice(i, i + 3),
        normals: null
      });
      const key = '2B-' + id;
      set([{
        id: key,
        filename: key + '.obj',
        positions: new Float32Array(mesh.positions),
        faces,
        normals: new Float32Array(),
        upAxis: 'y',
        suggestedSlotId: null,
        groups: [{
          name: id,
          faceStart: 0,
          faceCount: faces.length
        }]
      }]);
    } catch (e) {
      note(String(e));
    } finally {
      setBusy(false);
    }
  }
  return <details><summary>Floor-by-floor Centralized confirmation</summary><label>Review method<select value={String(refined)} onChange={e => choose(e.target.value === 'true')}><option value="false">Published architectural review</option><option value="true">Refined floor mean</option></select></label>{!objects ? <button disabled={busy} onClick={start}>Prepare developed floor review</button> : <CentralizedVerification key={String(refined)} meshes={objects} unit="feet" upAxisMode="y" refined={refined} onApply={(_, d) => {
      note(d.available ? 'Confirmed result ' + d.absoluteScore : d.unavailableReason ?? 'Floor review pending');
      return true;
    }} />}{message && <p role="status">{message}</p>}</details>;
}

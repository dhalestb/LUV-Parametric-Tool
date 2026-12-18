import { AmbientLight, DirectionalLight, DoubleSide, Mesh, MeshStandardMaterial, OrthographicCamera, Scene, WebGLRenderer } from 'three';
import { buildCompleteFileGeometry } from '../lattice/objFidelity';
import { saveHybridProof } from '../presentationGraphics';
import type { StoredForm } from './hybrid.worker';
import { hybridCameraFrame } from './hybridCameraFrame';
import { proofSlots } from './hybridSlots';

/** Make a fixed proof from the same geometry, up axis and cameras as Hybrid Generation. */
export async function renderHybridProof(form: Pick<StoredForm, 'mesh' | 'up'>) {
  const width = 500, height = 300;
  const sheet = document.createElement('canvas');
  sheet.width = 2 * width;
  sheet.height = height;
  const ctx = sheet.getContext('2d');
  if (!ctx) throw new Error('Could not create the proof image.');
  const renderer = new WebGLRenderer({ antialias: true });
  const geometry = buildCompleteFileGeometry(form.mesh);
  const material = new MeshStandardMaterial({ color: '#dedbd1', side: DoubleSide });
  try {
    if (form.up === 'z') geometry.rotateX(-Math.PI / 2);
    geometry.computeBoundingBox();
    const scene = new Scene();
    const light = new DirectionalLight(0xffffff, 2);
    light.position.set(3, 7, 5);
    scene.add(new Mesh(geometry, material), new AmbientLight(0xffffff, 1.3), light);
    renderer.setSize(width, height, false);
    for (const [i, view] of (['SE Iso', 'Plan'] as const).entries()) {
      const { center, position, span, up, zoom } = hybridCameraFrame(geometry.boundingBox!, view, { width, height });
      const camera = new OrthographicCamera(-width / 2, width / 2, height / 2, -height / 2, span / 1000, span * 10);
      camera.position.copy(position);
      camera.up.copy(up);
      camera.zoom = zoom;
      camera.lookAt(center);
      camera.updateProjectionMatrix();
      renderer.render(scene, camera);
      ctx.drawImage(renderer.domElement, i * width, 0);
    }
    return await new Promise<Blob>((resolve, reject) => sheet.toBlob(blob => blob?.type === 'image/webp' ? resolve(blob) : reject(new Error('Could not encode hybrid proof.')), 'image/webp', 1));
  } finally {
    geometry.dispose();
    material.dispose();
    renderer.dispose();
    renderer.forceContextLoss();
  }
}

export async function sendHybridProof(slot: string, form: Pick<StoredForm, 'mesh' | 'up'> & Partial<Pick<StoredForm, 'fits' | 'ruleset'>>, uploaded = false) {
  if (!proofSlots.some(item => item.id === slot)) throw new Error('This slot is not part of the hybrid boards.');
  const image = await renderHybridProof(form);
  await saveHybridProof({ slot, name: form.mesh.filename, image, fits: form.fits, ruleset: form.ruleset, uploaded });
}

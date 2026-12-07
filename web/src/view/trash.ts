// Freeing the GPU side of 3D objects that leave the scene for good (a rebuilt item on the pass, a gull that flew off…).
// Without it every rebuilt mesh kept its buffers and the memory (and the frame time) crept up over a shift.
// Shared geometry / materials (model clones, cached pieces) are safe to dispose too: three.js uploads them again the
// next time something draws them. To keep that rare, whatever is still in the scene is skipped.
import * as THREE from 'three';

const pending: THREE.Object3D[] = [];
/** Queue `o` (already removed from its parent) to be freed at the end of the frame. */
export function trash(o: THREE.Object3D | null | undefined) { if (o) pending.push(o); }

/** Once a frame: frees what was trashed, except geometry / materials something in `scene` still uses. */
export function flushTrash(scene: THREE.Object3D) {
  if (!pending.length) return;
  const geos = new Set<THREE.BufferGeometry>(), mats = new Set<THREE.Material>();
  for (const o of pending) o.traverse((m) => {
    const mesh = m as THREE.Mesh;
    if (mesh.geometry) geos.add(mesh.geometry);
    const mt = mesh.material as THREE.Material | THREE.Material[] | undefined;
    if (Array.isArray(mt)) mt.forEach((x) => mats.add(x)); else if (mt) mats.add(mt);
  });
  pending.length = 0;
  scene.traverse((m) => { // still drawn elsewhere: keep
    const mesh = m as THREE.Mesh;
    if (mesh.geometry) geos.delete(mesh.geometry);
    const mt = mesh.material as THREE.Material | THREE.Material[] | undefined;
    if (Array.isArray(mt)) mt.forEach((x) => mats.delete(x)); else if (mt) mats.delete(mt);
  });
  for (const g of geos) g.dispose();
  for (const m of mats) m.dispose(); // (textures stay: they are cached and shared: canvas labels, model maps)
}

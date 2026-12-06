// Quaternius "Ultimate Modular Men" + "Ultimate Modular Women" (CC0): every outfit = Head / Body / Legs / Feet skinned
// meshes on one armature per body type (heads are interchangeable between the two: they only use Chest/Neck/Head,
// which match). Each outfit file keeps only its meshes + skin; clips are kept once per body type (anims_m / anims_f),
// because the two rigs have different rest poses.
// Usage: node tools/pack_modular.mjs <dir with Male/*.glb + Female/*.glb> <out dir>
import { NodeIO, PropertyType } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { prune, resample, quantize, dedup, weld, meshopt } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptDecoder } from 'meshoptimizer';
import fs from 'node:fs';
import path from 'node:path';

const KEEP = new Set(['Idle', 'Idle_Neutral', 'Walk', 'Run', 'Interact', 'Wave', 'Punch_Right', 'Kick_Left', 'Roll', 'HitRecieve', 'Death']);
const [, , src, dst] = process.argv;
await MeshoptEncoder.ready;
await MeshoptDecoder.ready;
fs.mkdirSync(dst, { recursive: true });
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
const P = () => prune({ propertyTypes: [PropertyType.ACCESSOR, PropertyType.ANIMATION, PropertyType.MATERIAL, PropertyType.TEXTURE, PropertyType.MESH] });
async function slim(file) {
  const d = await io.read(file);
  for (const a of d.getRoot().listAccessors()) if (a.listParents().length <= 1) a.dispose();
  await d.transform(meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
  await io.write(file, d);
}
for (const [pack, tag] of [['Male', 'm'], ['Female', 'f']]) {
  const files = fs.readdirSync(path.join(src, pack)).filter((f) => f.endsWith('.glb')).sort();
  for (const f of files) {
    const name = `${tag}_${path.basename(f, '.glb').toLowerCase()}`;
    const doc = await io.read(path.join(src, pack, f));
    for (const a of doc.getRoot().listAnimations()) a.dispose();
    await doc.transform(weld(), dedup(), P(), quantize());
    const out = path.join(dst, `${name}.glb`);
    await io.write(out, doc);
    await slim(out);
  }
  // clips: from the first outfit of the pack, meshes dropped
  const doc = await io.read(path.join(src, pack, files[0]));
  for (const a of doc.getRoot().listAnimations()) {
    if (!KEEP.has(a.getName())) { a.dispose(); continue; }
    for (const c of a.listChannels()) {
      const n = c.getTargetNode()?.getName() ?? '', p = c.getTargetPath();
      if (p === 'scale' || (p === 'translation' && n !== 'Hips')) { c.getSampler()?.dispose(); c.dispose(); }
    }
  }
  for (const n of doc.getRoot().listNodes()) if (n.getMesh()) { n.getMesh().dispose(); n.setMesh(null); n.setSkin(null); }
  for (const s of doc.getRoot().listSkins()) s.dispose();
  await doc.transform(resample(), dedup(), P(), quantize());
  const out = path.join(dst, `anims_${tag}.glb`);
  await io.write(out, doc);
  await slim(out);
}
let total = 0;
for (const f of fs.readdirSync(dst)) { const k = fs.statSync(path.join(dst, f)).size; total += k; console.log(f, Math.round(k / 1024) + 'K'); }
console.log('total', Math.round(total / 1024) + 'K');

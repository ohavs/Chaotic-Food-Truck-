// Quaternius "Ultimate Animated Character Pack" (CC0): every character shares one armature ("CharacterArmature").
// Animations are kept once (anims.glb, taken from Chef_Male); each character file keeps only its skinned mesh.
// Usage: node tools/pack_chars.mjs <dir with *.gltf> <out dir>
import { NodeIO, PropertyType } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { prune, resample, quantize, dedup, weld, meshopt } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptDecoder } from 'meshoptimizer';
import fs from 'node:fs';
import path from 'node:path';

const KEEP = new Set(['Idle', 'Walk', 'Run', 'Walk_Carry', 'Run_Carry', 'PickUp', 'Victory', 'Defeat', 'Punch', 'SitDown',
  'StandUp', 'Jump', 'RecieveHit', 'Roll', 'Death']);
// the crew (chefs) + a varied, slightly silly beach crowd; clothes are re-tinted at runtime for more variety
const CHARS = new Set(['chef_male', 'chef_female', 'casual_male', 'casual_female', 'casual2_male', 'casual2_female', 'casual3_male',
  'casual3_female', 'casual_bald', 'suit_male', 'suit_female', 'worker_male', 'worker_female', 'oldclassy_male', 'oldclassy_female',
  'doctor_male_old', 'kimono_female', 'cowboy_male', 'pirate_male', 'viking_male', 'ninja_male', 'wizard']);
const [, , src, dst] = process.argv;
await MeshoptEncoder.ready;
await MeshoptDecoder.ready;
fs.mkdirSync(dst, { recursive: true });
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
// prune everything unused except skins (the skin is what makes the mesh follow the shared armature)
const P = () => prune({ propertyTypes: [PropertyType.ACCESSOR, PropertyType.ANIMATION, PropertyType.MATERIAL, PropertyType.TEXTURE, PropertyType.MESH] });
async function slim(file) { // a re-read shows orphan accessors left behind; then meshopt-compress
  const d = await io.read(file);
  for (const a of d.getRoot().listAccessors()) if (a.listParents().length <= 1) a.dispose();
  await d.transform(meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
  await io.write(file, d);
}
const files = fs.readdirSync(src).filter((f) => f.endsWith('.gltf') && CHARS.has(path.basename(f, '.gltf').toLowerCase()));
for (const f of files) {
  const name = path.basename(f, '.gltf').toLowerCase();
  const doc = await io.read(path.join(src, f));
  const anims = name === 'chef_male';
  for (const a of doc.getRoot().listAnimations()) {
    if (!anims || !KEEP.has(a.getName())) { a.dispose(); continue; }
    for (const c of a.listChannels()) {
      const n = c.getTargetNode()?.getName() ?? '', p = c.getTargetPath();
      // bones differ in length per character: keep rotations only (+ the hips height)
      if (p === 'scale' || (p === 'translation' && n !== 'Hips')) { c.getSampler()?.dispose(); c.dispose(); }
    }
  }
  await doc.transform(weld(), resample(), dedup(), P(), quantize());
  const file = path.join(dst, anims ? 'anims.glb' : `${name}.glb`);
  if (anims) {
    // the chef keeps the clips and also gets its own mesh-only copy below
    await io.write(file, doc);
    const mesh = await io.read(path.join(src, f));
    for (const a of mesh.getRoot().listAnimations()) a.dispose();
    await mesh.transform(weld(), dedup(), P(), quantize());
    await io.write(path.join(dst, `${name}.glb`), mesh);
    await slim(path.join(dst, `${name}.glb`));
  } else await io.write(file, doc);
  await slim(file);
}
for (const f of fs.readdirSync(dst)) console.log(f, Math.round(fs.statSync(path.join(dst, f)).size / 1024) + 'K');

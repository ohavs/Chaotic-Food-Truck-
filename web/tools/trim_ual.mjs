// Keeps only the animations the game uses from Quaternius UAL1 and compresses it.
// Usage: node tools/trim_ual.mjs <in.glb> <out.glb>
import { NodeIO } from '@gltf-transform/core';
import { prune, resample, quantize, dedup } from '@gltf-transform/functions';
const KEEP = new Set(['Idle_Loop', 'Walk_Loop', 'Jog_Fwd_Loop', 'Sprint_Loop', 'Jump_Start', 'Jump_Loop', 'Jump_Land',
  'Counter_Idle_Loop', 'Counter_Give', 'Counter_Angry', 'Counter_Show', 'Interact', 'PickUp_Table', 'Idle_Talking_Loop',
  'Idle_LookAround_Loop', 'Celebration', 'Drink', 'Sitting_Idle_Loop', 'Dance_Loop', 'Idle_Tired_Loop']);
const [, , src, dst] = process.argv;
const io = new NodeIO();
const doc = await io.read(src);
for (const a of doc.getRoot().listAnimations()) {
  if (!KEEP.has(a.getName())) { a.dispose(); continue; }
  // size: drop scale keys, finger bones and every translation except the hips (root motion stays out)
  for (const c of a.listChannels()) {
    const n = c.getTargetNode()?.getName() ?? '', path = c.getTargetPath();
    const finger = /thumb|index|middle|ring|pinky/i.test(n);
    if (path === 'scale' || finger || (path === 'translation' && !/pelvis|hips/i.test(n))) { c.getSampler()?.dispose(); c.dispose(); }
  }
}
await doc.transform(resample(), dedup(), prune(), quantize());
await io.write(dst, doc);
// second pass: reading the written file shows orphan accessors that prune left behind (14 MB → 0.7 MB)
const again = await io.read(dst);
for (const a of again.getRoot().listAccessors()) if (a.listParents().length <= 1) a.dispose();
await io.write(dst, again);
console.log('kept', doc.getRoot().listAnimations().length, 'animations');

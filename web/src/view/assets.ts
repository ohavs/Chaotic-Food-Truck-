// Model loading: every GLB once, then cheap clones fitted to real-world sizes.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';

export const MODELS = {
  // KayKit Restaurant Bits (CC0)
  bunBottom: 'kaykit/food_ingredient_bun_bottom', bunTop: 'kaykit/food_ingredient_bun_top',
  pattyRaw: 'kaykit/food_ingredient_burger_uncooked', pattyCooked: 'kaykit/food_ingredient_burger_cooked',
  pattyBurnt: 'kaykit/food_ingredient_burger_trash', cheese: 'kaykit/food_ingredient_cheese_slice',
  lettuce: 'kaykit/food_ingredient_lettuce_slice', tomato: 'kaykit/food_ingredient_tomato_slice',
  onion: 'kaykit/food_ingredient_onion_rings', burger: 'kaykit/food_burger', ketchup: 'kaykit/ketchup', mustard: 'kaykit/mustard',
  crate: 'kaykit/crate', crateBuns: 'kaykit/crate_buns', crateCheese: 'kaykit/crate_cheese', crateLettuce: 'kaykit/crate_lettuce',
  crateTomatoes: 'kaykit/crate_tomatoes', crateOnions: 'kaykit/crate_onions', cratePotatoes: 'kaykit/crate_potatoes',
  crateSteak: 'kaykit/crate_steak', fridge: 'kaykit/fridge_B', hood: 'kaykit/extractorhood', papertowel: 'kaykit/shelf_papertowel_decorated',
  jarA: 'kaykit/jar_A_medium', jarB: 'kaykit/jar_B_medium', table: 'kaykit/table_round_A', chair: 'kaykit/chair_A', pan: 'kaykit/pan_A',
  plate: 'kaykit/plate', cuttingboard: 'kaykit/cuttingboard',
  // Kenney Food Kit (CC0)
  fries: 'kenney/fries', friesEmpty: 'kenney/friesEmpty', soda: 'kenney/soda', cup: 'kenney/cup', sodaCan: 'kenney/sodaCan',
  iceCream: 'kenney/iceCream', iceCreamCone: 'kenney/iceCreamCone', kBurger: 'kenney/burger', kBurgerCheese: 'kenney/burgerCheese',
  bag: 'kenney/bag', salt: 'kenney/shakerSalt', kBacon: 'kenney/bacon', kBaconRaw: 'kenney/baconRaw', spatula: 'kenney/cookingSpatula',
  knifeBlock: 'kenney/knifeBlock', pepperMill: 'kenney/pepperMill', oilBottle: 'kenney/bottleOil',
  toasterHome: 'furniture/toaster', coffeeMachine: 'furniture/kitchenCoffeeMachine', blender: 'furniture/kitchenBlender', microwave: 'furniture/kitchenMicrowave',
  // Kenney Nature Kit + Furniture Kit (CC0): the promenade
  palmTall: 'nature/tree_palmDetailedTall', palmShort: 'nature/tree_palmDetailedShort', palmBend: 'nature/tree_palmBend',
  palmTall2: 'nature/tree_palmTall', bushLarge: 'nature/plant_bushLarge', bush: 'nature/plant_bush', bushDetailed: 'nature/plant_bushDetailed',
  flowerRed: 'nature/flower_redA', flowerYellow: 'nature/flower_yellowA', flowerPurple: 'nature/flower_purpleA',
  rockLargeA: 'nature/rock_largeA', rockLargeC: 'nature/rock_largeC', rockSmallA: 'nature/rock_smallA', rockSmallC: 'nature/rock_smallC',
  bench: 'furniture/bench', streetBin: 'furniture/trashcan', lamp: 'furniture/lampRoundFloor', picnic: 'furniture/tableCross',
} as const;

/** Quaternius characters (public/assets/chars/people): the crew + the beach crowd. */
export const PEOPLE_CUSTOMERS = ['casual_male', 'casual_female', 'casual2_male', 'casual2_female', 'casual3_male', 'casual3_female',
  'suit_male', 'casual_bald', 'worker_female', 'oldclassy_male', 'suit_female', 'oldclassy_female', 'worker_male', 'kimono_female',
  'cowboy_male', 'doctor_male_old', 'pirate_male', 'viking_male', 'ninja_male', 'wizard'];
const PEOPLE = ['chef_male', 'chef_female', ...PEOPLE_CUSTOMERS];
export type ModelName = keyof typeof MODELS;

const loaded = new Map<string, THREE.Object3D>();
const people = new Map<string, THREE.Object3D>();
let clips: THREE.AnimationClip[] = [];

export async function loadAll(onProgress: (k: number) => void) {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const names = Object.keys(MODELS) as ModelName[];
  let done = 0;
  const total = names.length + PEOPLE.length + 1;
  await Promise.all([
    ...names.map(async (n) => {
      const g = await loader.loadAsync(`./assets/${MODELS[n]}.glb`);
      g.scene.traverse((o) => { if ((o as THREE.Mesh).isMesh) { o.castShadow = true; o.receiveShadow = true; } });
      loaded.set(n, g.scene);
      onProgress(++done / total);
    }),
    ...PEOPLE.map(async (n) => {
      const g = await loader.loadAsync(`./assets/chars/people/${n}.glb`);
      people.set(n, g.scene);
      onProgress(++done / total);
    }),
    (async () => { clips = (await loader.loadAsync('./assets/chars/people/anims.glb')).animations; onProgress(++done / total); })(),
  ]);
}

export const person = (kind: string) => people.get(kind) ?? people.get('casual_male')!;
export const animClips = () => clips;

/** A clone of a model, scaled so its largest horizontal size (or height with by='y') is `size` metres, sitting on y=0, centred. */
export function model(name: ModelName, size: number, by: 'xz' | 'y' | 'x' | 'z' = 'xz'): THREE.Object3D {
  const src = loaded.get(name);
  const holder = new THREE.Group();
  if (!src) return holder;
  const m = src.clone(true);
  const box = new THREE.Box3().setFromObject(m), s = new THREE.Vector3();
  box.getSize(s);
  const ref = by === 'y' ? s.y : by === 'x' ? s.x : by === 'z' ? s.z : Math.max(s.x, s.z);
  const k = ref > 0 ? size / ref : 1;
  m.scale.setScalar(k);
  const c = new THREE.Vector3();
  box.getCenter(c);
  m.position.set(-c.x * k, -box.min.y * k, -c.z * k);
  holder.add(m);
  holder.userData.height = s.y * k;
  return holder;
}

/** Height of a fitted model (for stacking burger layers). */
export const heightOf = (o: THREE.Object3D) => (o.userData.height as number) ?? 0;

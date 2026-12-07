// Renderer, sky, sea, the beach promenade (dining lawn, festoon lights, palms, pier) and the day/night cycle.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { CUSTOMER_SPOTS, POLES } from '../data/layout';
import { TUNING } from '../data/tuning';
import { model } from './assets';
import { grassTex, pavingTex, sandTex } from './canvas';

export interface World {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  sky: THREE.Mesh; // the sky dome (r 300 round the origin; the TV's short-sighted cameras pull it in)
  update: (hour: number, dt: number) => void;
  resize: () => void;
  /** graphics level: 0 = high … 3 = lowest (pixel ratio, shadow map size / filter, shadows off) */
  setQuality: (q: number) => void;
}

export function buildWorld(container: HTMLElement): World {
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.localClippingEnabled = true; // bitten food (items.ts bitten)
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(65, 1, 0.05, 400);
  // soft studio reflections so steel, chrome, glass and plastic read as real materials
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  pmrem.dispose();
  scene.environmentIntensity = 0.45;

  // ------------------------------------------------------------ sky dome
  const skyU = { top: { value: new THREE.Color() }, bottom: { value: new THREE.Color() }, sunDir: { value: new THREE.Vector3() }, sunCol: { value: new THREE.Color() } };
  const sky = new THREE.Mesh(new THREE.SphereGeometry(300, 32, 16), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, uniforms: skyU,
    vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
    fragmentShader: `uniform vec3 top, bottom, sunDir, sunCol; varying vec3 vP;
      void main(){ float h = clamp(vP.y*1.6+0.15,0.,1.); vec3 c = mix(bottom, top, h);
        float s = max(dot(vP, normalize(sunDir)), 0.); c += sunCol * (pow(s, 600.)*2. + pow(s, 12.)*0.35);
        gl_FragColor = vec4(c,1.); }`,
  }));
  scene.add(sky);
  // stars
  const starG = new THREE.BufferGeometry(), sp: number[] = [];
  for (let i = 0; i < 600; i++) { const v = new THREE.Vector3().randomDirection(); if (v.y < 0.05) v.y = -v.y + 0.05; v.multiplyScalar(280); sp.push(v.x, v.y, v.z); }
  starG.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3));
  const stars = new THREE.Points(starG, new THREE.PointsMaterial({ color: '#ffffff', size: 1.4, sizeAttenuation: false, transparent: true, opacity: 0 }));
  scene.add(stars);

  // ------------------------------------------------------------ lights
  const hemi = new THREE.HemisphereLight('#bfe3ff', '#d6c29a', 1.2);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight('#fff1d6', 2.4);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  const sc = sun.shadow.camera as THREE.OrthographicCamera;
  sc.left = -18; sc.right = 18; sc.top = 18; sc.bottom = -18; sc.near = 1; sc.far = 120;
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.02;
  scene.add(sun, sun.target);

  // ------------------------------------------------------------ ground
  const ground = new THREE.Group();
  scene.add(ground);
  const plane = (w: number, d: number, m: THREE.Material, x: number, z: number, y = 0) => {
    const p = new THREE.Mesh(new THREE.PlaneGeometry(w, d), m);
    p.rotation.x = -Math.PI / 2; p.position.set(x, y, z); p.receiveShadow = true; ground.add(p); return p;
  };
  plane(60, 26, new THREE.MeshStandardMaterial({ map: pavingTex([10, 5]), roughness: 0.9 }), 0, 4); // promenade z -9..17
  plane(60, 30, new THREE.MeshStandardMaterial({ map: grassTex([12, 6]), roughness: 1 }), 0, -24, -0.01); // behind the truck
  plane(200, 30, new THREE.MeshStandardMaterial({ map: sandTex([30, 5]), roughness: 1 }), 0, 32, -0.05); // beach
  // dining lawns
  plane(9, 6, new THREE.MeshStandardMaterial({ map: grassTex([3, 2]), roughness: 1 }), 8, 8, 0.01);
  plane(8, 5, new THREE.MeshStandardMaterial({ map: grassTex([3, 2]), roughness: 1 }), -8.5, 8, 0.01);
  // low sea wall between promenade and beach
  const wallM = new THREE.MeshStandardMaterial({ color: '#e8dcc4', roughness: 0.9 });
  for (const x of [-20, 20]) { const w = new THREE.Mesh(new THREE.BoxGeometry(18, 0.5, 0.5), wallM); w.position.set(x * 0.72, 0.25, 17.2); w.castShadow = w.receiveShadow = true; ground.add(w); }

  // sea (gentle vertex waves)
  const seaU = { t: { value: 0 }, col: { value: new THREE.Color('#2c9fc9') }, deep: { value: new THREE.Color('#14607f') } };
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(400, 200, 120, 60), new THREE.ShaderMaterial({
    uniforms: seaU, transparent: false,
    vertexShader: `uniform float t; varying float vH; varying vec2 vW;
      void main(){ vec3 p = position; float h = sin(p.x*0.18 + t*0.9)*0.12 + sin(p.y*0.25 - t*1.3)*0.1; p.z += h; vH = h; vW = p.xy;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p,1.); }`,
    fragmentShader: `uniform vec3 col, deep; varying float vH; varying vec2 vW;
      void main(){ float k = clamp(-vW.y/100.+0.5,0.,1.); vec3 c = mix(col, deep, k) + vH*0.6; gl_FragColor = vec4(c,1.); }`,
  }));
  sea.rotation.x = -Math.PI / 2; sea.position.set(0, -0.35, 145);
  scene.add(sea);
  const foam = new THREE.Mesh(new THREE.PlaneGeometry(200, 1.2), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.6 }));
  foam.rotation.x = -Math.PI / 2; foam.position.set(0, -0.02, 45.4); scene.add(foam);

  // pier
  const woodM = new THREE.MeshStandardMaterial({ color: '#9a6a3e', roughness: 0.9 });
  const pier = new THREE.Mesh(new THREE.BoxGeometry(3, 0.2, 40), woodM);
  pier.position.set(14, 0.3, 50); pier.castShadow = pier.receiveShadow = true; scene.add(pier);
  for (let z = 32; z < 70; z += 4) for (const x of [12.7, 15.3]) { const post = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 2, 8), woodM); post.position.set(x, -0.3, z); scene.add(post); }

  // palms
  const trunkM = new THREE.MeshStandardMaterial({ color: '#8a6440', roughness: 1 }), leafM = new THREE.MeshStandardMaterial({ color: '#3d9a3a', roughness: 0.8, side: THREE.DoubleSide });
  const palm = (x: number, z: number, h: number) => {
    const p = new THREE.Group();
    const lean = (Math.random() - 0.5) * 0.25;
    for (let i = 0; i < 7; i++) {
      const seg = new THREE.Mesh(new THREE.CylinderGeometry(0.16 - i * 0.012, 0.19 - i * 0.012, h / 7, 8), trunkM);
      seg.position.set(lean * i * h / 7, (i + 0.5) * h / 7, 0); seg.castShadow = true; p.add(seg);
    }
    for (let k = 0; k < 7; k++) {
      const leaf = new THREE.Mesh(new THREE.PlaneGeometry(0.55, 2.4, 1, 4), leafM);
      const pos = leaf.geometry.attributes.position as THREE.BufferAttribute;
      for (let v = 0; v < pos.count; v++) { const y = pos.getY(v); pos.setZ(v, -((y + 1.2) ** 2) * 0.18); }
      leaf.geometry.translate(0, 1.2, 0);
      leaf.position.set(lean * h, h, 0);
      leaf.rotation.set(-1.05, (k / 7) * Math.PI * 2, 0, 'YXZ');
      leaf.castShadow = true;
      p.add(leaf);
    }
    p.position.set(x, 0, z);
    scene.add(p);
  };
  [[-13, 16], [-6, 16.5], [5, 16.5], [12, 16], [19, 15.5], [-19, 15], [-15, -5], [15, -6], [9, -4], [-14.6, -7.2]].forEach(([x, z]) => palm(x, z, 4 + Math.random() * 1.6));

  // tables + chairs on the dining lawns (where served customers eat)
  for (const t of CUSTOMER_SPOTS.tables) {
    const tb = model('table', 1.0); tb.position.set(t.x, 0, t.z - 0.75); scene.add(tb);
    const ch = model('chair', 0.55); ch.position.set(t.x, 0, t.z); ch.rotation.y = Math.PI; scene.add(ch);
    const ch2 = model('chair', 0.55); ch2.position.set(t.x, 0, t.z - 1.5); scene.add(ch2);
  }

  // festoon lights over the lawns + lamp posts
  const bulbs: THREE.MeshStandardMaterial[] = [];
  const bulbM = new THREE.MeshStandardMaterial({ color: '#fff3c4', emissive: '#ffcc66', emissiveIntensity: 0 });
  bulbs.push(bulbM);
  const poleM = new THREE.MeshStandardMaterial({ color: '#3a3a40', roughness: 0.6 });
  const poles = POLES;
  const lamps: THREE.PointLight[] = [];
  poles.forEach(([x, z]) => { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 3.4, 8), poleM); p.position.set(x, 1.7, z); p.castShadow = true; scene.add(p); });
  const string = (a: number[], b: number[]) => {
    const n = 14, pts: THREE.Vector3[] = [];
    for (let i = 0; i <= n; i++) { const k = i / n; pts.push(new THREE.Vector3(a[0] + (b[0] - a[0]) * k, 3.3 - Math.sin(k * Math.PI) * 0.6, a[1] + (b[1] - a[1]) * k)); }
    scene.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: '#222' })));
    pts.forEach((p, i) => { if (i % 1 === 0) { const s = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6), bulbM); s.position.copy(p).y -= 0.06; scene.add(s); } });
  };
  for (let i = 0; i < 4; i++) { string(poles[i], poles[(i + 1) % 4]); string(poles[4 + i], poles[4 + (i + 1) % 4]); }
  string(poles[0], poles[2]); string(poles[4], poles[6]);
  for (const [x, z] of [[8, 7.7], [-8.5, 8]]) { const l = new THREE.PointLight('#ffcf80', 0, 14, 1.6); l.position.set(x, 3, z); scene.add(l); lamps.push(l); }
  // street lamps along the promenade
  for (const x of [-16, -4, 4, 16]) {
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.1, 4, 8), poleM); p.position.set(x, 2, 13.5); p.castShadow = true; scene.add(p);
    const h = new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 8), bulbM); h.position.set(x, 4.1, 13.5); scene.add(h);
    const l = new THREE.PointLight('#ffd9a0', 0, 12, 1.6); l.position.set(x, 3.9, 13.5); scene.add(l); lamps.push(l);
  }

  // surf club hut + ice cream kiosk (decor)
  const hut = (x: number, z: number, c: string, label: string) => {
    const gp = new THREE.Group();
    const b = new THREE.Mesh(new THREE.BoxGeometry(3, 2.4, 2.4), new THREE.MeshStandardMaterial({ color: c, roughness: 0.8 }));
    b.position.y = 1.2; b.castShadow = b.receiveShadow = true; gp.add(b);
    const r = new THREE.Mesh(new THREE.ConeGeometry(2.4, 1.1, 4), new THREE.MeshStandardMaterial({ color: '#d8b06a', roughness: 1 }));
    r.position.y = 2.95; r.rotation.y = Math.PI / 4; r.castShadow = true; gp.add(r);
    gp.position.set(x, 0, z); gp.userData.label = label;
    scene.add(gp);
  };
  hut(-18, 2, '#4fb3e8', 'surf');
  hut(18, 2, '#ff9ad5', 'icecream');

  // ------------------------------------------------------------ day / night
  const C = (h: string) => new THREE.Color(h);
  // a full 24 h cycle (morning / evening / 24 h shifts): night → dawn → day → sunset → night
  const keys: { h: number; top: THREE.Color; bottom: THREE.Color; sun: THREE.Color; hemi: number; sunI: number }[] = [
    { h: -1, top: C('#070b22'), bottom: C('#151a38'), sun: C('#8090ff'), hemi: 0.4, sunI: 0.3 },
    { h: 4.8, top: C('#0a1030'), bottom: C('#22264a'), sun: C('#8090ff'), hemi: 0.42, sunI: 0.35 },
    { h: 5.8, top: C('#3b3f86'), bottom: C('#ff9f87'), sun: C('#ff9a6a'), hemi: 0.6, sunI: 0.8 },
    { h: 7, top: C('#6aa6f0'), bottom: C('#ffe2bf'), sun: C('#ffd9a8'), hemi: 0.95, sunI: 1.8 },
    { h: 9.5, top: C('#4aa3ff'), bottom: C('#cfeaff'), sun: C('#fff1d6'), hemi: 1.2, sunI: 2.4 },
    { h: 15, top: C('#4aa3ff'), bottom: C('#cfeaff'), sun: C('#fff1d6'), hemi: 1.2, sunI: 2.4 },
    { h: 18, top: C('#5b8ee8'), bottom: C('#ffd6a0'), sun: C('#ffcf8a'), hemi: 1.0, sunI: 2.0 },
    { h: 19.2, top: C('#3a4fa8'), bottom: C('#ff8a5c'), sun: C('#ff8040'), hemi: 0.65, sunI: 1.0 },
    { h: 20, top: C('#1c2457'), bottom: C('#7a4a7a'), sun: C('#a06080'), hemi: 0.35, sunI: 0.15 },
    { h: 21, top: C('#0a1030'), bottom: C('#22264a'), sun: C('#8090ff'), hemi: 0.42, sunI: 0.35 },
    { h: 25, top: C('#070b22'), bottom: C('#151a38'), sun: C('#8090ff'), hemi: 0.4, sunI: 0.3 },
  ];
  let seaT = 0;
  const update = (hourIn: number, dt: number) => {
    const hour = ((hourIn % 24) + 24) % 24;
    let i = 0;
    while (i < keys.length - 2 && hour > keys[i + 1].h) i++;
    const a = keys[i], b = keys[i + 1], k = THREE.MathUtils.clamp((hour - a.h) / (b.h - a.h), 0, 1);
    skyU.top.value.copy(a.top).lerp(b.top, k);
    skyU.bottom.value.copy(a.bottom).lerp(b.bottom, k);
    skyU.sunCol.value.copy(a.sun).lerp(b.sun, k);
    hemi.intensity = THREE.MathUtils.lerp(a.hemi, b.hemi, k);
    hemi.color.copy(skyU.top.value).lerp(C('#ffffff'), 0.5);
    sun.intensity = THREE.MathUtils.lerp(a.sunI, b.sunI, k);
    sun.color.copy(skyU.sunCol.value);
    // the sun rises in the east (+x), crosses over the sea and sets into it in the south-west;
    // at night the "sun" light is the moon high in the north-east
    const up = hour > 5.8 && hour < 19.6, t = THREE.MathUtils.clamp((hour - 5.8) / (19.6 - 5.8), 0, 1);
    const dir = up ? new THREE.Vector3(Math.cos(t * Math.PI) * 0.9, Math.sin(t * Math.PI) * 0.9 + 0.08, 0.5 + t * 0.4)
      : new THREE.Vector3(0.4, 0.8, -0.4);
    skyU.sunDir.value.copy(dir).normalize();
    sun.position.copy(dir).normalize().multiplyScalar(60);
    sun.target.position.set(0, 0, 3);
    const night = Math.max(THREE.MathUtils.clamp((hour - TUNING.sunset) / 0.6, 0, 1), THREE.MathUtils.clamp((6.2 - hour) / 0.6, 0, 1));
    bulbM.emissiveIntensity = night * 2.2;
    for (const l of lamps) l.intensity = night * 14;
    (stars.material as THREE.PointsMaterial).opacity = Math.max(THREE.MathUtils.clamp((hour - 19.8) / 1, 0, 1), THREE.MathUtils.clamp((5.4 - hour) / 0.8, 0, 1));
    scene.fog = null;
    renderer.toneMappingExposure = 1.05 + night * 0.25;
    scene.environmentIntensity = 0.45 - night * 0.25;
    seaT += dt; seaU.t.value = seaT;
    seaU.col.value.set(night > 0.5 ? '#123a5a' : '#2c9fc9').lerp(C('#2c9fc9'), 1 - night);
  };

  const resize = () => {
    const w = container.clientWidth, h = container.clientHeight;
    renderer.setSize(w, h);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  };
  window.addEventListener('resize', resize);
  resize();
  let quality = -1;
  const setQuality = (q: number) => {
    q = Math.max(0, Math.min(3, Math.round(q)));
    if (q === quality) return;
    const shadowsWere = renderer.shadowMap.enabled, typeWas = renderer.shadowMap.type;
    quality = q;
    const dpr = window.devicePixelRatio || 1;
    renderer.setPixelRatio(q === 0 ? Math.min(2, dpr) : q === 1 ? Math.min(1.5, dpr) : 1);
    renderer.shadowMap.enabled = q < 3;
    renderer.shadowMap.type = q < 2 ? THREE.PCFSoftShadowMap : THREE.PCFShadowMap;
    const size = q < 2 ? 2048 : 1024;
    if (sun.shadow.mapSize.x !== size) {
      sun.shadow.mapSize.set(size, size);
      sun.shadow.map?.dispose(); sun.shadow.map = null; // rebuilt at the new size on the next render
    }
    if (shadowsWere !== renderer.shadowMap.enabled || typeWas !== renderer.shadowMap.type) {
      scene.traverse((o) => { // shader programs depend on the shadow settings
        const m = (o as THREE.Mesh).material as THREE.Material | THREE.Material[] | undefined;
        if (m) (Array.isArray(m) ? m : [m]).forEach((x) => { x.needsUpdate = true; });
      });
    }
    resize();
  };
  return { renderer, scene, camera, sky, update, resize, setQuality };
}

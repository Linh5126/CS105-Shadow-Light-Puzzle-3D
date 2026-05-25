import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { TransformControls } from 'three/addons/controls/TransformControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

// Final integrated build: 10-level light puzzle with basic 3D shapes used directly in gameplay, texture mapping, and two sample GLB models.

const DEG = Math.PI / 180;
const ROOM = { w: 34, d: 22, h: 7 };
const $ = (id) => document.getElementById(id);

const els = {
  canvas: $('webgl'), loading: $('loading'), toast: $('toast'),
  levelSelect: $('levelSelect'), prevLevel: $('prevLevel'), nextLevel: $('nextLevel'), resetLevel: $('resetLevel'), autoSolve: $('autoSolve'),
  cameraMode: $('cameraMode'), autoTour: $('autoTour'), toggleNight: $('toggleNight'), toggleWeather: $('toggleWeather'),
  fovRange: $('fovRange'), fovText: $('fovText'), powerRange: $('powerRange'), powerText: $('powerText'),
  modeTranslate: $('modeTranslate'), modeRotate: $('modeRotate'), modeScale: $('modeScale'),
  rotLeft: $('rotLeft'), rotRight: $('rotRight'), focusSelected: $('focusSelected'), modelInput: $('modelInput'), loadRobotSample: $('loadRobotSample'), loadCrystalSample: $('loadCrystalSample'),
  textureInput: $('textureInput'), sampleTextureSelect: $('sampleTextureSelect'), applySampleTexture: $('applySampleTexture'), clearTexture: $('clearTexture'), galleryStatus: $('galleryStatus'),
  levelTitle: $('levelTitle'), levelDescription: $('levelDescription'), objectiveList: $('objectiveList'), objectInfo: $('objectInfo'),
  minimap: $('minimap'), fpsText: $('fpsText'), modeText: $('modeText'), weatherText: $('weatherText'), selectedText: $('selectedText'), doorText: $('doorText'), targetsText: $('targetsText')
};

const state = {
  levelIndex: 0,
  selected: null,
  transformMode: 'translate',
  walkMode: false,
  autoTour: false,
  night: false,
  weather: 'Clear',
  power: 1,
  solved: false,
  autoAdvanceTimeout: null,
  lastToast: 0,
  frameCount: 0,
  fpsTimer: 0,
  fps: 0,
  time: 0,
  keys: new Set(),
  pointerDownOnUI: false
};

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x08111f);
scene.fog = new THREE.Fog(0x08111f, 30, 88);

const renderer = new THREE.WebGLRenderer({ canvas: els.canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.08;

const camera = new THREE.PerspectiveCamera(58, window.innerWidth / window.innerHeight, 0.1, 900);
camera.position.set(17, 14, 22);
camera.lookAt(0, 1.5, 0);

const orbit = new OrbitControls(camera, renderer.domElement);
orbit.enableDamping = true;
orbit.dampingFactor = 0.06;
orbit.target.set(0, 1.6, 0);
orbit.maxPolarAngle = Math.PI * 0.48;
orbit.minDistance = 5;
orbit.maxDistance = 65;

const transform = new TransformControls(camera, renderer.domElement);
transform.setMode('translate');
transform.addEventListener('dragging-changed', (e) => { orbit.enabled = !e.value && !state.walkMode; });
transform.addEventListener('objectChange', () => { enforceTransformRules(); renderLaser(true); updateObjectInfo(state.selected); });
scene.add(transform);

const root = new THREE.Group();
const levelGroup = new THREE.Group();
const laserGroup = new THREE.Group();
const particleGroup = new THREE.Group();
const labelGroup = new THREE.Group();
scene.add(root, levelGroup, laserGroup, particleGroup, labelGroup);

const raycaster = new THREE.Raycaster();
raycaster.camera = camera; // Three.Sprite needs Raycaster.camera when labels/sprites exist in raycast trees.
const mouse = new THREE.Vector2();
const tmpV = new THREE.Vector3();
const tmpQ = new THREE.Quaternion();
const loader = new GLTFLoader();
const textureLoader = new THREE.TextureLoader();
const clock = new THREE.Clock();

const materials = createMaterials();
let ambient, sunLight, moonLight, spotA, spotB;
let roomMeshes = [];
let selectable = [];
let mirrors = [];
let blockers = [];
let targets = [];
let sources = [];
let doors = [];
let animated = [];
let rainDrops = [];
let currentSegments = [];
let requirementShapes = [];
let galleryTaskState = null;

const levels = [
  {
    name: '01 - Gương đầu tiên',
    desc: 'Xoay gương để phản xạ tia laser vào lõi cảm biến và mở cửa phòng thí nghiệm.',
    theme: 'cyan', source: { p: [-13, 1.45, -6], a: 0 }, route: ['S','M1','T1'],
    mirrors: [{ id: 'M1', p: [-3, 1.45, -6], r: 25 }],
    blockers: [{ id: 'CRATE-A', p: [4.5, 1.0, -1.7], s: [2.4, 2, 1.2], movable: true }],
    targets: [{ id: 'T1', p: [-3, 1.45, 5.4] }],
    door: { p: [-3, 1.8, 10.2], r: 0 }, camera: [16, 11, 22]
  },
  {
    name: '02 - Dịch chuyển vật cản',
    desc: 'Khối chắn sáng nằm trên đường đi của laser. Dùng tịnh tiến để kéo nó ra khỏi trục sáng.',
    theme: 'amber', source: { p: [-13.5, 1.45, 0], a: 0 }, route: ['S','T1'],
    mirrors: [], blockers: [{ id: 'Hộp chắn sáng', shape: 'box', p: [-1.2, 1.0, 0], s: [2.6, 2.2, 2.2], movable: true, solutionP: [-1.2, 1.0, 3.4] }],
    targets: [{ id: 'T1', p: [12.5, 1.45, 0] }], door: { p: [15.9, 1.8, 0], r: 90 }, camera: [17, 12, 18]
  },
  {
    name: '03 - Hai lần phản xạ',
    desc: 'Dùng hai gương liên tiếp để bẻ tia laser qua góc chữ L và đánh thức cảm biến.',
    theme: 'blue', source: { p: [-13, 1.45, -7.2], a: 0 }, route: ['S','M1','M2','T1'],
    mirrors: [{ id: 'M1', p: [-4, 1.45, -7.2], r: 20 }, { id: 'M2', p: [-4, 1.45, 4.5], r: 70 }],
    blockers: [{ id: 'Trụ chắn sáng', shape: 'cylinder', p: [3.8, 1.25, -1.5], s: [2, 2.5, 2], movable: false }], targets: [{ id: 'T1', p: [11.5, 1.45, 4.5] }],
    door: { p: [15.9, 1.8, 4.5], r: 90 }, camera: [15, 12, 20]
  },
  {
    name: '04 - Bóng đổ bảo vệ',
    desc: 'Tường cố định chặn đường thẳng nên phải dùng thêm gương phụ để bẻ tia đi vòng qua vùng tối rồi chiếu vào cảm biến.',
    theme: 'violet', source: { p: [-13.5, 1.45, -5.5], a: 12 }, route: ['S','M1','M2','T1'],
    mirrors: [{ id: 'M1', p: [-5.0, 1.45, -7.5], r: -15 }, { id: 'M2', p: [6.0, 1.45, -7.5], r: 40 }],
    blockers: [{ id: 'Tường hộp cố định', shape: 'box', p: [2.5, 1.25, -1.8], s: [1.1, 2.6, 8], movable: false }, { id: 'Cầu chắn sáng', shape: 'sphere', p: [6.4, 1, 2.3], s: [2.3, 2.3, 2.3], movable: true, solutionP: [6.4, 1, 4.5] }],
    targets: [{ id: 'T1', p: [12, 1.45, -2.0] }], door: { p: [15.9, 1.8, -2], r: 90 }, camera: [18, 13, 22]
  },
  {
    name: '05 - Hai cảm biến đồng thời',
    desc: 'Một tia sáng đi qua hai lõi năng lượng. Ngoài hộp tịnh tiến còn có cổng khẩu độ màu tím: dùng phép tỉ lệ để thu hẹp nó và mở đường laser.',
    theme: 'green', source: { p: [-13.2, 1.45, 5.5], a: 0 }, route: ['S','M1','T2'],
    mirrors: [{ id: 'M1', p: [-4, 1.45, 5.5], r: 30 }], blockers: [{ id: 'Hộp panel dịch chuyển', shape: 'box', p: [2.8, 1.1, 1.6], s: [2, 2.2, 1], movable: true, solutionP: [2.8,1.1,3.4] }, { id: 'SCALE GATE', p: [5.0, 1.2, 0.0], s: [0.8, 2.4, 3.3], scalable: true, scaleAxis: 'z', solutionScale: [1, 1, 0.25] }],
    targets: [{ id: 'T1', p: [3.2, 1.45, 0.0] }, { id: 'T2', p: [10.2, 1.45, -5.5] }], door: { p: [15.9, 1.8, -5.5], r: 90 }, camera: [17, 13, 21]
  },
  {
    name: '06 - Nguồn sáng xoay',
    desc: 'Nguồn laser cũng là một đối tượng có thể quay. Chọn emitter, quay đúng hướng rồi tinh chỉnh gương.',
    theme: 'red', source: { p: [-12.5, 1.45, -3.0], a: 22, rotatable: true }, route: ['S','M1','M2','T1'],
    mirrors: [{ id: 'M1', p: [-5, 1.45, -2.0], r: -10 }, { id: 'M2', p: [3.2, 1.45, 5.2], r: 105 }],
    blockers: [{ id: 'Nón chắn tia', shape: 'cone', p: [3, 1.3, 0.8], s: [1.8, 2.6, 1.8], movable: false }], targets: [{ id: 'T1', p: [12, 1.45, 1.5] }],
    door: { p: [15.9, 1.8, 1.5], r: 90 }, camera: [15, 13, 22]
  },
  {
    name: '07 - Mê cung laser',
    desc: 'Nhiều khối chắn tạo thành mê cung. Laser cần đi theo hành lang phản xạ để tới lõi cuối.',
    theme: 'teal', source: { p: [-14, 1.45, -8], a: 0 }, route: ['S','M1','M2','M3','T1'],
    mirrors: [{ id: 'M1', p: [-6, 1.45, -8], r: 20 }, { id: 'M2', p: [-6, 1.45, 3], r: 60 }, { id: 'M3', p: [7.5, 1.45, 3], r: 70 }],
    blockers: [{ id: 'Tường mê cung 1', shape: 'box', p: [-1, 1.4, -2.5], s: [1.0, 2.8, 9] }, { id: 'Tường mê cung 2', shape: 'box', p: [4, 1.4, 6.5], s: [10, 2.8, 1] }, { id: 'Bánh xe chắn sáng', shape: 'wheel', p: [8.2, 1.15, -1.6], s: [2.2, 2.2, .55], movable: true, solutionP: [10.4, 1.15, -6.5] }],
    targets: [{ id: 'T1', p: [12, 1.45, -3.5] }], door: { p: [15.9, 1.8, -3.5], r: 90 }, camera: [18, 15, 22]
  },
  {
    name: '08 - Cửa năng lượng kép',
    desc: 'Hai cảm biến nằm trên đường laser cuối. Một gương trung tâm và một gương phụ phải được căn chỉnh chính xác.',
    theme: 'pink', source: { p: [-13.5, 1.45, 0], a: 0 }, route: ['S','M1','M2','T2'],
    mirrors: [{ id: 'M1', p: [-4, 1.45, 0], r: 0 }, { id: 'M2', p: [3.5, 1.45, 6.5], r: 0 }],
    blockers: [{ id: 'Trụ lõi năng lượng', shape: 'cylinder', p: [3.5, 1.2, 0], s: [1.4, 2.4, 4.2], movable: false }],
    targets: [{ id: 'T1', p: [7.5, 1.45, 3.4] }, { id: 'T2', p: [12.5, 1.45, -0.5] }], door: { p: [15.9, 1.8, -0.5], r: 90 }, camera: [18, 14, 22]
  },
  {
    name: '09 - Phòng tối và đèn spotlight',
    desc: 'Trong chế độ đêm, dùng ánh sáng định hướng và gương để tìm target ẩn sau cột.',
    theme: 'midnight', startNight: true, source: { p: [-12.8, 1.45, 6.2], a: 0 }, route: ['S','M1','M2','T1'],
    mirrors: [{ id: 'M1', p: [-4, 1.45, 6.2], r: 40 }, { id: 'M2', p: [4, 1.45, 0.3], r: -20 }],
    blockers: [{ id: 'Trụ cao che target', shape: 'cylinder', p: [6.4, 1.9, 3.0], s: [2.2, 3.8, 2.2] }, { id: 'Ấm trà tán xạ', shape: 'teapot', p: [9.6, 1.0, -3.0], s: [2.0, 2.0, 2.0], movable: true, solutionP: [9.6, 1.0, -5.8] }],
    targets: [{ id: 'T1', p: [12.5, 1.45, -2.3] }], door: { p: [15.9, 1.8, -2.3], r: 90 }, camera: [16, 13, 22]
  },
  {
    name: '10 - Master Chamber',
    desc: 'Màn tổng hợp: nguồn sáng, bốn gương, nhiều vật cản và ba cảm biến. Đây là màn demo cuối cùng để thuyết trình.',
    theme: 'gold', source: { p: [-14, 1.45, -7.6], a: 0, rotatable: true }, route: ['S','M1','M2','M3','M4','T3'],
    mirrors: [{ id: 'M1', p: [-6, 1.45, -7.6], r: 10 }, { id: 'M2', p: [-6, 1.45, 6.0], r: 100 }, { id: 'M3', p: [2.5, 1.45, 6.0], r: 10 }, { id: 'M4', p: [8.5, 1.45, 1.0], r: 90 }],
    blockers: [{ id: 'BARRIER-1', p: [0, 1.45, -2.2], s: [1.0, 2.9, 8.5] }, { id: 'BARRIER-2', p: [5, 1.45, -7.5], s: [8.0, 2.9, 1.0] }, { id: 'Bánh xe khóa cuối', shape: 'wheel', p: [6.5, 1.1, 4.6], s: [2.3, 2.3, .65], movable: true, solutionP: [6.5, 1.1, 6.9] }],
    targets: [{ id: 'T1', p: [0, 1.45, 6.0] }, { id: 'T2', p: [10, 1.45, -1.2] }, { id: 'T3', p: [12.5, 1.45, -4.8] }],
    door: { p: [15.9, 1.8, -4.8], r: 90 }, camera: [20, 16, 24]
  }
];

function createMaterials() {
  const gridTex = makeGridTexture('#182b3c', '#294862', '#6ddfff');
  gridTex.wrapS = gridTex.wrapT = THREE.RepeatWrapping;
  gridTex.repeat.set(8, 6);
  const wallTex = makePanelTexture('#10233a', '#1a3a5c', '#5edcff');
  wallTex.wrapS = wallTex.wrapT = THREE.RepeatWrapping;
  wallTex.repeat.set(5, 2);
  return {
    floor: new THREE.MeshStandardMaterial({ color: 0x162c3e, map: gridTex, roughness: 0.82, metalness: 0.06 }),
    wall: new THREE.MeshStandardMaterial({ color: 0x16314f, map: wallTex, roughness: 0.58, metalness: 0.08 }),
    trim: new THREE.MeshStandardMaterial({ color: 0x0a1828, roughness: 0.45, metalness: 0.55 }),
    mirror: new THREE.MeshPhysicalMaterial({ color: 0xa6f6ff, metalness: 0.94, roughness: 0.06, envMapIntensity: 1, clearcoat: 1, clearcoatRoughness: 0.04 }),
    mirrorFrame: new THREE.MeshStandardMaterial({ color: 0x102137, metalness: 0.7, roughness: 0.25 }),
    blocker: new THREE.MeshStandardMaterial({ color: 0x4c5a70, roughness: 0.72, metalness: 0.2 }),
    blockerMovable: new THREE.MeshStandardMaterial({ color: 0x705a41, roughness: 0.68, metalness: 0.18 }),
    targetIdle: new THREE.MeshStandardMaterial({ color: 0x273247, emissive: 0x071019, emissiveIntensity: 0.3, roughness: 0.45, metalness: 0.25 }),
    targetGlow: new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0x5effad, emissiveIntensity: 2.5, roughness: 0.2, metalness: 0.2 }),
    laser: new THREE.MeshBasicMaterial({ color: 0x78f6ff, transparent: true, opacity: 0.92, blending: THREE.AdditiveBlending, depthWrite: false }),
    laserGlow: new THREE.MeshBasicMaterial({ color: 0x78f6ff, transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false }),
    glass: new THREE.MeshPhysicalMaterial({ color: 0x75e7ff, transparent: true, opacity: 0.25, roughness: 0.05, metalness: 0.05, transmission: 0.2, thickness: 0.6 }),
    black: new THREE.MeshStandardMaterial({ color: 0x050912, roughness: 0.6, metalness: 0.3 }),
    gold: new THREE.MeshStandardMaterial({ color: 0xffc859, roughness: 0.35, metalness: 0.72 }),
    greenGlow: new THREE.MeshBasicMaterial({ color: 0x5effad, transparent: true, opacity: 0.7, blending: THREE.AdditiveBlending }),
    redGlow: new THREE.MeshBasicMaterial({ color: 0xff657f, transparent: true, opacity: 0.65, blending: THREE.AdditiveBlending })
  };
}

function makeGridTexture(bg, line, glow) {
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const ctx = c.getContext('2d');
  ctx.fillStyle = bg; ctx.fillRect(0,0,512,512);
  ctx.strokeStyle = line; ctx.lineWidth = 2;
  for (let i=0; i<=512; i+=64) { ctx.beginPath(); ctx.moveTo(i,0); ctx.lineTo(i,512); ctx.stroke(); ctx.beginPath(); ctx.moveTo(0,i); ctx.lineTo(512,i); ctx.stroke(); }
  ctx.strokeStyle = glow; ctx.globalAlpha = .45; ctx.lineWidth = 4; ctx.strokeRect(4,4,504,504);
  ctx.globalAlpha = 1;
  return new THREE.CanvasTexture(c);
}

function makePanelTexture(bg, line, glow) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 256;
  const ctx = c.getContext('2d');
  const grd = ctx.createLinearGradient(0,0,512,256); grd.addColorStop(0,bg); grd.addColorStop(1,'#07111f'); ctx.fillStyle = grd; ctx.fillRect(0,0,512,256);
  ctx.strokeStyle = line; ctx.lineWidth = 3;
  for (let x=0; x<512; x+=128) { ctx.strokeRect(x+10,20,108,78); ctx.strokeRect(x+40,120,96,86); }
  ctx.strokeStyle = glow; ctx.globalAlpha=.38; ctx.beginPath(); ctx.moveTo(0,220); ctx.lineTo(512,220); ctx.stroke();
  return new THREE.CanvasTexture(c);
}

function makeTextSprite(text, opts = {}) {
  const fontSize = opts.size || 54;
  const pad = 22;
  const c = document.createElement('canvas');
  const ctx = c.getContext('2d');
  ctx.font = `900 ${fontSize}px Arial`;
  const w = Math.ceil(ctx.measureText(text).width + pad * 2);
  c.width = Math.max(256, Math.ceil(w / 2) * 2); c.height = 96;
  ctx.font = `900 ${fontSize}px Arial`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = opts.bg || 'rgba(5, 13, 24, 0.72)';
  roundRect(ctx, 8, 12, c.width-16, c.height-24, 16); ctx.fill();
  ctx.strokeStyle = opts.border || 'rgba(117,231,255,.55)'; ctx.lineWidth = 3; roundRect(ctx, 8, 12, c.width-16, c.height-24, 16); ctx.stroke();
  ctx.fillStyle = opts.color || '#eaf9ff'; ctx.fillText(text, c.width/2, c.height/2+2);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false });
  const sp = new THREE.Sprite(mat);
  sp.scale.set((c.width / c.height) * (opts.scale || 1.2), opts.scale || 1.2, 1);
  sp.userData.isLabel = true;
  return sp;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath(); ctx.moveTo(x+r, y); ctx.arcTo(x+w, y, x+w, y+h, r); ctx.arcTo(x+w, y+h, x, y+h, r); ctx.arcTo(x, y+h, x, y, r); ctx.arcTo(x, y, x+w, y, r); ctx.closePath();
}

function init() {
  setupLights();
  createRoom();
  createDecor();
  createRain();
  setupUI();
  loadLevel(0);
  resize();
  window.addEventListener('resize', resize);
  window.addEventListener('pointerdown', onPointerDown, true);
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', (e) => state.keys.delete(e.code));
  renderLaser(true);
  requestAnimationFrame(animate);
  setTimeout(() => els.loading.classList.add('hidden'), 550);
}

function setupLights() {
  ambient = new THREE.HemisphereLight(0x9bdcff, 0x102317, 1.8);
  scene.add(ambient);
  sunLight = new THREE.DirectionalLight(0xffffff, 3.4);
  sunLight.position.set(-10, 20, 13);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.set(2048, 2048);
  sunLight.shadow.camera.left = -30; sunLight.shadow.camera.right = 30; sunLight.shadow.camera.top = 25; sunLight.shadow.camera.bottom = -25; sunLight.shadow.camera.near = 0.5; sunLight.shadow.camera.far = 70;
  scene.add(sunLight);
  moonLight = new THREE.DirectionalLight(0x80a6ff, 0);
  moonLight.position.set(12, 18, -10); moonLight.castShadow = true; scene.add(moonLight);
  spotA = new THREE.SpotLight(0x75e7ff, 120, 40, 0.55, 0.6, 1.3); spotA.position.set(-12, 7, -8); spotA.castShadow = true; scene.add(spotA);
  spotB = new THREE.SpotLight(0xffdc6d, 80, 38, 0.45, 0.7, 1.2); spotB.position.set(12, 7, 8); spotB.castShadow = true; scene.add(spotB);
}

function createRoom() {
  const floor = new THREE.Mesh(new THREE.BoxGeometry(ROOM.w, .22, ROOM.d), materials.floor);
  floor.position.y = -0.12; floor.receiveShadow = true; floor.name = 'Sàn phòng thí nghiệm';
  root.add(floor); roomMeshes.push(floor);
  const back = wallMesh(ROOM.w, ROOM.h, .38, 0, ROOM.h/2, -ROOM.d/2);
  const front = wallMesh(ROOM.w, ROOM.h, .38, 0, ROOM.h/2, ROOM.d/2); front.visible = false;
  const left = wallMesh(.38, ROOM.h, ROOM.d, -ROOM.w/2, ROOM.h/2, 0);
  const right = wallMesh(.38, ROOM.h, ROOM.d, ROOM.w/2, ROOM.h/2, 0);
  root.add(back, left, right); roomMeshes.push(back, left, right);
  addNeonStrip(0, 3.8, -ROOM.d/2 + .25, ROOM.w - 2, 0, 0);
  addNeonStrip(-ROOM.w/2 + .25, 3.8, 0, ROOM.d - 2, 90, 0);
  addNeonStrip(ROOM.w/2 - .25, 3.8, 0, ROOM.d - 2, 90, 0);
}

function wallMesh(w, h, d, x, y, z) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w,h,d), materials.wall);
  m.position.set(x,y,z); m.receiveShadow = true; m.castShadow = true;
  return m;
}

function addNeonStrip(x, y, z, len, rotY, rotZ) {
  const strip = new THREE.Mesh(new THREE.BoxGeometry(len, .06, .09), new THREE.MeshBasicMaterial({ color: 0x75e7ff }));
  strip.position.set(x,y,z); strip.rotation.y = rotY * DEG; strip.rotation.z = rotZ * DEG;
  root.add(strip);
}

function createDecor() {
  for (let i = 0; i < 16; i++) {
    const x = -15 + i * 2.0;
    const p = new THREE.Mesh(new THREE.CylinderGeometry(.07, .07, .9, 8), materials.trim);
    p.position.set(x, .45, -10.3); p.castShadow = true; root.add(p);
  }
  for (let i=0; i<11; i++) {
    const pad = new THREE.Mesh(new THREE.CylinderGeometry(.8, .8, .12, 32), materials.black);
    pad.position.set(-14 + i*2.8, .03, 10.2); pad.receiveShadow = true; root.add(pad);
  }
}

function createRain() {
  const geo = new THREE.BufferGeometry();
  const positions = [];
  for (let i=0; i<900; i++) {
    positions.push((Math.random()-.5)*ROOM.w, Math.random()*16+2, (Math.random()-.5)*ROOM.d);
  }
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  const mat = new THREE.PointsMaterial({ color: 0x9feaff, size: .055, transparent: true, opacity: 0.0, depthWrite: false });
  const rain = new THREE.Points(geo, mat); rain.name = 'rain'; scene.add(rain); rainDrops.push(rain);
}

function createSource(data) {
  const g = new THREE.Group();
  g.position.set(...data.p);
  g.rotation.set(0, 0, 0);
  const yaw = -(data.a || 0) * DEG;
  const pitch = (data.pitch || 0) * DEG;
  g.userData = {
    type: 'source',
    label: 'Nguồn laser',
    info: 'Emitter phát tia laser. Đế cố định; chỉ đầu phát được xoay ngang và nâng/hạ. Dùng Z/X để xoay ngang, C/V để nâng/hạ đầu laser.',
    rotatable: true,
    movable: false,
    scalable: false,
    yaw,
    pitch,
    minPitch: -38 * DEG,
    maxPitch: 38 * DEG,
    solution: data.solution
  };
  const base = new THREE.Mesh(new THREE.CylinderGeometry(.78, 1, .45, 32), materials.black);
  base.position.y = -.85; base.castShadow = true; base.receiveShadow = true; g.add(base);
  const baseArrow = new THREE.Mesh(new THREE.BoxGeometry(1.0, .08, .16), materials.gold);
  baseArrow.position.set(.42, -.58, 0); baseArrow.castShadow = true; g.add(baseArrow);

  const headPivot = new THREE.Group();
  headPivot.name = 'Đầu phát laser';
  headPivot.userData.selectHost = g;
  g.userData.headPivot = headPivot;
  g.userData.controlObject = headPivot;
  g.add(headPivot);

  const yoke = new THREE.Mesh(new THREE.BoxGeometry(.28, .9, .9), materials.trim);
  yoke.castShadow = true; yoke.receiveShadow = true; headPivot.add(yoke);
  const body = new THREE.Mesh(new THREE.CylinderGeometry(.34, .45, 1.0, 32), new THREE.MeshStandardMaterial({ color: 0x222d3d, roughness: .36, metalness: .65 }));
  body.rotation.z = Math.PI / 2; body.castShadow = true; headPivot.add(body);
  const lens = new THREE.Mesh(new THREE.SphereGeometry(.26, 32, 16), new THREE.MeshBasicMaterial({ color: 0x78f6ff, transparent: true, opacity: .92, blending: THREE.AdditiveBlending }));
  lens.position.x = .58; headPivot.add(lens);
  g.userData.lens = lens;
  const cone = new THREE.Mesh(new THREE.ConeGeometry(.22, .55, 32), new THREE.MeshBasicMaterial({ color: 0x78f6ff, transparent: true, opacity: .35, blending: THREE.AdditiveBlending }));
  cone.rotation.z = -Math.PI / 2; cone.position.x = .95; headPivot.add(cone);
  const pitchArc = new THREE.Mesh(new THREE.TorusGeometry(.72, .018, 8, 48, Math.PI), new THREE.MeshBasicMaterial({ color: 0x75e7ff, transparent: true, opacity: .45 }));
  pitchArc.rotation.y = Math.PI / 2; pitchArc.rotation.z = Math.PI / 2; headPivot.add(pitchArc);
  const label = makeTextSprite('SOURCE', { scale: .75, color: '#75e7ff' }); label.position.set(0, 1.65, 0); g.add(label);
  g.userData.basePosition = g.position.clone();
  g.userData.baseRotation = g.rotation.clone();
  g.userData.baseScale = g.scale.clone();
  applySourceHeadRotation(g);
  levelGroup.add(g); sources.push(g); selectable.push(g);
  return g;
}

function createMirror(data) {
  const g = new THREE.Group();
  g.position.set(...data.p); g.rotation.y = (data.r || 0) * DEG;
  g.userData = { type: 'mirror', label: `Gương ${data.id}`, info: 'Mặt phản xạ. Vị trí bị khóa; chỉ được quay quanh trục Y để thay đổi hướng phản xạ laser.', solution: data.solution, movable: false, rotatable: true, scalable: false };
  const frame = new THREE.Mesh(new THREE.BoxGeometry(3.6, 2.35, .18), materials.mirrorFrame); frame.castShadow = true; frame.receiveShadow = true; g.add(frame);
  const face = new THREE.Mesh(new THREE.BoxGeometry(3.15, 1.92, .08), materials.mirror); face.position.z = .08; face.castShadow = true; face.receiveShadow = true; face.userData.isReflector = true; face.userData.host = g; g.add(face);
  const back = new THREE.Mesh(new THREE.BoxGeometry(3.65, .14, .42), materials.gold); back.position.y = -1.24; back.castShadow = true; g.add(back);
  const label = makeTextSprite(data.id, { scale: .58, color: '#ffdc6d' }); label.position.set(0, 1.65, 0); g.add(label);
  g.userData.basePosition = g.position.clone();
  g.userData.baseScale = g.scale.clone();
  levelGroup.add(g); mirrors.push(face); selectable.push(g);
  return g;
}

function createBlocker(data) {
  const isScalable = !!data.scalable;
  const shape = data.shape || (isScalable ? 'scaleGate' : 'box');
  const mat = isScalable
    ? new THREE.MeshStandardMaterial({ color: 0x8a63ff, roughness: 0.45, metalness: 0.35, emissive: 0x1a0c38, emissiveIntensity: .35 })
    : (data.movable ? materials.blockerMovable : materials.blocker);
  const obj = createGameplayBlockerVisual(shape, data.s || [2,2,2], mat.clone ? mat.clone() : mat, data);
  obj.position.set(...data.p);
  obj.traverse(child => {
    if (child.isMesh && !child.userData.isLabel) {
      child.castShadow = true;
      child.receiveShadow = true;
    }
  });
  const shapeName = shapeDisplayName(shape);
  obj.name = data.id || 'Vật cản';
  obj.userData = {
    ...(obj.userData || {}),
    type: 'blocker',
    label: data.id || shapeName,
    shape,
    shapeName,
    info: blockerInfoText(shape, data, isScalable),
    movable: !!data.movable,
    rotatable: false,
    scalable: isScalable,
    scaleAxis: data.scaleAxis || 'x',
    minScale: data.minScale || .2,
    maxScale: data.maxScale || 1.4,
    solutionP: data.solutionP,
    solutionScale: data.solutionScale
  };
  const edgeColor = isScalable ? 0xc084ff : (data.movable ? 0xffdc6d : 0x9eb6c9);
  addShapeEdges(obj, edgeColor);
  if (isScalable) {
    const core = new THREE.Mesh(new THREE.BoxGeometry(.06, (data.s?.[1] || 2) + .15, .06), new THREE.MeshBasicMaterial({ color: 0xc084ff, transparent: true, opacity: .75, blending: THREE.AdditiveBlending }));
    obj.add(core);
  }
  const label = makeTextSprite(data.id || shapeName, { scale: .52, color: isScalable ? '#c084ff' : (data.movable ? '#ffdc6d' : '#d7ecff') });
  label.position.set(0, blockerLabelHeight(data.s || [2,2,2], shape) + .65, 0);
  obj.add(label);
  obj.userData.basePosition = obj.position.clone();
  obj.userData.baseRotation = obj.rotation.clone();
  obj.userData.baseScale = obj.scale.clone();
  levelGroup.add(obj);
  registerBlockerColliders(obj);
  if (data.movable || isScalable) selectable.push(obj);
  return obj;
}

function createGameplayBlockerVisual(shape, s, mat, data = {}) {
  if (shape === 'box' || shape === 'scaleGate') {
    return new THREE.Mesh(new THREE.BoxGeometry(...s), mat);
  }
  const g = new THREE.Group();
  if (shape === 'sphere') {
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(.5, 48, 24), mat);
    mesh.scale.set(s[0], s[1], s[2]);
    g.add(mesh);
  } else if (shape === 'cylinder') {
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(.5, .5, 1, 48), mat);
    mesh.scale.set(s[0], s[1], s[2]);
    g.add(mesh);
  } else if (shape === 'cone') {
    const mesh = new THREE.Mesh(new THREE.ConeGeometry(.5, 1, 48), mat);
    mesh.scale.set(s[0], s[1], s[2]);
    g.add(mesh);
  } else if (shape === 'wheel') {
    const tireMat = makeShapeMaterial('rubber', levels[state.levelIndex]?.theme || 'cyan');
    const hubMat = makeShapeMaterial('metal', levels[state.levelIndex]?.theme || 'cyan');
    const tire = new THREE.Mesh(new THREE.TorusGeometry(.55, .13, 24, 72), tireMat);
    tire.rotation.y = Math.PI / 2;
    tire.scale.set(s[0], s[1], 1);
    g.add(tire);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(.22, .22, .22, 32), hubMat);
    hub.rotation.z = Math.PI / 2;
    hub.scale.set(Math.max(.8, s[0] * .55), Math.max(.8, s[1] * .55), Math.max(.8, s[2] * .7));
    g.add(hub);
    for (let i = 0; i < 8; i++) {
      const spoke = new THREE.Mesh(new THREE.BoxGeometry(.045, .62, .045), materials.gold);
      spoke.rotation.z = i * Math.PI / 4;
      spoke.scale.set(Math.max(.8, s[0]), Math.max(.8, s[1]), 1);
      g.add(spoke);
    }
    const collider = new THREE.Mesh(new THREE.BoxGeometry(s[0] * 1.05, s[1] * 1.05, Math.max(.24, s[2])), new THREE.MeshBasicMaterial({ color: 0xffdc6d, transparent: true, opacity: .05, depthWrite: false }));
    collider.userData.isGameplayCollider = true;
    g.add(collider);
    animated.push({ obj: tire, type: 'wheelSpin', offset: Math.random() * 4 });
  } else if (shape === 'teapot') {
    createTeapotPrimitive(g, makeShapeMaterial('ceramic', levels[state.levelIndex]?.theme || 'cyan'), materials.black, makeShapeMaterial('glassCircuit', levels[state.levelIndex]?.theme || 'cyan'));
    g.scale.set(s[0] * .85, s[1] * .85, s[2] * .85);
    const collider = new THREE.Mesh(new THREE.BoxGeometry(1.9, 1.8, 1.5), new THREE.MeshBasicMaterial({ color: 0x75e7ff, transparent: true, opacity: .04, depthWrite: false }));
    collider.position.y = .05;
    collider.userData.isGameplayCollider = true;
    g.add(collider);
  } else {
    g.add(new THREE.Mesh(new THREE.BoxGeometry(...s), mat));
  }
  return g;
}

function blockerLabelHeight(s, shape) {
  if (shape === 'sphere' || shape === 'wheel') return Math.max(s[1], s[0]) / 2;
  if (shape === 'teapot') return 1.55;
  return (s?.[1] || 2) / 2;
}

function shapeDisplayName(shape) {
  return {
    box: 'Hình hộp', sphere: 'Hình cầu', cone: 'Hình nón', cylinder: 'Hình trụ', wheel: 'Bánh xe', teapot: 'Ấm trà', scaleGate: 'Cổng tỉ lệ'
  }[shape] || 'Khối 3D';
}

function blockerInfoText(shape, data, isScalable) {
  const name = shapeDisplayName(shape);
  if (isScalable) return `${name}: cổng khẩu độ dùng phép tỉ lệ để thu hẹp/mở rộng vùng chắn laser. Vị trí và góc quay bị khóa.`;
  if (data.movable) return `${name}: đây là vật thể gameplay, có thể tịnh tiến trên mặt sàn để mở đường cho laser. Không còn là khối trưng bày.`;
  return `${name}: vật cản cố định trong màn chơi, tạo bóng đổ và chặn đường laser.`;
}

function addShapeEdges(obj, color) {
  obj.traverse(child => {
    if (!child.isMesh || !child.geometry || child.userData.isLabel || child.userData.skipEdges) return;
    const edges = new THREE.LineSegments(new THREE.EdgesGeometry(child.geometry), new THREE.LineBasicMaterial({ color, transparent: true, opacity: .56 }));
    if (child.parent) {
      edges.scale.copy(child.scale);
      edges.rotation.copy(child.rotation);
      edges.position.copy(child.position);
      child.parent.add(edges);
    } else {
      child.add(edges);
    }
  });
}

function registerBlockerColliders(obj) {
  if (obj.isMesh) blockers.push(obj);
  obj.traverse(child => {
    if (child.isMesh && child !== obj && !child.userData.isLabel) blockers.push(child);
  });
}

function createTarget(data, index) {
  const g = new THREE.Group();
  g.position.set(...data.p); g.userData = { type: 'target', label: `Cảm biến ${data.id}`, info: 'Target cố định trong màn chơi. Nhiệm vụ là đưa tia laser tới cảm biến, không di chuyển cảm biến để gian lận.', charge: 0, activated: false, index, movable: false, rotatable: false, scalable: false };
  const stand = new THREE.Mesh(new THREE.CylinderGeometry(.25, .35, 1.1, 24), materials.black); stand.position.y = -.75; stand.castShadow = true; g.add(stand);
  const torus = new THREE.Mesh(new THREE.TorusGeometry(.72, .08, 16, 64), materials.targetIdle.clone()); torus.rotation.y = Math.PI/2; torus.castShadow = true; g.add(torus); g.userData.torus = torus;
  const core = new THREE.Mesh(new THREE.SphereGeometry(.32, 32, 16), new THREE.MeshBasicMaterial({ color: 0x2dffbd, transparent: true, opacity: .18, blending: THREE.AdditiveBlending })); g.add(core); g.userData.core = core;
  const halo = new THREE.Mesh(new THREE.SphereGeometry(.85, 32, 16), new THREE.MeshBasicMaterial({ color: 0x5effad, transparent: true, opacity: .08, blending: THREE.AdditiveBlending, depthWrite: false })); g.add(halo); g.userData.halo = halo;
  const label = makeTextSprite(data.id, { scale: .56, color: '#5effad' }); label.position.set(0, 1.42, 0); g.add(label);
  g.userData.basePosition = g.position.clone();
  g.userData.baseScale = g.scale.clone();
  levelGroup.add(g); targets.push(g); selectable.push(g);
  return g;
}

function createDoor(data) {
  const g = new THREE.Group(); g.position.set(...data.p); g.rotation.y = (data.r || 0) * DEG;
  g.userData = { type: 'door', label: 'Cửa thoát', info: 'Cửa mở khi tất cả cảm biến được sạc đủ năng lượng.', opened: false };
  const frame = new THREE.Mesh(new THREE.BoxGeometry(.4, 3.7, 3.2), materials.trim); frame.castShadow = true; frame.receiveShadow = true; g.add(frame);
  const door = new THREE.Mesh(new THREE.BoxGeometry(.28, 3.0, 2.3), new THREE.MeshStandardMaterial({ color: 0x102b45, roughness: .34, metalness: .45, emissive: 0x0a1b2e, emissiveIntensity: .7 }));
  door.position.x = -.05; door.castShadow = true; door.receiveShadow = true; g.add(door); g.userData.panel = door;
  const sign = makeTextSprite('EXIT', { scale: .62, color: '#ffdc6d' }); sign.position.set(-.25, 2.35, 0); g.add(sign);
  levelGroup.add(g); doors.push(g); blockers.push(door); selectable.push(g);
  return g;
}

function createLevelPlatform(theme) {
  const colors = { cyan: 0x75e7ff, amber: 0xffdc6d, blue: 0x78a6ff, violet: 0xc084ff, green: 0x5effad, red: 0xff657f, teal: 0x50f4e5, pink: 0xff82c8, midnight: 0x8fb0ff, gold: 0xffc859 };
  const color = colors[theme] || 0x75e7ff;
  const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: .55, blending: THREE.AdditiveBlending, depthWrite: false });
  for (let i=0; i<4; i++) {
    const strip = new THREE.Mesh(new THREE.BoxGeometry(i < 2 ? ROOM.w - 2 : .07, .035, i < 2 ? .07 : ROOM.d - 2), mat);
    strip.position.set(i === 2 ? -ROOM.w/2 + 1 : i === 3 ? ROOM.w/2 - 1 : 0, .03, i === 0 ? -ROOM.d/2 + 1 : i === 1 ? ROOM.d/2 - 1 : 0);
    levelGroup.add(strip);
  }
}

function clearLevel() {
  if (state.autoAdvanceTimeout) { clearTimeout(state.autoAdvanceTimeout); state.autoAdvanceTimeout = null; }
  transform.detach(); state.selected = null;
  while (levelGroup.children.length) disposeObject(levelGroup.children[0]);
  while (laserGroup.children.length) disposeObject(laserGroup.children[0]);
  while (particleGroup.children.length) disposeObject(particleGroup.children[0]);
  while (labelGroup.children.length) disposeObject(labelGroup.children[0]);
  selectable = []; mirrors = []; blockers = []; targets = []; sources = []; doors = []; animated = []; currentSegments = []; requirementShapes = []; galleryTaskState = null; state.solved = false;
}

function disposeObject(obj) {
  obj.parent?.remove(obj);
}

function loadLevel(index) {
  clearLevel();
  state.levelIndex = (index + levels.length) % levels.length;
  const lv = levels[state.levelIndex];
  els.levelSelect.value = String(state.levelIndex);
  createLevelPlatform(lv.theme);
  createSource(lv.source);
  lv.mirrors.forEach(createMirror);
  lv.blockers.forEach(createBlocker);
  lv.targets.forEach((t, i) => createTarget(t, i));
  createDoor(lv.door || { p: [15.9,1.8,0], r: 90 });
  addPuzzleDecor(lv.theme);
  updateGameplayShapeUI(lv);
  loadDefaultSampleModels();
  setNight(!!lv.startNight);
  setCamera(lv.camera || [18, 13, 23], [0, 1.4, 0]);
  updateMissionUI();
  updateObjectInfo(null);
  updateStatus();
  showToast(`Đã vào ${lv.name}`);
  renderLaser(true);
}

function addPuzzleDecor(theme) {
  for (let i=0; i<5; i++) {
    const pylon = new THREE.Mesh(new THREE.CylinderGeometry(.18, .24, 1.2, 12), materials.trim);
    pylon.position.set(-13 + i*6.5, .6, -9.8); pylon.castShadow = true; levelGroup.add(pylon);
    const orb = new THREE.Mesh(new THREE.SphereGeometry(.22, 24, 12), new THREE.MeshBasicMaterial({ color: themeColor(theme), transparent: true, opacity: .6, blending: THREE.AdditiveBlending }));
    orb.position.y = .85; pylon.add(orb); animated.push({ obj: orb, type: 'pulse', offset: i * .7 });
  }
}



function collectGameplayShapes(lv) {
  const used = new Map();
  used.set('cone', 'Nguồn laser dùng đầu phát hình nón để biểu diễn hướng chùm sáng');
  used.set('cylinder', 'Đế laser, cột, trụ và một số vật cản dùng hình trụ');
  used.set('sphere', 'Cảm biến năng lượng dùng lõi hình cầu; một số màn có cầu chắn sáng');
  (lv.blockers || []).forEach(b => {
    const shape = b.shape || (b.scalable ? 'scaleGate' : 'box');
    used.set(shape, `${shapeDisplayName(shape)} xuất hiện trực tiếp trong puzzle: ${b.id || 'vật cản'}`);
  });
  return [...used.entries()].map(([shape, info]) => ({ shape, label: shapeDisplayName(shape), info }));
}

function updateGameplayShapeUI(lv) {
  if (!els.galleryStatus) return;
  const rows = collectGameplayShapes(lv).map(item => `<div class="lab-row done"><span>✓</span><b>${item.label}</b><em>${item.info}</em></div>`).join('');
  els.galleryStatus.innerHTML = rows + '<p class="hint">Các khối cơ bản không còn chỉ để trưng: chúng là source, target, vật cản, cổng tỉ lệ hoặc chốt chắn trong từng màn chơi.</p>';
}

function createRequirementShapeGallery(theme) {
  requirementShapes = [];
  galleryTaskState = {
    move: false,
    rotate: false,
    scale: false,
    texture: false,
    completed: false,
    movePadPos: new THREE.Vector3(11.4, 0.12, 8.85),
    rotatePadPos: new THREE.Vector3(14.1, 0.12, 8.85),
    scalePadPos: new THREE.Vector3(14.1, 0.12, 6.65),
    lamp: null,
    lampCore: null,
    lastText: ''
  };
  const baseZ = 8.85;
  const y = 0.85;
  const items = [
    { id: 'BOX', label: 'Hình hộp', kind: 'box', p: [-13.3, y, baseZ] },
    { id: 'SPHERE', label: 'Hình cầu', kind: 'sphere', p: [-9.2, y, baseZ] },
    { id: 'CONE', label: 'Hình nón', kind: 'cone', p: [-5.1, y, baseZ] },
    { id: 'CYLINDER', label: 'Hình trụ', kind: 'cylinder', p: [-1.0, y, baseZ] },
    { id: 'WHEEL', label: 'Bánh xe', kind: 'wheel', p: [3.1, y, baseZ] },
    { id: 'TEAPOT', label: 'Ấm trà', kind: 'teapot', p: [7.4, y, baseZ] }
  ];

  const shelf = new THREE.Mesh(
    new THREE.BoxGeometry(24.6, 0.18, 1.7),
    new THREE.MeshStandardMaterial({ color: 0x0b1829, roughness: .48, metalness: .55, emissive: 0x04111f, emissiveIntensity: .55 })
  );
  shelf.position.set(-3.0, 0.04, baseZ);
  shelf.receiveShadow = true;
  levelGroup.add(shelf);

  const title = makeTextSprite('KHU THỰC HÀNH BIẾN ĐỔI 3D + TEXTURE', { size: 26, scale: .9, color: '#eaf9ff', bg: 'rgba(4,12,24,.78)' });
  title.position.set(-2.8, 2.9, baseZ + .15);
  levelGroup.add(title);

  createGalleryTaskPad('BỆ TỊNH TIẾN', galleryTaskState.movePadPos, 0x75e7ff, 'Đưa một khối vào đây');
  createGalleryTaskPad('BỆ QUAY', galleryTaskState.rotatePadPos, 0xffdc6d, 'Quay một khối > 45°');
  createGalleryTaskPad('BỆ TỈ LỆ', galleryTaskState.scalePadPos, 0xc084ff, 'Scale một khối > 1.35x');
  createGalleryCompletionLamp(theme);

  items.forEach((item, index) => {
    const obj = createRequirementShape(item.kind, theme);
    obj.position.set(...item.p);
    obj.name = item.label;
    obj.userData = {
      type: 'basicShape',
      label: item.label,
      info: `${item.label} là object tương tác trong khu thực hành biến đổi 3D, không chỉ để trưng. Có thể dùng nó để hoàn thành mini-task: tịnh tiến vào bệ tịnh tiến, quay trên bệ quay, tỉ lệ trên bệ tỉ lệ, hoặc áp ảnh bitmap/texture mẫu.`,
      baseY: item.p[1],
      spawnPosition: new THREE.Vector3(...item.p),
      shapeKind: item.kind,
      userTranslated: false,
      userRotated: false,
      userScaled: false,
      customTexture: false,
      textureLabel: 'texture thủ tục mặc định'
    };
    obj.traverse(child => {
      if (child.isMesh) {
        child.castShadow = true;
        child.receiveShadow = true;
      }
    });
    levelGroup.add(obj);
    selectable.push(obj);
    requirementShapes.push(obj);

    const label = makeTextSprite(item.label, { size: 34, scale: .78, color: '#dffaff', bg: 'rgba(5,13,24,.72)' });
    label.position.set(item.p[0], 2.25, item.p[2]);
    levelGroup.add(label);
    animated.push({ obj, type: 'galleryFloat', offset: index * .6, baseY: item.p[1] });
  });
  updateGalleryTaskUI();
}

function createGalleryTaskPad(label, pos, color, sub) {
  const pad = new THREE.Group();
  pad.position.copy(pos);
  const base = new THREE.Mesh(new THREE.CylinderGeometry(.9, .9, .10, 48), new THREE.MeshStandardMaterial({ color: 0x071321, roughness: .45, metalness: .45 }));
  base.receiveShadow = true; base.castShadow = true; pad.add(base);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(.88, .035, 10, 70), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: .92, blending: THREE.AdditiveBlending }));
  ring.rotation.x = Math.PI / 2; ring.position.y = .09; pad.add(ring);
  const core = new THREE.Mesh(new THREE.CylinderGeometry(.42, .42, .025, 40), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: .26, blending: THREE.AdditiveBlending }));
  core.position.y = .13; pad.add(core);
  const sp = makeTextSprite(label, { size: 30, scale: .56, color: '#ffffff', bg: 'rgba(5,13,24,.72)' });
  sp.position.set(0, .95, 0); pad.add(sp);
  const subSp = makeTextSprite(sub, { size: 20, scale: .56, color: '#bfefff', bg: 'rgba(5,13,24,.55)' });
  subSp.position.set(0, .55, 0); pad.add(subSp);
  animated.push({ obj: ring, type: 'spinRing', offset: Math.random() * 3 });
  levelGroup.add(pad);
}

function createGalleryCompletionLamp(theme) {
  const g = new THREE.Group();
  g.position.set(11.4, 1.1, 6.65);
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(.07, .09, 1.4, 16), materials.trim);
  pole.position.y = .65; pole.castShadow = true; g.add(pole);
  const coreMat = new THREE.MeshBasicMaterial({ color: 0xff657f, transparent: true, opacity: .9, blending: THREE.AdditiveBlending });
  const core = new THREE.Mesh(new THREE.SphereGeometry(.34, 32, 16), coreMat);
  core.position.y = 1.45; g.add(core);
  const halo = new THREE.Mesh(new THREE.SphereGeometry(.62, 32, 16), new THREE.MeshBasicMaterial({ color: 0xff657f, transparent: true, opacity: .13, blending: THREE.AdditiveBlending, depthWrite: false }));
  halo.position.y = 1.45; g.add(halo);
  const label = makeTextSprite('LÕI KIỂM TRA', { size: 24, scale: .62, color: '#ffdc6d' });
  label.position.set(0, 2.35, 0); g.add(label);
  galleryTaskState.lamp = halo;
  galleryTaskState.lampCore = core;
  animated.push({ obj: core, type: 'pulse', offset: 1.3 });
  levelGroup.add(g);
}

function createRequirementShape(kind, theme) {
  const g = new THREE.Group();
  const mat = makeShapeMaterial(kind, theme);
  const dark = makeShapeMaterial('rubber', theme);
  const glass = makeShapeMaterial(kind === 'sphere' ? 'plasma' : 'glassCircuit', theme);

  if (kind === 'box') {
    g.add(new THREE.Mesh(new THREE.BoxGeometry(1.45, 1.45, 1.45), mat));
  } else if (kind === 'sphere') {
    g.add(new THREE.Mesh(new THREE.SphereGeometry(.86, 48, 24), glass));
  } else if (kind === 'cone') {
    const cone = new THREE.Mesh(new THREE.ConeGeometry(.82, 1.65, 48), mat);
    cone.position.y = .05;
    g.add(cone);
  } else if (kind === 'cylinder') {
    g.add(new THREE.Mesh(new THREE.CylinderGeometry(.72, .72, 1.65, 48), mat));
  } else if (kind === 'wheel') {
    const tire = new THREE.Mesh(new THREE.TorusGeometry(.78, .18, 24, 72), dark);
    tire.rotation.y = Math.PI / 2;
    g.add(tire);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(.32, .32, .28, 32), mat);
    hub.rotation.z = Math.PI / 2;
    g.add(hub);
    for (let i = 0; i < 8; i++) {
      const spoke = new THREE.Mesh(new THREE.BoxGeometry(.08, .7, .08), materials.gold);
      spoke.rotation.z = i * Math.PI / 4;
      spoke.position.z = 0;
      g.add(spoke);
    }
  } else if (kind === 'teapot') {
    createTeapotPrimitive(g, mat, dark, glass);
  }
  return g;
}

function createTeapotPrimitive(g, mat, dark, glass) {
  const body = new THREE.Mesh(new THREE.SphereGeometry(.72, 48, 24), mat);
  body.scale.set(1.15, .82, .95);
  body.position.y = .05;
  g.add(body);

  const lid = new THREE.Mesh(new THREE.CylinderGeometry(.36, .48, .16, 36), dark);
  lid.position.y = .76;
  g.add(lid);
  const knob = new THREE.Mesh(new THREE.SphereGeometry(.13, 24, 12), materials.gold);
  knob.position.y = .91;
  g.add(knob);

  const base = new THREE.Mesh(new THREE.CylinderGeometry(.5, .62, .18, 36), dark);
  base.position.y = -.62;
  g.add(base);

  const spout = new THREE.Mesh(new THREE.ConeGeometry(.2, 1.05, 32), glass);
  spout.rotation.z = -62 * DEG;
  spout.position.set(.88, .18, 0);
  g.add(spout);
  const spoutTip = new THREE.Mesh(new THREE.CylinderGeometry(.09, .11, .28, 24), glass);
  spoutTip.rotation.z = -62 * DEG;
  spoutTip.position.set(1.25, .55, 0);
  g.add(spoutTip);

  const handle = new THREE.Mesh(new THREE.TorusGeometry(.47, .075, 16, 48, Math.PI * 1.25), dark);
  handle.rotation.set(Math.PI / 2, 0, Math.PI / 2);
  handle.position.set(-.78, .13, 0);
  g.add(handle);
}


function makeShapeMaterial(kind, theme) {
  const tex = makeSampleTextureCanvas(kind, theme);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(kind === 'cylinder' || kind === 'cone' ? 2 : 1, kind === 'wheel' || kind === 'rubber' ? 1 : 1);
  tex.colorSpace = THREE.SRGBColorSpace;
  const color = kind === 'rubber' ? 0x111318 : (kind === 'plasma' ? 0xffffff : 0xffffff);
  const common = { color, map: tex, roughness: .38, metalness: kind === 'rubber' ? .18 : .42 };
  if (kind === 'plasma' || kind === 'glassCircuit') {
    return new THREE.MeshPhysicalMaterial({ ...common, transparent: kind === 'glassCircuit', opacity: kind === 'glassCircuit' ? .65 : 1, transmission: kind === 'glassCircuit' ? .08 : 0, thickness: .35, emissive: themeColor(theme), emissiveIntensity: .08 });
  }
  return new THREE.MeshStandardMaterial({ ...common, emissive: themeColor(theme), emissiveIntensity: .035 });
}

function makeSampleTextureCanvas(kind, theme) {
  const c = document.createElement('canvas'); c.width = c.height = 512;
  const ctx = c.getContext('2d');
  const accent = `#${themeColor(theme).toString(16).padStart(6, '0')}`;
  const bg = kind === 'rubber' ? '#0b0e14' : '#172238';
  ctx.fillStyle = bg; ctx.fillRect(0,0,512,512);
  if (kind === 'box' || kind === 'metal') {
    const grd = ctx.createLinearGradient(0,0,512,512); grd.addColorStop(0,'#101c2d'); grd.addColorStop(.5,'#516074'); grd.addColorStop(1,'#0a1321'); ctx.fillStyle = grd; ctx.fillRect(0,0,512,512);
    ctx.strokeStyle = 'rgba(255,255,255,.18)'; ctx.lineWidth = 2;
    for (let x=0; x<512; x+=64) { ctx.beginPath(); ctx.moveTo(x,0); ctx.lineTo(x,512); ctx.stroke(); }
    for (let y=0; y<512; y+=64) { ctx.beginPath(); ctx.moveTo(0,y); ctx.lineTo(512,y); ctx.stroke(); }
    ctx.strokeStyle = accent; ctx.globalAlpha=.65; ctx.strokeRect(18,18,476,476); ctx.globalAlpha=1;
  } else if (kind === 'sphere' || kind === 'plasma') {
    const grd = ctx.createRadialGradient(256,256,20,256,256,330); grd.addColorStop(0,'#ffffff'); grd.addColorStop(.25,accent); grd.addColorStop(.72,'#12375f'); grd.addColorStop(1,'#02070e'); ctx.fillStyle = grd; ctx.fillRect(0,0,512,512);
    ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.lineWidth = 5;
    for (let i=0; i<7; i++) { ctx.beginPath(); ctx.ellipse(256, 256, 70+i*28, 18+i*7, i*.42, 0, Math.PI*2); ctx.stroke(); }
  } else if (kind === 'cone' || kind === 'warning') {
    ctx.fillStyle = '#18120c'; ctx.fillRect(0,0,512,512);
    for (let i=-512; i<1024; i+=96) { ctx.fillStyle = i % 192 === 0 ? '#ffdc6d' : '#111827'; ctx.beginPath(); ctx.moveTo(i,0); ctx.lineTo(i+70,0); ctx.lineTo(i-260,512); ctx.lineTo(i-330,512); ctx.closePath(); ctx.fill(); }
    ctx.strokeStyle = '#ffffff'; ctx.globalAlpha=.14; ctx.lineWidth = 6; ctx.strokeRect(12,12,488,488); ctx.globalAlpha=1;
  } else if (kind === 'cylinder' || kind === 'circuit') {
    ctx.fillStyle = '#071321'; ctx.fillRect(0,0,512,512);
    ctx.strokeStyle = accent; ctx.lineWidth = 3;
    for (let y=40; y<512; y+=78) { ctx.beginPath(); ctx.moveTo(20,y); ctx.lineTo(190,y); ctx.lineTo(230,y+34); ctx.lineTo(492,y+34); ctx.stroke(); }
    ctx.fillStyle = 'rgba(255,255,255,.75)'; for (let x=46; x<512; x+=116) for (let y=55; y<512; y+=104) ctx.fillRect(x,y,10,10);
  } else if (kind === 'wheel' || kind === 'rubber') {
    ctx.fillStyle = '#05070a'; ctx.fillRect(0,0,512,512);
    ctx.fillStyle = '#1d2430'; for (let x=-60; x<620; x+=80) { ctx.beginPath(); ctx.moveTo(x,0); ctx.lineTo(x+34,0); ctx.lineTo(x+104,512); ctx.lineTo(x+70,512); ctx.closePath(); ctx.fill(); }
    ctx.strokeStyle = 'rgba(255,255,255,.12)'; ctx.lineWidth = 4; for (let y=0; y<512; y+=64) { ctx.beginPath(); ctx.moveTo(0,y); ctx.lineTo(512,y); ctx.stroke(); }
  } else if (kind === 'teapot' || kind === 'ceramic') {
    const grd = ctx.createLinearGradient(0,0,512,512); grd.addColorStop(0,'#f7fbff'); grd.addColorStop(.5,accent); grd.addColorStop(1,'#183152'); ctx.fillStyle = grd; ctx.fillRect(0,0,512,512);
    ctx.fillStyle='rgba(255,255,255,.28)'; for (let i=0; i<512; i+=96) { ctx.beginPath(); ctx.arc(i+30, i%192+90, 50, 0, Math.PI*2); ctx.fill(); }
    ctx.strokeStyle='rgba(0,0,0,.16)'; ctx.lineWidth=3; ctx.strokeRect(16,16,480,480);
  } else {
    return makePanelTexture('#10233a', '#1a3a5c', accent);
  }
  return new THREE.CanvasTexture(c);
}

function makeUserTextureLabel(name) {
  return name.length > 28 ? name.slice(0, 25) + '...' : name;
}

function applyTextureToObject(obj, texture, label = 'custom texture') {
  if (!obj) return showToast('Hãy chọn object trước khi áp texture.');
  let count = 0;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(1, 1);
  obj.traverse(child => {
    if (!child.isMesh || child.userData.isLabel) return;
    if (!child.material) return;
    const applyOne = (m) => {
      const clone = m.clone ? m.clone() : new THREE.MeshStandardMaterial();
      clone.map = texture;
      if (clone.color) clone.color.setHex(0xffffff);
      clone.needsUpdate = true;
      return clone;
    };
    child.material = Array.isArray(child.material) ? child.material.map(applyOne) : applyOne(child.material);
    count++;
  });
  if (!count) return showToast('Object này không có mesh để áp texture.');
  obj.userData.customTexture = true;
  obj.userData.textureLabel = label;
  if (obj.userData.type === 'basicShape') obj.userData.userTextured = true;
  if (galleryTaskState) galleryTaskState.texture = true;
  updateObjectInfo(obj);
  updateGalleryTaskUI();
  showToast(`Đã áp texture "${label}" cho ${obj.userData.label || obj.name || 'object'}.`);
}

function applyTextureFromBitmapFile(e) {
  const file = e.target.files?.[0];
  if (!file) return;
  if (!state.selected) {
    e.target.value = '';
    return showToast('Hãy click chọn object trước, rồi chọn ảnh bitmap để texture mapping.');
  }
  const reader = new FileReader();
  reader.onload = () => {
    textureLoader.load(reader.result, (tex) => {
      applyTextureToObject(state.selected, tex, makeUserTextureLabel(file.name));
      els.textureInput.value = '';
    }, undefined, (err) => {
      console.error(err);
      showToast('Không đọc được ảnh texture. Hãy thử file .png/.jpg/.bmp khác.');
      els.textureInput.value = '';
    });
  };
  reader.readAsDataURL(file);
}

function applySelectedSampleTexture() {
  if (!state.selected) return showToast('Hãy chọn object trước khi áp texture mẫu.');
  const kind = els.sampleTextureSelect?.value || 'metal';
  const tex = makeSampleTextureCanvas(kind, levels[state.levelIndex]?.theme || 'cyan');
  applyTextureToObject(state.selected, tex, `mẫu ${kind}`);
}

function clearSelectedTexture() {
  if (!state.selected) return showToast('Hãy chọn object cần reset vật liệu.');
  const obj = state.selected;
  const theme = levels[state.levelIndex]?.theme || 'cyan';
  if (obj.userData.type === 'basicShape') {
    const fresh = createRequirementShape(obj.userData.shapeKind, theme);
    const mats = [];
    fresh.traverse(c => { if (c.isMesh && c.material) mats.push(c.material); });
    let i = 0;
    obj.traverse(c => { if (c.isMesh && c.material && mats[i]) { c.material = mats[i++].clone(); } });
    disposeObject(fresh);
    obj.userData.customTexture = false;
    obj.userData.textureLabel = 'texture thủ tục mặc định';
    showToast('Đã reset texture của khối cơ bản.');
  } else {
    showToast('Với object gameplay/model, dùng Reset màn để khôi phục texture gốc.');
  }
  updateObjectInfo(obj);
  updateGalleryTaskUI();
}

function updateGalleryTasks() {
  if (!galleryTaskState || !requirementShapes.length) return;
  const distXZ = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
  galleryTaskState.move = requirementShapes.some(o => distXZ(o.position, galleryTaskState.movePadPos) < 1.05 && o.userData.userTranslated);
  galleryTaskState.rotate = requirementShapes.some(o => o.userData.userRotated);
  galleryTaskState.scale = requirementShapes.some(o => o.userData.userScaled && (Math.abs(o.scale.x - 1) > .22 || Math.abs(o.scale.y - 1) > .22 || Math.abs(o.scale.z - 1) > .22));
  galleryTaskState.texture = galleryTaskState.texture || requirementShapes.some(o => o.userData.customTexture);
  const completed = galleryTaskState.move && galleryTaskState.rotate && galleryTaskState.scale && galleryTaskState.texture;
  if (completed && !galleryTaskState.completed) {
    galleryTaskState.completed = true;
    setGalleryLampDone(true);
    showToast('Khu thực hành biến đổi 3D hoàn thành: khối cơ bản đã được dùng thật trong tương tác.');
  }
  updateGalleryTaskUI();
}

function setGalleryLampDone(done) {
  if (!galleryTaskState) return;
  const color = done ? 0x5effad : 0xff657f;
  if (galleryTaskState.lampCore?.material) galleryTaskState.lampCore.material.color.setHex(color);
  if (galleryTaskState.lamp?.material) galleryTaskState.lamp.material.color.setHex(color);
}

function updateGalleryTaskUI() {
  if (!els.galleryStatus || !galleryTaskState) return;
  const rows = [
    ['Tịnh tiến', galleryTaskState.move, 'đưa 1 khối vào bệ tịnh tiến'],
    ['Quay', galleryTaskState.rotate, 'quay 1 khối bằng gizmo quay'],
    ['Tỉ lệ', galleryTaskState.scale, 'phóng to/thu nhỏ 1 khối'],
    ['Texture', galleryTaskState.texture, 'áp bitmap hoặc texture mẫu']
  ];
  const html = rows.map(([name, ok, hint]) => `<div class="lab-row ${ok ? 'done' : ''}"><span>${ok ? '✓' : '○'}</span><b>${name}</b><em>${hint}</em></div>`).join('');
  if (html !== galleryTaskState.lastText) {
    els.galleryStatus.innerHTML = html;
    galleryTaskState.lastText = html;
  }
}

function themeColor(theme) {
  const map = { cyan: 0x75e7ff, amber: 0xffdc6d, blue: 0x78a6ff, violet: 0xc084ff, green: 0x5effad, red: 0xff657f, teal: 0x50f4e5, pink: 0xff82c8, midnight: 0x8fb0ff, gold: 0xffc859 };
  return map[theme] || 0x75e7ff;
}

function applySourceHeadRotation(src) {
  if (!src?.userData?.headPivot) return;
  src.userData.pitch = THREE.MathUtils.clamp(src.userData.pitch || 0, src.userData.minPitch ?? -38 * DEG, src.userData.maxPitch ?? 38 * DEG);
  src.userData.headPivot.rotation.set(0, src.userData.yaw || 0, src.userData.pitch || 0);
}

function getSourceDirection(src = sources[0]) {
  applySourceHeadRotation(src);
  const dir = new THREE.Vector3(1, 0, 0);
  const q = src?.userData?.headPivot ? src.userData.headPivot.getWorldQuaternion(tmpQ) : src.getWorldQuaternion(tmpQ);
  dir.applyQuaternion(q);
  return dir.normalize();
}

function renderLaser(force = false) {
  while (laserGroup.children.length) disposeObject(laserGroup.children[0]);
  currentSegments = [];
  if (!sources.length) return;

  const activeThisFrame = new Set();
  const src = sources[0];
  let direction = getSourceDirection(src);
  let origin = (src.userData.lens ? src.userData.lens.getWorldPosition(new THREE.Vector3()) : src.getWorldPosition(new THREE.Vector3())).add(direction.clone().multiplyScalar(.32));
  const maxBounces = 12;
  const laserObjects = [...mirrors, ...blockers].filter(o => o && !o.isSprite);
  const targetMeshes = [];
  targets.forEach(t => t.traverse(child => {
    if (child.isMesh && !child.userData.isLabel) targetMeshes.push(child);
  }));

  for (let bounce = 0; bounce < maxBounces; bounce++) {
    raycaster.camera = camera;
    raycaster.near = 0;
    raycaster.set(origin, direction);
    raycaster.far = 60 * state.power;
    const hitCandidates = raycaster.intersectObjects(laserObjects, false).filter(h => h.distance > 0.07);
    const nearest = hitCandidates[0];
    const targetHits = raycaster.intersectObjects(targetMeshes, false).filter(h => h.distance > 0.07);
    const maxDistance = nearest ? nearest.distance : raycaster.far;
    for (const h of targetHits) {
      const host = findTargetHost(h.object);
      if (host && h.distance <= maxDistance + 0.05) activeThisFrame.add(host);
    }
    const end = nearest ? nearest.point.clone() : origin.clone().add(direction.clone().multiplyScalar(raycaster.far));
    addLaserSegment(origin, end, bounce);
    currentSegments.push([origin.clone(), end.clone()]);

    if (!nearest) break;
    const obj = nearest.object;
    if (obj.userData.isReflector) {
      let normal = nearest.face.normal.clone().transformDirection(obj.matrixWorld).normalize();
      if (normal.dot(direction) > 0) normal.negate();
      direction = direction.clone().reflect(normal).normalize();
      origin = nearest.point.clone().add(direction.clone().multiplyScalar(.06));
      addSpark(nearest.point, 0x78f6ff);
      continue;
    }
    addSpark(nearest.point, 0xff657f);
    break;
  }

  targets.forEach(t => {
    const hit = activeThisFrame.has(t);
    t.userData.hit = hit;
  });
}

function findTargetHost(obj) {
  let cur = obj;
  while (cur) {
    if (targets.includes(cur)) return cur;
    cur = cur.parent;
  }
  return null;
}

function addLaserSegment(a, b, bounce) {
  const len = a.distanceTo(b);
  if (len < .02) return;
  const mid = a.clone().lerp(b, .5);
  const dir = b.clone().sub(a).normalize();
  const radius = .045 * Math.max(.5, state.power);
  const geo = new THREE.CylinderGeometry(radius, radius, len, 18, 1, true);
  const mesh = new THREE.Mesh(geo, materials.laser.clone());
  mesh.position.copy(mid);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0), dir);
  mesh.renderOrder = 5;
  laserGroup.add(mesh);
  const glow = new THREE.Mesh(new THREE.CylinderGeometry(radius*4, radius*4, len, 18, 1, true), materials.laserGlow.clone());
  glow.position.copy(mid); glow.quaternion.copy(mesh.quaternion); glow.renderOrder = 4; laserGroup.add(glow);
  if (bounce < 3) {
    const node = new THREE.Mesh(new THREE.SphereGeometry(radius * 4.5, 18, 10), materials.laserGlow.clone()); node.position.copy(a); laserGroup.add(node);
  }
}

function addSpark(p, color) {
  const s = new THREE.Mesh(new THREE.SphereGeometry(.12, 16, 8), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: .7, blending: THREE.AdditiveBlending }));
  s.position.copy(p); laserGroup.add(s);
}

function updatePuzzle(dt) {
  renderLaser();
  let active = 0;
  targets.forEach(t => {
    t.userData.charge += (t.userData.hit ? dt * 1.65 : -dt * .55);
    t.userData.charge = THREE.MathUtils.clamp(t.userData.charge, 0, 1);
    t.userData.activated = t.userData.charge > .82;
    if (t.userData.activated) active++;
    const k = t.userData.charge;
    t.userData.core.material.opacity = .14 + k * .76;
    t.userData.halo.material.opacity = .05 + k * .30;
    t.userData.torus.material.emissive = new THREE.Color(k > .82 ? 0x5effad : 0x071019);
    t.userData.torus.material.emissiveIntensity = .4 + k * 2.8;
    t.userData.torus.rotation.z += dt * (1.4 + k * 2.5);
  });
  els.targetsText.textContent = `${active}/${targets.length}`;
  if (!state.solved && targets.length && active === targets.length) {
    state.solved = true;
    openDoor();
    scheduleAutoAdvance();
  }
  if (state.solved) animateDoor(dt);
}

function openDoor() {
  doors.forEach(d => { d.userData.opened = true; const panel = d.userData.panel; if (panel) panel.material.emissive.setHex(0x0a4026); });
  updateStatus();
}

function scheduleAutoAdvance() {
  if (state.autoAdvanceTimeout) return;
  const last = state.levelIndex >= levels.length - 1;
  showToast(last ? 'Hoàn thành 10 màn! Bạn đã giải xong Master Chamber.' : 'Đã mở khóa! Tự chuyển sang màn tiếp theo sau 3 giây.');
  if (last) return;
  const next = state.levelIndex + 1;
  state.autoAdvanceTimeout = setTimeout(() => {
    state.autoAdvanceTimeout = null;
    loadLevel(next);
  }, 3000);
}

function animateDoor(dt) {
  doors.forEach(d => {
    const panel = d.userData.panel; if (!panel) return;
    panel.position.y = THREE.MathUtils.lerp(panel.position.y, 2.0, dt * 2.2);
    panel.material.emissiveIntensity = 1.4 + Math.sin(state.time * 5) * .3;
  });
}

function autoSolve() {
  const lv = levels[state.levelIndex];
  const mirrorById = new Map();
  selectable.forEach(obj => {
    if (obj.userData.type === 'mirror') mirrorById.set(obj.userData.label.replace('Gương ', ''), obj);
    if (obj.userData.type === 'blocker' && obj.userData.solutionP) obj.position.set(...obj.userData.solutionP);
    if (obj.userData.type === 'blocker' && obj.userData.solutionScale) obj.scale.set(...obj.userData.solutionScale);
  });
  const targetById = new Map(targets.map(t => [t.userData.label.replace('Cảm biến ', ''), t]));
  const pointOf = (id) => {
    if (id === 'S') return sources[0].getWorldPosition(new THREE.Vector3());
    if (mirrorById.has(id)) return mirrorById.get(id).getWorldPosition(new THREE.Vector3());
    if (targetById.has(id)) return targetById.get(id).getWorldPosition(new THREE.Vector3());
    return new THREE.Vector3();
  };
  if (lv.route && lv.route.length >= 2) {
    const p0 = pointOf(lv.route[0]);
    const p1 = pointOf(lv.route[1]);
    const dir = p1.clone().sub(p0); dir.y = 0; dir.normalize();
    if (sources[0]) {
      sources[0].userData.yaw = Math.atan2(-dir.z, dir.x);
      sources[0].userData.pitch = Math.asin(THREE.MathUtils.clamp(dir.y, -0.65, 0.65));
      applySourceHeadRotation(sources[0]);
    }
    for (let i = 1; i < lv.route.length - 1; i++) {
      const id = lv.route[i];
      const mirror = mirrorById.get(id);
      if (!mirror) continue;
      const prev = pointOf(lv.route[i - 1]);
      const cur = pointOf(lv.route[i]);
      const next = pointOf(lv.route[i + 1]);
      const incoming = cur.clone().sub(prev); incoming.y = 0; incoming.normalize();
      const outgoing = next.clone().sub(cur); outgoing.y = 0; outgoing.normalize();
      let normal = incoming.clone().sub(outgoing);
      if (normal.lengthSq() < 1e-4) normal = new THREE.Vector3(0,0,1);
      normal.normalize();
      mirror.rotation.y = Math.atan2(normal.x, normal.z);
    }
  }
  targets.forEach(t => { t.userData.charge = 0; t.userData.activated = false; });
  renderLaser(true);
  showToast('Đã căn chỉnh tự động theo đường đi laser của màn.');
}

function setCamera(pos, target) {
  camera.position.set(...pos);
  orbit.target.set(...target);
  camera.lookAt(orbit.target);
  orbit.update();
}

function setupUI() {
  levels.forEach((lv, i) => {
    const o = document.createElement('option'); o.value = String(i); o.textContent = lv.name; els.levelSelect.appendChild(o);
  });
  els.levelSelect.addEventListener('change', () => loadLevel(Number(els.levelSelect.value)));
  els.prevLevel.addEventListener('click', () => loadLevel(state.levelIndex - 1));
  els.nextLevel.addEventListener('click', () => loadLevel(state.levelIndex + 1));
  els.resetLevel.addEventListener('click', () => loadLevel(state.levelIndex));
  els.autoSolve.addEventListener('click', autoSolve);
  els.cameraMode.addEventListener('click', toggleCameraMode);
  els.autoTour.addEventListener('click', () => { state.autoTour = !state.autoTour; els.autoTour.classList.toggle('active', state.autoTour); showToast(state.autoTour ? 'Auto tour bật' : 'Auto tour tắt'); });
  els.toggleNight.addEventListener('click', () => setNight(!state.night));
  els.toggleWeather.addEventListener('click', toggleWeather);
  els.fovRange.addEventListener('input', () => { camera.fov = Number(els.fovRange.value); camera.updateProjectionMatrix(); els.fovText.textContent = `${camera.fov}°`; });
  els.powerRange.addEventListener('input', () => { state.power = Number(els.powerRange.value) / 100; els.powerText.textContent = `${els.powerRange.value}%`; });
  els.modeTranslate.addEventListener('click', () => setTransformMode('translate', true));
  els.modeRotate.addEventListener('click', () => setTransformMode('rotate', true));
  els.modeScale.addEventListener('click', () => setTransformMode('scale', true));
  els.rotLeft.addEventListener('click', () => rotateSelected(-15));
  els.rotRight.addEventListener('click', () => rotateSelected(15));
  els.focusSelected.addEventListener('click', () => focusSelected());
  els.modelInput.addEventListener('change', loadExternalModel);
  els.loadRobotSample?.addEventListener('click', () => loadSampleModel('robot'));
  els.loadCrystalSample?.addEventListener('click', () => loadSampleModel('crystal'));
  els.textureInput?.addEventListener('change', applyTextureFromBitmapFile);
  els.applySampleTexture?.addEventListener('click', applySelectedSampleTexture);
  els.clearTexture?.addEventListener('click', clearSelectedTexture);
  setTransformMode('translate');
}

function transformRuleFor(obj) {
  if (!obj) return { mode: 'translate', axes: [true, true, true], locked: true, msg: 'Chưa chọn đối tượng.' };
  const type = obj.userData.type;
  if (type === 'source') {
    return { mode: 'rotate', axes: [false, true, true], locked: false, msg: 'Nguồn laser: đế đứng yên, chỉ đầu phát xoay ngang Y và nâng/hạ Z. Phím Z/X xoay ngang, C/V nâng/hạ.' };
  }
  if (type === 'mirror') {
    return { mode: 'rotate', axes: [false, true, false], locked: false, msg: 'Gương bị khóa vị trí; chỉ được quay quanh trục Y để đổi hướng phản xạ.' };
  }
  if (type === 'blocker' && obj.userData.scalable) {
    const axis = (obj.userData.scaleAxis || 'x').toUpperCase();
    return { mode: 'scale', axes: [axis === 'X', false, axis === 'Z'], locked: false, msg: `Cổng khẩu độ dùng phép tỉ lệ theo trục ${axis}; không được tịnh tiến hoặc quay.` };
  }
  if (type === 'blocker' && obj.userData.movable) {
    return { mode: 'translate', axes: [true, false, true], locked: false, msg: 'Vật thể gameplay dạng khối cơ bản chỉ được tịnh tiến trên mặt sàn; không được xoay hoặc thay đổi tỉ lệ.' };
  }
  if (type === 'basicShape') {
    return { mode: 'free', axes: [true, true, true], locked: false, msg: 'Khối cơ bản: có thể tịnh tiến, quay và tỉ lệ khi được dùng ở khu demo hoặc model phụ; trong gameplay chính mỗi vật thể có luật riêng để tránh gian lận.' };
  }
  if (type === 'external') {
    return { mode: 'free', axes: [true, true, true], locked: false, msg: 'Model GLB/GLTF nạp từ file hoặc model mẫu: cho phép tịnh tiến, quay, tỉ lệ để demo chức năng load model.' };
  }
  return { mode: 'none', axes: [false, false, false], locked: true, msg: 'Đối tượng này là thành phần cố định của câu đố.' };
}

function applyTransformRule(rule) {
  transform.showX = rule.axes[0];
  transform.showY = rule.axes[1];
  transform.showZ = rule.axes[2];
}

function setTransformMode(mode, userRequested = false) {
  const rule = transformRuleFor(state.selected);
  if (state.selected && rule.mode !== 'none' && rule.mode !== 'free' && mode !== rule.mode) {
    if (userRequested) showToast(rule.msg);
    mode = rule.mode;
  }
  if (!state.selected && mode !== 'translate' && userRequested) {
    showToast('Chọn object trước. Trong puzzle: gương/source chỉ quay, hộp chỉ tịnh tiến.');
  }
  state.transformMode = mode;
  transform.setMode(mode);
  transform.setSpace(mode === 'rotate' ? 'local' : 'world');
  applyTransformRule(state.selected ? rule : { axes: [true, true, true] });
  els.modeTranslate.classList.toggle('active', mode === 'translate');
  els.modeRotate.classList.toggle('active', mode === 'rotate');
  els.modeScale.classList.toggle('active', mode === 'scale');
}

function enforceTransformRules() {
  const obj = state.selected;
  if (!obj) return;
  const type = obj.userData.type;
  if (type === 'source') {
    if (obj.userData.basePosition) obj.position.copy(obj.userData.basePosition);
    if (obj.userData.baseScale) obj.scale.copy(obj.userData.baseScale);
    if (obj.userData.baseRotation) obj.rotation.copy(obj.userData.baseRotation); else obj.rotation.set(0,0,0);
    const pivot = obj.userData.headPivot;
    if (pivot) {
      obj.userData.yaw = pivot.rotation.y;
      obj.userData.pitch = pivot.rotation.z;
    }
    applySourceHeadRotation(obj);
  } else if (type === 'mirror') {
    if (obj.userData.basePosition) obj.position.copy(obj.userData.basePosition);
    if (obj.userData.baseScale) obj.scale.copy(obj.userData.baseScale);
    obj.rotation.x = 0;
    obj.rotation.z = 0;
  } else if (type === 'blocker' && obj.userData.scalable) {
    if (obj.userData.basePosition) obj.position.copy(obj.userData.basePosition);
    if (obj.userData.baseRotation) obj.rotation.copy(obj.userData.baseRotation);
    const base = obj.userData.baseScale || new THREE.Vector3(1,1,1);
    const axis = obj.userData.scaleAxis || 'x';
    const current = axis === 'z' ? obj.scale.z : obj.scale.x;
    const clamped = THREE.MathUtils.clamp(current, obj.userData.minScale || .2, obj.userData.maxScale || 1.4);
    obj.scale.copy(base);
    if (axis === 'z') obj.scale.z = clamped; else obj.scale.x = clamped;
  } else if (type === 'blocker' && obj.userData.movable) {
    if (obj.userData.basePosition) obj.position.y = obj.userData.basePosition.y;
    if (obj.userData.baseRotation) obj.rotation.copy(obj.userData.baseRotation);
    if (obj.userData.baseScale) obj.scale.copy(obj.userData.baseScale);
    obj.position.x = THREE.MathUtils.clamp(obj.position.x, -ROOM.w / 2 + 1.3, ROOM.w / 2 - 1.3);
    obj.position.z = THREE.MathUtils.clamp(obj.position.z, -ROOM.d / 2 + 1.3, ROOM.d / 2 - 1.3);
  } else if (type === 'basicShape') {
    if (state.transformMode === 'translate') obj.userData.userTranslated = true;
    if (state.transformMode === 'rotate') obj.userData.userRotated = true;
    if (state.transformMode === 'scale') obj.userData.userScaled = true;
    obj.position.x = THREE.MathUtils.clamp(obj.position.x, -ROOM.w / 2 + .8, ROOM.w / 2 - .8);
    obj.position.y = THREE.MathUtils.clamp(obj.position.y, .25, 4.8);
    obj.position.z = THREE.MathUtils.clamp(obj.position.z, -ROOM.d / 2 + .8, ROOM.d / 2 - .8);
    obj.scale.x = THREE.MathUtils.clamp(obj.scale.x, .35, 2.2);
    obj.scale.y = THREE.MathUtils.clamp(obj.scale.y, .35, 2.2);
    obj.scale.z = THREE.MathUtils.clamp(obj.scale.z, .35, 2.2);
  } else if (type === 'external') {
    obj.position.x = THREE.MathUtils.clamp(obj.position.x, -ROOM.w / 2 + .8, ROOM.w / 2 - .8);
    obj.position.y = THREE.MathUtils.clamp(obj.position.y, .0, 5.0);
    obj.position.z = THREE.MathUtils.clamp(obj.position.z, -ROOM.d / 2 + .8, ROOM.d / 2 - .8);
    obj.scale.x = THREE.MathUtils.clamp(obj.scale.x, .25, 2.8);
    obj.scale.y = THREE.MathUtils.clamp(obj.scale.y, .25, 2.8);
    obj.scale.z = THREE.MathUtils.clamp(obj.scale.z, .25, 2.8);
  } else {
    if (obj.userData.basePosition) obj.position.copy(obj.userData.basePosition);
    if (obj.userData.baseScale) obj.scale.copy(obj.userData.baseScale);
  }
}


function rotateSelected(deg, axis = 'yaw') {
  if (!state.selected) return showToast('Hãy chọn gương hoặc nguồn laser trước.');
  const type = state.selected.userData.type;
  if (type === 'source') {
    if (axis === 'pitch') {
      state.selected.userData.pitch = (state.selected.userData.pitch || 0) + deg * DEG;
      showToast(deg > 0 ? 'Nâng đầu laser lên' : 'Hạ đầu laser xuống');
    } else {
      state.selected.userData.yaw = (state.selected.userData.yaw || 0) + deg * DEG;
    }
    applySourceHeadRotation(state.selected);
  } else if (type === 'mirror') {
    if (axis === 'pitch') return showToast('Gương chỉ quay ngang quanh trục Y.');
    state.selected.rotation.y += deg * DEG;
  } else {
    return showToast('Chỉ gương và nguồn laser mới được quay. Hộp tịnh tiến, cổng tím dùng tỉ lệ.');
  }
  enforceTransformRules();
  renderLaser(true);
  updateObjectInfo(state.selected);
}


function focusSelected() {
  if (!state.selected) return;
  const box = new THREE.Box3().setFromObject(state.selected);
  const center = box.getCenter(new THREE.Vector3());
  orbit.target.copy(center);
  camera.position.copy(center).add(new THREE.Vector3(6, 4, 7));
  camera.lookAt(center); orbit.update();
}

function toggleCameraMode() {
  state.walkMode = !state.walkMode;
  orbit.enabled = !state.walkMode;
  els.cameraMode.classList.toggle('active', state.walkMode);
  els.modeText.textContent = state.walkMode ? 'Walk' : 'Orbit';
  showToast(state.walkMode ? 'Walk mode: dùng WASD + Q/E' : 'Orbit mode');
}

function setNight(on) {
  state.night = on;
  const fogColor = on ? 0x040711 : 0x08111f;
  scene.background.setHex(fogColor);
  scene.fog.color.setHex(fogColor);
  ambient.intensity = on ? 0.72 : 1.8;
  sunLight.intensity = on ? 0.12 : 3.4;
  moonLight.intensity = on ? 1.4 : 0;
  spotA.intensity = on ? 220 : 120;
  spotB.intensity = on ? 150 : 80;
  els.toggleNight.classList.toggle('active', on);
}

function toggleWeather() {
  const modes = ['Clear', 'Rain', 'Fog'];
  const idx = modes.indexOf(state.weather);
  state.weather = modes[(idx + 1) % modes.length];
  scene.fog.near = state.weather === 'Fog' ? 10 : 30;
  scene.fog.far = state.weather === 'Fog' ? 40 : 88;
  rainDrops.forEach(r => { r.material.opacity = state.weather === 'Rain' ? .72 : 0; });
  els.weatherText.textContent = state.weather;
  showToast(`Thời tiết: ${state.weather}`);
}

const sampleModels = {
  robot: {
    url: './assets/models/robot_sample.glb',
    label: 'Robot mẫu GLB',
    pos: new THREE.Vector3(-11.8, 0.05, 6.55),
    scale: 1.05,
    info: 'Model robot mẫu được nạp từ assets/models/robot_sample.glb bằng GLTFLoader. Có thể chọn, tịnh tiến, quay, tỉ lệ để chứng minh chức năng load model 3D.'
  },
  crystal: {
    url: './assets/models/crystal_sample.glb',
    label: 'Tinh thể năng lượng mẫu GLB',
    pos: new THREE.Vector3(-9.8, 0.05, 6.55),
    scale: 1.0,
    info: 'Model tinh thể mẫu được nạp từ assets/models/crystal_sample.glb bằng GLTFLoader. Đây là model mẫu thứ hai kèm project, dùng để demo load model mà không cần file bên ngoài.'
  }
};

function loadDefaultSampleModels() {
  loadSampleModel('robot', true);
  loadSampleModel('crystal', true);
}

function prepareLoadedModel(obj, cfg, sourceLabel) {
  obj.position.copy(cfg.pos || new THREE.Vector3(0, .05, 8.3));
  obj.scale.setScalar(cfg.scale || 1);
  obj.name = cfg.label || sourceLabel;
  obj.traverse(child => {
    if (child.isMesh) {
      child.castShadow = true;
      child.receiveShadow = true;
      child.userData.decorOnly = true;
    }
  });
  obj.userData = {
    type: 'external',
    label: cfg.label || sourceLabel,
    info: cfg.info || 'Model GLB/GLTF được nạp bằng GLTFLoader để chứng minh chức năng load model 3D.',
    textureLabel: 'vật liệu từ file GLB/GLTF'
  };
  levelGroup.add(obj);
  selectable.push(obj);

  const label = makeTextSprite(obj.userData.label, { size: 25, scale: .55, color: '#dffaff', bg: 'rgba(5,13,24,.72)' });
  label.position.set(0, 2.25, 0);
  label.userData.isLabel = true;
  obj.add(label);
  animated.push({ obj, type: 'externalSpin', offset: Math.random() * 6 });
  return obj;
}

function loadSampleModel(kind, silent = false) {
  const cfg = sampleModels[kind];
  if (!cfg) return;
  loader.load(cfg.url, (gltf) => {
    const obj = prepareLoadedModel(gltf.scene, cfg, cfg.label);
    if (!silent) {
      selectObject(obj);
      showToast(`Đã load ${cfg.label} từ assets/models.`);
    }
  }, undefined, (err) => {
    console.error(err);
    if (!silent) showToast(`Không load được model mẫu: ${cfg.label}. Kiểm tra thư mục assets/models.`);
  });
}

function loadExternalModel(e) {
  const file = e.target.files?.[0];
  if (!file) return;
  const url = URL.createObjectURL(file);
  const cfg = {
    label: file.name,
    pos: new THREE.Vector3(0, .05, 8.3),
    scale: 1.15,
    info: 'Model GLB/GLTF nạp thêm từ máy người dùng bằng GLTFLoader. Có thể chọn, tịnh tiến, quay, tỉ lệ để demo chức năng load model.'
  };
  loader.load(url, (gltf) => {
    const obj = prepareLoadedModel(gltf.scene, cfg, file.name);
    selectObject(obj);
    showToast(`Đã load model: ${file.name}`);
    URL.revokeObjectURL(url);
    els.modelInput.value = '';
  }, undefined, (err) => {
    console.error(err);
    showToast('Không load được model. Hãy thử file .glb/.gltf khác.');
    URL.revokeObjectURL(url);
    els.modelInput.value = '';
  });
}

function onPointerDown(e) {
  if (e.target.closest('.panel') || e.target.closest('.bottom-help')) return;
  mouse.x = (e.clientX / window.innerWidth) * 2 - 1;
  mouse.y = -(e.clientY / window.innerHeight) * 2 + 1;
  raycaster.camera = camera;
  raycaster.near = 0;
  raycaster.far = Infinity;
  raycaster.setFromCamera(mouse, camera);
  const hits = raycaster.intersectObjects(selectable, true).filter(h => !h.object.userData.isLabel);
  if (!hits.length) return;
  let obj = hits[0].object;
  while (obj.parent && !selectable.includes(obj)) obj = obj.parent;
  if (selectable.includes(obj)) selectObject(obj);
}

function selectObject(obj) {
  state.selected = obj;
  const rule = transformRuleFor(obj);
  if (rule.locked) {
    transform.detach();
  } else {
    transform.attach(obj.userData.controlObject || obj);
    setTransformMode(rule.mode === 'free' ? state.transformMode : rule.mode);
    applyTransformRule(rule);
  }
  updateObjectInfo(obj);
  updateStatus();
}

function updateObjectInfo(obj) {
  if (!obj) {
    els.objectInfo.innerHTML = '<strong>Chưa chọn đối tượng</strong><p>Click vào object trong phòng thí nghiệm để xem thông tin.</p>';
    return;
  }
  const t = obj.userData.type || 'object';
  const p = obj.position;
  const rule = transformRuleFor(obj);
  let extra = '';
  if (t === 'source') extra = `<p><b>Góc đầu phát:</b> ngang=${(((obj.userData.yaw || 0) / DEG) % 360).toFixed(0)}°, nâng/hạ=${((obj.userData.pitch || 0) / DEG).toFixed(0)}°</p>`;
  if (t === 'blocker') extra += `<p><b>Khối hình:</b> ${obj.userData.shapeName || shapeDisplayName(obj.userData.shape || 'box')}</p>`;
  if (t === 'blocker' && obj.userData.scalable) extra += `<p><b>Tỉ lệ hiện tại:</b> x=${obj.scale.x.toFixed(2)}, z=${obj.scale.z.toFixed(2)}</p>`;
  if (t === 'basicShape') extra += `<p><b>Texture:</b> ${obj.userData.textureLabel || 'texture thủ tục mặc định'}</p><p><b>Mini-lab:</b> ${obj.userData.userTranslated ? 'Tịnh tiến ✓ ' : ''}${obj.userData.userRotated ? 'Quay ✓ ' : ''}${obj.userData.userScaled ? 'Tỉ lệ ✓ ' : ''}${obj.userData.customTexture ? 'Texture ✓' : ''}</p>`;
  els.objectInfo.innerHTML = `<strong>${obj.userData.label || obj.name || 'Object'}</strong><p>${obj.userData.info || 'Đối tượng trong scene 3D.'}</p><p><b>Loại:</b> ${t}</p><p><b>Luật tương tác:</b> ${rule.msg}</p><p><b>Vị trí:</b> x=${p.x.toFixed(1)}, y=${p.y.toFixed(1)}, z=${p.z.toFixed(1)}</p>${extra}`;
}

function updateMissionUI() {
  const lv = levels[state.levelIndex];
  els.levelTitle.textContent = lv.name;
  els.levelDescription.textContent = lv.desc;
  els.objectiveList.innerHTML = '';
  lv.targets.forEach((t, i) => {
    const div = document.createElement('div'); div.className = 'objective'; div.id = `objective-${i}`; div.innerHTML = `<span class="dot"></span> Sạc cảm biến ${t.id}`; els.objectiveList.appendChild(div);
  });
  const door = document.createElement('div'); door.className = 'objective'; door.id = 'objective-door'; door.innerHTML = '<span class="dot"></span> Mở cửa thoát'; els.objectiveList.appendChild(door);
  const shapes = document.createElement('div'); shapes.className = 'objective bonus done'; shapes.id = 'objective-shapes'; shapes.innerHTML = '<span class="dot"></span> Khối hình cơ bản được tích hợp trực tiếp vào gameplay'; els.objectiveList.appendChild(shapes);
}

function updateObjectives() {
  targets.forEach((t, i) => { const el = $(`objective-${i}`); if (el) el.classList.toggle('done', t.userData.activated); });
  const door = $('objective-door'); if (door) door.classList.toggle('done', state.solved);
  const shapes = $('objective-shapes'); if (shapes) shapes.classList.add('done');
}

function updateStatus() {
  els.selectedText.textContent = state.selected ? (state.selected.userData.label || state.selected.name || 'Object') : 'None';
  els.doorText.textContent = state.solved ? 'Opened' : 'Locked';
  els.modeText.textContent = state.walkMode ? 'Walk' : 'Orbit';
  els.weatherText.textContent = state.weather;
}

function onKeyDown(e) {
  state.keys.add(e.code);
  if (e.code === 'Escape') { state.selected = null; transform.detach(); updateObjectInfo(null); updateStatus(); }
  if (e.code === 'KeyR') loadLevel(state.levelIndex);
  if (e.code === 'KeyF') focusSelected();
  if (e.code === 'KeyZ') rotateSelected(-15, 'yaw');
  if (e.code === 'KeyX') rotateSelected(15, 'yaw');
  if (e.code === 'KeyC') rotateSelected(8, 'pitch');
  if (e.code === 'KeyV') rotateSelected(-8, 'pitch');
  if (e.code === 'KeyT') applySelectedSampleTexture();
}


function updateWalk(dt) {
  if (!state.walkMode) return;
  const speed = (state.keys.has('ShiftLeft') || state.keys.has('ShiftRight')) ? 9.5 : 5.2;
  const forward = new THREE.Vector3(); camera.getWorldDirection(forward); forward.y = 0; forward.normalize();
  const right = new THREE.Vector3().crossVectors(forward, camera.up).normalize().negate();
  const delta = new THREE.Vector3();
  if (state.keys.has('KeyW')) delta.add(forward);
  if (state.keys.has('KeyS')) delta.sub(forward);
  if (state.keys.has('KeyA')) delta.sub(right);
  if (state.keys.has('KeyD')) delta.add(right);
  if (state.keys.has('KeyQ')) delta.y -= .65;
  if (state.keys.has('KeyE')) delta.y += .65;
  if (delta.lengthSq() > 0) {
    delta.normalize().multiplyScalar(speed * dt);
    camera.position.add(delta); orbit.target.add(delta);
  }
}

function updateAutoTour(dt) {
  if (!state.autoTour) return;
  const t = state.time * .18;
  const radius = 24;
  camera.position.x = Math.cos(t) * radius;
  camera.position.z = Math.sin(t) * radius;
  camera.position.y = 11 + Math.sin(t * 1.7) * 2;
  camera.lookAt(0, 1.8, 0);
  orbit.target.set(0, 1.8, 0); orbit.update();
}

function updateAnimations(dt) {
  animated.forEach(a => {
    if (a.type === 'pulse') {
      const s = 1 + Math.sin(state.time * 3 + a.offset) * .18;
      a.obj.scale.setScalar(s);
      a.obj.material.opacity = .45 + Math.sin(state.time * 2.5 + a.offset) * .22;
    }
    if (a.type === 'galleryFloat' && a.obj !== state.selected) {
      a.obj.position.y = (a.baseY || .85) + Math.sin(state.time * 1.3 + a.offset) * .055;
    }
    if (a.type === 'externalSpin' && a.obj !== state.selected) {
      a.obj.rotation.y += dt * 0.22;
    }
    if (a.type === 'spinRing') {
      a.obj.rotation.z += dt * .9;
    }
  });
  particleGroup.rotation.y += dt * .1;
  rainDrops.forEach(r => {
    if (state.weather !== 'Rain') return;
    const arr = r.geometry.attributes.position.array;
    for (let i=1; i<arr.length; i+=3) { arr[i] -= dt * 8; if (arr[i] < 0) arr[i] = Math.random()*16+2; }
    r.geometry.attributes.position.needsUpdate = true;
  });
  labelGroup.children.concat(levelGroup.children).forEach(child => faceLabels(child));
}

function faceLabels(obj) {
  obj.traverse?.(c => { if (c.isSprite) c.quaternion.copy(camera.quaternion); });
}

function drawMinimap() {
  const c = els.minimap; const ctx = c.getContext('2d'); const w = c.width, h = c.height;
  ctx.clearRect(0,0,w,h);
  ctx.fillStyle = '#071321'; ctx.fillRect(0,0,w,h);
  ctx.strokeStyle = 'rgba(117,231,255,.12)'; ctx.lineWidth = 1;
  for (let x=0; x<w; x+=24) { ctx.beginPath(); ctx.moveTo(x,0); ctx.lineTo(x,h); ctx.stroke(); }
  for (let y=0; y<h; y+=24) { ctx.beginPath(); ctx.moveTo(0,y); ctx.lineTo(w,y); ctx.stroke(); }
  ctx.strokeStyle = 'rgba(255,220,109,.85)'; ctx.lineWidth = 2.4; ctx.strokeRect(8,8,w-16,h-16);
  const map = (v) => [8 + (v.x + ROOM.w/2) / ROOM.w * (w-16), 8 + (v.z + ROOM.d/2) / ROOM.d * (h-16)];
  currentSegments.forEach(seg => { const a = map(seg[0]), b = map(seg[1]); ctx.strokeStyle='rgba(117,231,255,.95)'; ctx.lineWidth=2; ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke(); });
  const dot = (v, color, size=5) => { const p=map(v); ctx.fillStyle=color; ctx.beginPath(); ctx.arc(p[0],p[1],size,0,Math.PI*2); ctx.fill(); };
  sources.forEach(o => dot(o.position, '#75e7ff', 5));
  targets.forEach(o => dot(o.position, o.userData.activated ? '#5effad' : '#ff657f', 5));
  selectable.filter(o => o.userData.type==='mirror').forEach(o => dot(o.position, '#ffdc6d', 4));
  blockers.forEach(o => { if (o.userData.type === 'blocker') dot(o.position, '#b9c3ce', 3.5); });
  dot(camera.position, '#ffffff', 5);
  ctx.fillStyle='#d9f7ff'; ctx.font='bold 11px Arial'; ctx.fillText('Camera', ...map(camera.position).map((n,i)=>n+(i?4:8)));
}

function animate() {
  const dt = Math.min(clock.getDelta(), .05);
  state.time += dt;
  state.frameCount++;
  state.fpsTimer += dt;
  if (state.fpsTimer >= .5) { state.fps = Math.round(state.frameCount / state.fpsTimer); state.frameCount = 0; state.fpsTimer = 0; els.fpsText.textContent = String(state.fps); }
  updateWalk(dt); updateAutoTour(dt); updateAnimations(dt); updatePuzzle(dt); updateGalleryTasks(); updateObjectives(); drawMinimap(); updateStatus();
  orbit.update();
  renderer.render(scene, camera);
  requestAnimationFrame(animate);
}

function resize() {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
}

function showToast(msg) {
  els.toast.textContent = msg;
  els.toast.classList.remove('hidden');
  clearTimeout(state.lastToast);
  state.lastToast = setTimeout(() => els.toast.classList.add('hidden'), 2600);
}

window.addEventListener('error', (e) => {
  console.error(e.error || e.message);
  if (els.loading) {
    els.loading.querySelector('.loading-subtitle').textContent = 'Có lỗi JavaScript. Hãy mở F12 → Console và gửi ảnh lỗi.';
  }
});

init();

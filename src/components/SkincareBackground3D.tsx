import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

interface SkincareBackground3DProps {
  skinType: string;
  categoryName: string;
  routineActive: boolean;
}

interface MoodPalette {
  accentHex: number;
  secondaryHex: number;
  serumHex: number;
  floatSpeed: number;
}

const MOOD_PALETTES: Record<string, MoodPalette> = {
  Semua: { accentHex: 0xf472b6, secondaryHex: 0xc084fc, serumHex: 0xfbcfe8, floatSpeed: 1.0 },
  Normal: { accentHex: 0xf472b6, secondaryHex: 0xd8b4fe, serumHex: 0xfde68a, floatSpeed: 0.95 },
  Berminyak: { accentHex: 0x67e8f9, secondaryHex: 0xa7f3d0, serumHex: 0xa5f3fc, floatSpeed: 1.15 },
  Kering: { accentHex: 0x93c5fd, secondaryHex: 0xe9d5ff, serumHex: 0xbfdbfe, floatSpeed: 0.85 },
  Kombinasi: { accentHex: 0xe879f9, secondaryHex: 0x93c5fd, serumHex: 0xf5d0fe, floatSpeed: 1.05 },
  Sensitif: { accentHex: 0x86efac, secondaryHex: 0xf9a8d4, serumHex: 0xdcfce7, floatSpeed: 0.78 },
  Berjerawat: { accentHex: 0x5eead4, secondaryHex: 0xc4b5fd, serumHex: 0x99f6e4, floatSpeed: 1.12 },
  Routine: { accentHex: 0xdb2777, secondaryHex: 0x9333ea, serumHex: 0xf9a8d4, floatSpeed: 1.25 },
};

// Pre-allocated math helpers outside render loop (zero GC)
const _dummy = new THREE.Object3D();
const _targetAccent = new THREE.Color();
const _targetSecondary = new THREE.Color();
const _targetSerum = new THREE.Color();
const _tmpColor = new THREE.Color();

function detectSoftwareWebGL(): boolean {
  try {
    const probeCanvas = document.createElement('canvas');
    const gl = probeCanvas.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function createProceduralLabelTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createLinearGradient(0, 0, 512, 256);
    grad.addColorStop(0, '#FFFDFD');
    grad.addColorStop(0.55, '#FDF2F6');
    grad.addColorStop(1, '#F5F3FF');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 256);

    ctx.strokeStyle = '#DB2777';
    ctx.lineWidth = 3;
    ctx.strokeRect(18, 18, 476, 220);

    ctx.fillStyle = '#1F1926';
    ctx.font = '600 44px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText('GLOWCARE', 256, 118);

    ctx.fillStyle = '#9333EA';
    ctx.font = '500 20px sans-serif';
    ctx.fillText('CLINICAL PASTEL SERIES · SKINCARE', 256, 162);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Composite 7-part procedural Serum Dropper Bottle Group
 */
function buildSerumBottleGroup(
  glassMat: THREE.MeshPhysicalMaterial,
  metalMat: THREE.MeshStandardMaterial,
  siliconeMat: THREE.MeshStandardMaterial,
  serumMat: THREE.MeshPhysicalMaterial,
  labelMat: THREE.MeshStandardMaterial
): THREE.Group {
  const group = new THREE.Group();

  // 1. Lathe outer frosted bottle silhouette
  const outerProfile = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.62, 0.0),
    new THREE.Vector2(0.68, 0.08),
    new THREE.Vector2(0.68, 1.38),
    new THREE.Vector2(0.62, 1.56),
    new THREE.Vector2(0.3, 1.72),
    new THREE.Vector2(0.3, 1.95),
    new THREE.Vector2(0.24, 1.95),
    new THREE.Vector2(0.24, 1.7),
    new THREE.Vector2(0.0, 1.7),
  ];
  const bottleGeo = new THREE.LatheGeometry(outerProfile, 36);
  const bottleMesh = new THREE.Mesh(bottleGeo, glassMat);
  bottleMesh.renderOrder = 3;
  group.add(bottleMesh);

  // 2. Inner tinted serum essence core
  const serumGeo = new THREE.CylinderGeometry(0.54, 0.54, 1.15, 28);
  const serumMesh = new THREE.Mesh(serumGeo, serumMat);
  serumMesh.position.y = 0.68;
  serumMesh.renderOrder = 1;
  group.add(serumMesh);

  // 3. Curved wrap label band
  const labelGeo = new THREE.CylinderGeometry(0.692, 0.692, 0.82, 36, 1, true, -1.35, 2.7);
  const labelMesh = new THREE.Mesh(labelGeo, labelMat);
  labelMesh.position.y = 0.78;
  group.add(labelMesh);

  // 4. Anodized metallic collar ring
  const collarGeo = new THREE.CylinderGeometry(0.35, 0.37, 0.28, 32);
  const collarMesh = new THREE.Mesh(collarGeo, metalMat);
  collarMesh.position.y = 1.96;
  group.add(collarMesh);

  // 5. Fine chamfered trim ring
  const trimGeo = new THREE.TorusGeometry(0.355, 0.024, 12, 32);
  const trimMesh = new THREE.Mesh(trimGeo, metalMat);
  trimMesh.rotation.x = Math.PI / 2;
  trimMesh.position.y = 1.83;
  group.add(trimMesh);

  // 6. Soft silicone dropper bulb
  const bulbProfile = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.23, 0.0),
    new THREE.Vector2(0.24, 0.36),
    new THREE.Vector2(0.18, 0.56),
    new THREE.Vector2(0.0, 0.62),
  ];
  const bulbGeo = new THREE.LatheGeometry(bulbProfile, 28);
  const bulbMesh = new THREE.Mesh(bulbGeo, siliconeMat);
  bulbMesh.position.y = 2.08;
  group.add(bulbMesh);

  // 7. Inner glass dropper pipette tube
  const pipetteGeo = new THREE.CylinderGeometry(0.045, 0.028, 1.25, 16);
  const pipetteMesh = new THREE.Mesh(pipetteGeo, glassMat);
  pipetteMesh.position.y = 1.15;
  pipetteMesh.renderOrder = 2;
  group.add(pipetteMesh);

  // Center vertically for clean ambient rotation
  bottleMesh.parent?.position.set(0, 0, 0);
  return group;
}

/**
 * Composite 6-part procedural Skincare Cream Jar Group
 */
function buildCreamJarGroup(
  glassMat: THREE.MeshPhysicalMaterial,
  metalMat: THREE.MeshStandardMaterial,
  lidMat: THREE.MeshStandardMaterial,
  creamMat: THREE.MeshStandardMaterial
): THREE.Group {
  const group = new THREE.Group();

  // 1. Frosted base vessel
  const jarProfile = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.76, 0.0),
    new THREE.Vector2(0.84, 0.09),
    new THREE.Vector2(0.84, 0.68),
    new THREE.Vector2(0.74, 0.78),
    new THREE.Vector2(0.0, 0.78),
  ];
  const jarGeo = new THREE.LatheGeometry(jarProfile, 36);
  const jarMesh = new THREE.Mesh(jarGeo, glassMat);
  jarMesh.renderOrder = 3;
  group.add(jarMesh);

  // 2. Inner whipped moisturizer core
  const creamGeo = new THREE.CylinderGeometry(0.68, 0.68, 0.5, 28);
  const creamMesh = new THREE.Mesh(creamGeo, creamMat);
  creamMesh.position.y = 0.34;
  creamMesh.renderOrder = 1;
  group.add(creamMesh);

  // 3. Metallic neck seal ring
  const sealGeo = new THREE.TorusGeometry(0.76, 0.032, 12, 36);
  const sealMesh = new THREE.Mesh(sealGeo, metalMat);
  sealMesh.rotation.x = Math.PI / 2;
  sealMesh.position.y = 0.76;
  group.add(sealMesh);

  // 4. Satin pastel jar cap
  const capGeo = new THREE.CylinderGeometry(0.81, 0.82, 0.28, 36);
  const capMesh = new THREE.Mesh(capGeo, lidMat);
  capMesh.position.y = 0.92;
  group.add(capMesh);

  // 5. Embossed top bevel disk
  const topDiskGeo = new THREE.CylinderGeometry(0.62, 0.74, 0.05, 32);
  const topDiskMesh = new THREE.Mesh(topDiskGeo, metalMat);
  topDiskMesh.position.y = 1.08;
  group.add(topDiskMesh);

  // 6. Base cushion ring
  const footGeo = new THREE.TorusGeometry(0.68, 0.025, 10, 32);
  const footMesh = new THREE.Mesh(footGeo, metalMat);
  footMesh.rotation.x = Math.PI / 2;
  footMesh.position.y = 0.02;
  group.add(footMesh);

  return group;
}

/**
 * Composite 4-part Botanical Essence Molecule Ring
 */
function buildEssenceMoleculeGroup(
  coreMat: THREE.MeshPhysicalMaterial,
  ringMat: THREE.MeshStandardMaterial,
  nodeMat: THREE.MeshStandardMaterial
): THREE.Group {
  const group = new THREE.Group();

  const core = new THREE.Mesh(new THREE.IcosahedronGeometry(0.42, 2), coreMat);
  group.add(core);

  const ring1 = new THREE.Mesh(new THREE.TorusGeometry(0.78, 0.018, 12, 48), ringMat);
  ring1.rotation.x = Math.PI / 3;
  group.add(ring1);

  const ring2 = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.014, 12, 48), ringMat);
  ring2.rotation.y = Math.PI / 4;
  ring2.rotation.x = -Math.PI / 5;
  group.add(ring2);

  const nodeGeo = new THREE.SphereGeometry(0.11, 16, 16);
  const nodeA = new THREE.Mesh(nodeGeo, nodeMat);
  nodeA.position.set(0.78, 0, 0);
  ring1.add(nodeA);

  const nodeB = new THREE.Mesh(nodeGeo, nodeMat);
  nodeB.position.set(-0.95, 0, 0);
  ring2.add(nodeB);

  return group;
}

export const SkincareBackground3D: React.FC<SkincareBackground3DProps> = ({
  skinType,
  categoryName,
  routineActive,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const moodRef = useRef({ skinType, categoryName, routineActive });

  useEffect(() => {
    moodRef.current = { skinType, categoryName, routineActive };
  }, [skinType, categoryName, routineActive]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    let disposed = false;
    const isSoftwareGl = detectSoftwareWebGL();

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        alpha: true,
        powerPreference: 'high-performance',
      });
    } catch {
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);
    renderer.setClearColor(0xfdfbfc, 0);
    renderer.shadowMap.enabled = false; // Ambient pastel background keeps shadows off for clean typography readability

    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0xfdfbfc, 0.032);

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;
    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 80);
    camera.position.set(0, 0.4, 11.5);

    // Mandatory RoomEnvironment studio reflections
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTex = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    pmremGenerator.dispose();

    // Warm/cool studio lighting rig
    const hemiLight = new THREE.HemisphereLight(0xf3e8ff, 0xfce7f3, 1.1);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff5f8, 1.5);
    keyLight.position.set(6, 9, 7);
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0xd8b4fe, 0.9);
    rimLight.position.set(-7, 4, -5);
    scene.add(rimLight);

    // Materials library (distinct roughness & metalness contrast)
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      roughness: 0.14,
      metalness: 0.02,
      transmission: isSoftwareGl ? 0 : 0.72,
      transparent: true,
      opacity: isSoftwareGl ? 0.36 : 0.88,
      ior: 1.5,
      thickness: 0.8,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08,
      depthWrite: false,
      envMapIntensity: 1.2,
    });

    const metalMat = new THREE.MeshStandardMaterial({
      color: 0xf4a6c6,
      metalness: 0.88,
      roughness: 0.22,
      envMapIntensity: 1.25,
    });

    const siliconeMat = new THREE.MeshStandardMaterial({
      color: 0xf5d0fe,
      metalness: 0.0,
      roughness: 0.65,
    });

    const serumMat = new THREE.MeshPhysicalMaterial({
      color: 0xfbcfe8,
      emissive: 0xf472b6,
      emissiveIntensity: 0.16,
      roughness: 0.15,
      metalness: 0.05,
      clearcoat: 0.9,
      transparent: true,
      opacity: 0.9,
    });

    const labelTex = createProceduralLabelTexture();
    labelTex.anisotropy = renderer.capabilities.getMaxAnisotropy();
    const labelMat = new THREE.MeshStandardMaterial({
      map: labelTex,
      roughness: 0.45,
      metalness: 0.05,
    });

    const lidMat = new THREE.MeshStandardMaterial({
      color: 0xfce7f3,
      roughness: 0.32,
      metalness: 0.12,
    });

    const creamMat = new THREE.MeshStandardMaterial({
      color: 0xfff8fb,
      emissive: 0xe9d5ff,
      emissiveIntensity: 0.12,
      roughness: 0.55,
      metalness: 0.0,
    });

    const ringMat = new THREE.MeshStandardMaterial({
      color: 0xc084fc,
      metalness: 0.75,
      roughness: 0.25,
    });

    const nodeMat = new THREE.MeshStandardMaterial({
      color: 0xf472b6,
      emissive: 0xf472b6,
      emissiveIntensity: 0.25,
      roughness: 0.2,
      metalness: 0.35,
    });

    // Place composite skincare models in ambient outer flanks
    const bottleGroup = buildSerumBottleGroup(glassMat, metalMat, siliconeMat, serumMat, labelMat);
    bottleGroup.position.set(4.9, -0.3, -1.6);
    bottleGroup.scale.setScalar(1.05);
    scene.add(bottleGroup);

    const jarGroup = buildCreamJarGroup(glassMat, metalMat, lidMat, creamMat);
    jarGroup.position.set(-5.1, -1.5, -2.2);
    jarGroup.scale.setScalar(1.0);
    scene.add(jarGroup);

    const moleculeGroup = buildEssenceMoleculeGroup(serumMat, ringMat, nodeMat);
    moleculeGroup.position.set(-4.3, 2.35, -3.2);
    moleculeGroup.scale.setScalar(0.95);
    scene.add(moleculeGroup);

    // InstancedMesh hydration micro-droplets (42 floating pearl/botanical beads)
    const DROPLET_COUNT = 42;
    const dropletGeo = new THREE.SphereGeometry(0.16, 18, 18);
    const dropletMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      roughness: 0.12,
      metalness: 0.08,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08,
      transparent: true,
      opacity: 0.78,
    });
    const droplets = new THREE.InstancedMesh(dropletGeo, dropletMat, DROPLET_COUNT);
    droplets.frustumCulled = false;

    const dropletMeta = Array.from({ length: DROPLET_COUNT }, (_, i) => {
      const side = i % 2 === 0 ? -1 : 1;
      const baseX = side * (2.6 + ((i * 37) % 45) * 0.11);
      const baseY = -4.5 + ((i * 53) % 90) * 0.1;
      const baseZ = -6.0 + ((i * 19) % 50) * 0.09;
      const scale = 0.45 + ((i * 23) % 100) * 0.0085;
      const phase = i * 0.72;
      const speed = 0.35 + ((i * 13) % 10) * 0.04;
      const isSecondary = i % 3 === 0;
      return { baseX, baseY, baseZ, scale, phase, speed, isSecondary };
    });

    for (let i = 0; i < DROPLET_COUNT; i++) {
      _tmpColor.setHex(dropletMeta[i].isSecondary ? 0xc084fc : 0xf472b6);
      droplets.setColorAt(i, _tmpColor);
    }
    if (droplets.instanceColor) droplets.instanceColor.needsUpdate = true;
    scene.add(droplets);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // Smooth parallax & scroll tracking
    const pointerTarget = { x: 0, y: 0 };
    const pointerSmooth = { x: 0, y: 0 };
    let scrollFactor = 0;

    const onPointerMove = (e: PointerEvent) => {
      const nx = (e.clientX / Math.max(1, window.innerWidth)) * 2 - 1;
      const ny = (e.clientY / Math.max(1, window.innerHeight)) * 2 - 1;
      pointerTarget.x = THREE.MathUtils.clamp(nx, -1, 1);
      pointerTarget.y = THREE.MathUtils.clamp(ny, -1, 1);
    };

    const onScroll = () => {
      const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      scrollFactor = THREE.MathUtils.clamp(window.scrollY / maxScroll, 0, 1);
    };

    const onResize = () => {
      if (!container) return;
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      camera.aspect = w / Math.max(1, h);
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };

    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onResize);
    onScroll();

    const currentAccent = new THREE.Color(0xf472b6);
    const currentSecondary = new THREE.Color(0xc084fc);
    const currentSerum = new THREE.Color(0xfbcfe8);
    let currentSpeed = 1.0;

    const clock = new THREE.Clock();
    let frameId = 0;
    let elapsedAccum = 0;

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync ? gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0) : null;
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const state = sync && gl.getSyncParameter ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync && gl.deleteSync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    function tick() {
      if (disposed) return;

      const delta = Math.min(clock.getDelta(), 0.1);
      if (document.hidden) {
        if (isSoftwareGl) frameId = window.setTimeout(tick, 180);
        else frameId = requestAnimationFrame(tick);
        return;
      }

      const mood = moodRef.current;
      const paletteKey = mood.routineActive
        ? 'Routine'
        : MOOD_PALETTES[mood.skinType]
        ? mood.skinType
        : 'Semua';
      const targetPalette = MOOD_PALETTES[paletteKey];

      // Smoothly damp colors & motion speed when user changes skincare filter or routine builder
      const dampAlpha = 1 - Math.exp(-3.2 * delta);
      _targetAccent.setHex(targetPalette.accentHex);
      _targetSecondary.setHex(targetPalette.secondaryHex);
      _targetSerum.setHex(targetPalette.serumHex);

      currentAccent.lerp(_targetAccent, dampAlpha);
      currentSecondary.lerp(_targetSecondary, dampAlpha);
      currentSerum.lerp(_targetSerum, dampAlpha);
      currentSpeed = THREE.MathUtils.damp(currentSpeed, targetPalette.floatSpeed, 3.2, delta);

      elapsedAccum += delta * currentSpeed;
      const t = elapsedAccum;

      // Apply live contextual colors
      serumMat.color.copy(currentSerum);
      serumMat.emissive.copy(currentAccent);
      ringMat.color.copy(currentSecondary);
      nodeMat.color.copy(currentAccent);
      nodeMat.emissive.copy(currentAccent);

      // Update pointer & camera parallax with exponential damping
      pointerSmooth.x = THREE.MathUtils.damp(pointerSmooth.x, pointerTarget.x, 4.5, delta);
      pointerSmooth.y = THREE.MathUtils.damp(pointerSmooth.y, pointerTarget.y, 4.5, delta);

      const targetCamX = pointerSmooth.x * 0.55;
      const targetCamY = 0.4 - pointerSmooth.y * 0.35 - scrollFactor * 1.4;
      camera.position.x = THREE.MathUtils.damp(camera.position.x, targetCamX, 4.0, delta);
      camera.position.y = THREE.MathUtils.damp(camera.position.y, targetCamY, 4.0, delta);
      camera.lookAt(0, -scrollFactor * 0.9, -1.5);

      // Responsive hide/shift on narrow mobile viewports so bottles stay framed in outer flanks
      const isCompact = (container?.clientWidth || window.innerWidth) < 920;
      const flankScale = isCompact ? 0.65 : 1.0;

      // Animate Bottle Group
      bottleGroup.position.x = (isCompact ? 2.8 : 4.9) + pointerSmooth.x * 0.25;
      bottleGroup.position.y = -0.35 + Math.sin(t * 0.9) * 0.24 - scrollFactor * 1.6;
      bottleGroup.rotation.y = t * 0.28 + pointerSmooth.x * 0.2;
      bottleGroup.rotation.z = Math.sin(t * 0.65) * 0.08 - 0.12;
      bottleGroup.scale.setScalar(1.05 * flankScale);

      // Animate Cream Jar Group
      jarGroup.position.x = (isCompact ? -2.7 : -5.1) - pointerSmooth.x * 0.2;
      jarGroup.position.y = -1.35 + Math.cos(t * 0.8) * 0.22 - scrollFactor * 0.9;
      jarGroup.rotation.y = -t * 0.24 + pointerSmooth.x * 0.18;
      jarGroup.rotation.x = 0.24 + Math.sin(t * 0.5) * 0.06;
      jarGroup.scale.setScalar(1.0 * flankScale);

      // Animate Essence Molecule Group
      moleculeGroup.position.x = (isCompact ? -2.4 : -4.3) + pointerSmooth.x * 0.18;
      moleculeGroup.position.y = 2.15 + Math.sin(t * 1.1 + 1.2) * 0.22 - scrollFactor * 1.2;
      moleculeGroup.rotation.x = t * 0.32;
      moleculeGroup.rotation.y = t * 0.42;
      moleculeGroup.scale.setScalar((mood.routineActive ? 1.12 : 0.95) * flankScale);

      // Animate Instanced Hydration Micro-Droplets
      for (let i = 0; i < DROPLET_COUNT; i++) {
        const m = dropletMeta[i];
        const yLoop = ((m.baseY + t * m.speed + 5) % 10) - 5;
        _dummy.position.set(
          m.baseX + Math.sin(t * 0.7 + m.phase) * 0.28 + pointerSmooth.x * 0.15,
          yLoop - scrollFactor * 0.8,
          m.baseZ
        );
        _dummy.scale.setScalar(m.scale * (0.92 + Math.sin(t * 1.4 + m.phase) * 0.08));
        _dummy.updateMatrix();
        droplets.setMatrixAt(i, _dummy.matrix);

        _tmpColor.copy(m.isSecondary ? currentSecondary : currentAccent);
        droplets.setColorAt(i, _tmpColor);
      }
      droplets.instanceMatrix.needsUpdate = true;
      if (droplets.instanceColor) droplets.instanceColor.needsUpdate = true;

      renderer.render(scene, camera);

      if (isSoftwareGl) afterDraw(tick);
      else frameId = requestAnimationFrame(tick);
    }

    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onResize);

      scene.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh || (obj as THREE.InstancedMesh).isInstancedMesh) {
          const mesh = obj as THREE.Mesh;
          mesh.geometry?.dispose();
          if (Array.isArray(mesh.material)) {
            mesh.material.forEach((m) => m.dispose());
          } else {
            mesh.material?.dispose();
          }
        }
      });

      labelTex.dispose();
      envTex.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  return (
    <div
      ref={mountRef}
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden"
      aria-hidden="true"
    />
  );
};

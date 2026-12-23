/**
 * lightingRig.js - Spatial lighting rig: overhead truss ring, floor stage
 * ring with radial grid, six soft volumetric-style beams, and the floating
 * crystal prism centerpiece with orbiting rings.
 * Copyright (c) 2026 G&R Mad Lab 42 LLC - MIT License
 *
 * All geometry and textures are generated in code. No image files.
 * Every music-reactive brightness comes from the SafetyLimiter output.
 */

import * as THREE from "three";

/** Cool-toned palettes only (blue / indigo / violet / cyan). */
export const PALETTES = {
  nebula: {
    label: "Nebula Blue-Violet",
    beam: [0x4f6bff, 0x9a5cff, 0x6a4bff],
    core: 0xb59cff,
    prism: 0x6f7bff,
    ring: [0x5aa8ff, 0xa070ff, 0x7f8cff],
    truss: 0x3a3f8f,
    floor: 0x4d6bff,
    line: 0x7a86ff,
    clouds: [0x3b4dff, 0x8a4dff, 0x5f6dff, 0xb060ff],
  },
  aurora: {
    label: "Aurora Cyan",
    beam: [0x2fe0ff, 0x3f8cff, 0x6a7bff],
    core: 0xa8f4ff,
    prism: 0x4fc8ff,
    ring: [0x3fe6ff, 0x4f9dff, 0x8fb8ff],
    truss: 0x1f4f7f,
    floor: 0x2fb8ff,
    line: 0x5fd8ff,
    clouds: [0x1fa8d8, 0x3f7bff, 0x2fd0e8, 0x6a6bff],
  },
  indigo: {
    label: "Deep Indigo",
    beam: [0x3a36c8, 0x5a3fd8, 0x2f4fd0],
    core: 0x9a8cff,
    prism: 0x4a48d8,
    ring: [0x5a5aff, 0x7a5aff, 0x4a6aff],
    truss: 0x23236a,
    floor: 0x3a3ad0,
    line: 0x6a62e0,
    clouds: [0x2a2a9a, 0x4a2fb0, 0x2f3fb0, 0x5a3fc0],
  },
};
export const PALETTE_ORDER = ["nebula", "aurora", "indigo"];

/** Vertical alpha gradient for beams: bright at the source, fading to the floor. */
function makeBeamTexture() {
  const w = 4, h = 128;
  const canvas = document.createElement("canvas");
  canvas.width = w; canvas.height = h;
  const ctx = canvas.getContext("2d");
  const img = ctx.createImageData(w, h);
  for (let y = 0; y < h; y++) {
    // CanvasTexture flipY=true: canvas top row maps to v=1 (cone top / apex).
    const v = 1 - y / (h - 1);
    const fromApex = Math.pow(v, 1.3);
    const endFade = THREE.MathUtils.smoothstep(v, 0.0, 0.12);
    const a = fromApex * endFade;
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      img.data[i] = 255; img.data[i + 1] = 255; img.data[i + 2] = 255;
      img.data[i + 3] = Math.round(255 * a);
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  return tex;
}

/**
 * Build the lighting rig.
 * @param {THREE.Scene} scene
 * @param {object} [opts]
 * @param {THREE.Vector3} [opts.center] stage centre (prism floats above it)
 * @param {import('./safety.js').SafetyLimiter} [opts.limiter]
 */
export function createLightingRig(scene, opts = {}) {
  const center = opts.center ?? new THREE.Vector3(0, 0, -3.2);
  const limiter = opts.limiter ?? null;

  const group = new THREE.Group();
  group.name = "lightingRig";
  group.position.copy(center);

  const beamTex = makeBeamTexture();

  // ---------------------------------------------------------- overhead truss
  const trussHeight = 5.4;
  const trussRadius = 3.4;
  const trussMat = new THREE.MeshStandardMaterial({
    color: 0x3a3f8f, metalness: 0.6, roughness: 0.35, emissive: 0x1a1a55, emissiveIntensity: 0.6,
  });
  const truss = new THREE.Mesh(new THREE.TorusGeometry(trussRadius, 0.07, 8, 64), trussMat);
  truss.rotation.x = Math.PI / 2;
  truss.position.y = trussHeight;
  group.add(truss);

  const trussOuter = new THREE.Mesh(new THREE.TorusGeometry(trussRadius + 0.28, 0.035, 6, 64), trussMat);
  trussOuter.rotation.x = Math.PI / 2;
  trussOuter.position.y = trussHeight + 0.12;
  group.add(trussOuter);

  // Small cross braces between the two truss rings.
  const braceVerts = [];
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    braceVerts.push(
      Math.cos(a) * trussRadius, trussHeight, Math.sin(a) * trussRadius,
      Math.cos(a + 0.13) * (trussRadius + 0.28), trussHeight + 0.12, Math.sin(a + 0.13) * (trussRadius + 0.28)
    );
  }
  const braceGeo = new THREE.BufferGeometry();
  braceGeo.setAttribute("position", new THREE.Float32BufferAttribute(braceVerts, 3));
  group.add(new THREE.LineSegments(braceGeo, new THREE.LineBasicMaterial({ color: 0x4a52b0, transparent: true, opacity: 0.7 })));

  // ---------------------------------------------------------- floor stage
  const floorGroup = new THREE.Group();
  const floorMat = new THREE.MeshBasicMaterial({ color: 0x4d6bff, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false });
  const floorRing = new THREE.Mesh(new THREE.RingGeometry(3.9, 4.0, 96), floorMat);
  floorRing.rotation.x = -Math.PI / 2;
  floorRing.position.y = 0.01;
  floorGroup.add(floorRing);

  const floorRing2Mat = floorMat.clone();
  floorRing2Mat.opacity = 0.3;
  const floorRing2 = new THREE.Mesh(new THREE.RingGeometry(2.3, 2.35, 80), floorRing2Mat);
  floorRing2.rotation.x = -Math.PI / 2;
  floorRing2.position.y = 0.01;
  floorGroup.add(floorRing2);

  const gridVerts = [];
  const spokes = 36;
  for (let i = 0; i < spokes; i++) {
    const a = (i / spokes) * Math.PI * 2;
    gridVerts.push(Math.cos(a) * 2.35, 0.005, Math.sin(a) * 2.35, Math.cos(a) * 7.5, 0.005, Math.sin(a) * 7.5);
  }
  for (const r of [5.2, 6.4, 7.5]) {
    const seg = 96;
    for (let i = 0; i < seg; i++) {
      const a0 = (i / seg) * Math.PI * 2, a1 = ((i + 1) / seg) * Math.PI * 2;
      gridVerts.push(Math.cos(a0) * r, 0.005, Math.sin(a0) * r, Math.cos(a1) * r, 0.005, Math.sin(a1) * r);
    }
  }
  const gridGeo = new THREE.BufferGeometry();
  gridGeo.setAttribute("position", new THREE.Float32BufferAttribute(gridVerts, 3));
  const gridMat = new THREE.LineBasicMaterial({ color: 0x3d4fd0, transparent: true, opacity: 0.42, blending: THREE.AdditiveBlending, depthWrite: false });
  floorGroup.add(new THREE.LineSegments(gridGeo, gridMat));

  // Dark stage disc so the floor reads as a surface in VR.
  const stageDisc = new THREE.Mesh(
    new THREE.CircleGeometry(7.6, 64),
    new THREE.MeshBasicMaterial({ color: 0x05061a, transparent: true, opacity: 0.85 })
  );
  stageDisc.rotation.x = -Math.PI / 2;
  stageDisc.position.y = 0.0;
  floorGroup.add(stageDisc);
  group.add(floorGroup);

  // ---------------------------------------------------------- light beams
  const beamCount = 6;
  const beamLength = 5.6;
  const beams = [];
  for (let i = 0; i < beamCount; i++) {
    const a = (i / beamCount) * Math.PI * 2 + Math.PI / beamCount;
    const pivot = new THREE.Group();
    pivot.position.set(Math.cos(a) * trussRadius, trussHeight - 0.05, Math.sin(a) * trussRadius);

    // Cone apex at top: translate so the apex sits at the pivot.
    const geo = new THREE.ConeGeometry(0.85, beamLength, 20, 1, true);
    geo.translate(0, -beamLength / 2, 0);
    const mat = new THREE.MeshBasicMaterial({
      color: 0x6a4bff,
      map: beamTex,
      transparent: true,
      opacity: 0.22,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const cone = new THREE.Mesh(geo, mat);
    pivot.add(cone);

    // Fixture head glow at the source.
    const head = new THREE.Mesh(
      new THREE.SphereGeometry(0.11, 10, 8),
      new THREE.MeshBasicMaterial({ color: 0xaab4ff })
    );
    pivot.add(head);

    // Resting aim: tilted inward toward the prism.
    pivot.userData.baseTilt = 0.32;
    pivot.userData.angle = a;
    pivot.userData.phase = i * 1.047;
    pivot.lookAt(new THREE.Vector3(Math.cos(a) * (trussRadius + 1), trussHeight, Math.sin(a) * (trussRadius + 1)));
    group.add(pivot);
    beams.push({ pivot, cone, mat, head });
  }

  // ---------------------------------------------------------- crystal prism
  const prismGroup = new THREE.Group();
  const prismY = 1.75;
  prismGroup.position.y = prismY;

  const prismMat = new THREE.MeshStandardMaterial({
    color: 0x6f7bff,
    emissive: 0x3a3fb0,
    emissiveIntensity: 0.7,
    metalness: 0.2,
    roughness: 0.15,
    flatShading: true,
    transparent: true,
    opacity: 0.82,
  });
  const prism = new THREE.Mesh(new THREE.OctahedronGeometry(0.72, 0), prismMat);
  prism.scale.set(1, 1.45, 1);
  prismGroup.add(prism);

  const halo = new THREE.LineSegments(
    new THREE.EdgesGeometry(new THREE.OctahedronGeometry(0.86, 0)),
    new THREE.LineBasicMaterial({ color: 0xb0b8ff, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending })
  );
  halo.scale.set(1, 1.45, 1);
  prismGroup.add(halo);

  const coreMat = new THREE.MeshBasicMaterial({ color: 0xb59cff, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false });
  const core = new THREE.Mesh(new THREE.IcosahedronGeometry(0.26, 1), coreMat);
  prismGroup.add(core);

  // Soft glow sprite behind the core.
  const glowCanvas = document.createElement("canvas");
  glowCanvas.width = glowCanvas.height = 128;
  {
    const ctx = glowCanvas.getContext("2d");
    const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, "rgba(255,255,255,0.9)");
    g.addColorStop(0.35, "rgba(255,255,255,0.25)");
    g.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
  }
  const coreGlow = new THREE.Sprite(new THREE.SpriteMaterial({
    map: new THREE.CanvasTexture(glowCanvas), color: 0x8f8cff, transparent: true, opacity: 0.6,
    blending: THREE.AdditiveBlending, depthWrite: false,
  }));
  coreGlow.scale.set(2.6, 2.6, 1);
  prismGroup.add(coreGlow);

  // Three tilted orbiting rings.
  const rings = [];
  const ringTilts = [
    [Math.PI / 2.3, 0.2, 0],
    [Math.PI / 1.8, 0, 0.9],
    [Math.PI / 2.8, 1.2, 0.4],
  ];
  for (let i = 0; i < 3; i++) {
    const holder = new THREE.Group();
    holder.rotation.set(...ringTilts[i]);
    const mat = new THREE.MeshBasicMaterial({ color: 0x7f8cff, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false });
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.15 + i * 0.22, 0.018 + i * 0.004, 6, 96), mat);
    ring.rotation.x = Math.PI / 2;
    holder.add(ring);
    holder.userData.speed = (i % 2 === 0 ? 1 : -1) * (0.18 + i * 0.07);
    prismGroup.add(holder);
    rings.push({ holder, ring, mat });
  }
  group.add(prismGroup);

  // Lights for the standard materials (cheap: one hemi + one point).
  const hemi = new THREE.HemisphereLight(0x7f8cff, 0x080820, 0.9);
  group.add(hemi);
  const point = new THREE.PointLight(0x9a8cff, 6, 12, 2);
  point.position.set(0, prismY, 0);
  group.add(point);

  scene.add(group);

  // ---------------------------------------------------------- palette state
  let currentName = "nebula";
  const target = {
    beams: [new THREE.Color(), new THREE.Color(), new THREE.Color()],
    core: new THREE.Color(), prism: new THREE.Color(),
    rings: [new THREE.Color(), new THREE.Color(), new THREE.Color()],
    truss: new THREE.Color(), floor: new THREE.Color(),
  };
  function loadTarget(name) {
    const p = PALETTES[name] ?? PALETTES.nebula;
    p.beam.forEach((c, i) => target.beams[i].set(c));
    target.core.set(p.core); target.prism.set(p.prism);
    p.ring.forEach((c, i) => target.rings[i].set(c));
    target.truss.set(p.truss); target.floor.set(p.floor);
  }
  loadTarget(currentName);
  beams.forEach((b, i) => b.mat.color.copy(target.beams[i % 3]));
  coreMat.color.copy(target.core);
  prismMat.color.copy(target.prism);
  rings.forEach((r, i) => r.mat.color.copy(target.rings[i]));

  function setPalette(name) {
    if (!PALETTES[name]) return currentName;
    currentName = name;
    loadTarget(name);
    return currentName;
  }
  function cyclePalette() {
    const idx = PALETTE_ORDER.indexOf(currentName);
    return setPalette(PALETTE_ORDER[(idx + 1) % PALETTE_ORDER.length]);
  }

  let time = 0;
  const safeColor = new THREE.Color();

  /**
   * @param {number} dt seconds
   * @param {{bass:number, mid:number, high:number, energy:number, beatPulse:number}} f safety-limited features
   */
  function update(dt, f) {
    time += dt;
    const bass = f.bass ?? 0, mid = f.mid ?? 0, pulse = f.beatPulse ?? 0, energy = f.energy ?? 0;
    const k = Math.min(1, dt * 1.2); // slow colour crossfade on palette change (~1 s)

    beams.forEach((b, i) => {
      const ud = b.pivot.userData;
      // Smooth sweeping: slow sway around the inward aim, alternating phase.
      const sway = Math.sin(time * 0.35 + ud.phase) * 0.38;
      const nod = Math.sin(time * 0.22 + ud.phase * 0.7) * 0.12;
      const inward = new THREE.Vector3(-Math.cos(ud.angle), 0, -Math.sin(ud.angle));
      const tangent = new THREE.Vector3(-Math.sin(ud.angle), 0, Math.cos(ud.angle));
      b.pivot.rotation.set(0, 0, 0);
      b.pivot.quaternion.identity();
      const dir = new THREE.Vector3(0, -1, 0)
        .addScaledVector(inward, ud.baseTilt + nod)
        .addScaledVector(tangent, sway)
        .normalize();
      b.pivot.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), dir);

      // Gentle pulse: opacity swells with bass/pulse (already slew-limited).
      const breathe = 0.5 + 0.5 * Math.sin(time * 0.5 + ud.phase);
      b.mat.opacity = 0.12 + 0.16 * bass + 0.08 * pulse + 0.04 * breathe;

      safeColor.copy(b.mat.color).lerp(target.beams[i % 3], k);
      if (limiter) limiter.limitColor(safeColor, dt);
      b.mat.color.copy(safeColor);
      b.head.material.color.copy(safeColor).lerp(new THREE.Color(0xffffff), 0.35);
    });

    // Prism motion: slow spin, gentle float, breathing scale.
    prismGroup.position.y = prismY + Math.sin(time * 0.6) * 0.12;
    prism.rotation.y += dt * (0.25 + 0.25 * mid);
    prism.rotation.x = Math.sin(time * 0.3) * 0.15;
    halo.rotation.copy(prism.rotation);
    const s = 1 + 0.06 * pulse + 0.04 * bass;
    prism.scale.set(s, 1.45 * s, s);
    halo.scale.set(s * 1.0, 1.45 * s, s);

    core.rotation.y -= dt * 0.5;
    coreMat.opacity = 0.65 + 0.3 * energy;
    coreGlow.material.opacity = 0.35 + 0.35 * energy + 0.1 * pulse;
    const gs = 2.3 + 0.8 * bass;
    coreGlow.scale.set(gs, gs, 1);

    rings.forEach((r, i) => {
      r.holder.rotation.y += dt * r.holder.userData.speed * (1 + 0.6 * mid);
      r.mat.opacity = 0.55 + 0.35 * (i === 1 ? mid : energy);
      safeColor.copy(r.mat.color).lerp(target.rings[i], k);
      if (limiter) limiter.limitColor(safeColor, dt);
      r.mat.color.copy(safeColor);
    });

    safeColor.copy(coreMat.color).lerp(target.core, k);
    if (limiter) limiter.limitColor(safeColor, dt);
    coreMat.color.copy(safeColor);
    coreGlow.material.color.copy(safeColor);
    prismMat.color.lerp(target.prism, k);
    prismMat.emissive.copy(prismMat.color).multiplyScalar(0.6);
    point.color.copy(coreMat.color);

    trussMat.color.lerp(target.truss, k);
    trussMat.emissive.copy(trussMat.color).multiplyScalar(0.5);
    floorMat.color.lerp(target.floor, k);
    floorRing2Mat.color.copy(floorMat.color);
    gridMat.color.copy(floorMat.color);
    floorMat.opacity = 0.4 + 0.3 * bass;
    floorRing2Mat.opacity = 0.2 + 0.25 * pulse;
  }

  return {
    group, update, setPalette, cyclePalette,
    getPalette: () => currentName,
    prismGroup,
  };
}

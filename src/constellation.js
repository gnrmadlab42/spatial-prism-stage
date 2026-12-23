/**
 * constellation.js - Procedural starfield dome, constellation line clusters
 * and drifting nebula clouds for Spatial Prism Stage.
 * Copyright (c) 2026 G&R Mad Lab 42 LLC - MIT License
 *
 * All geometry and textures are generated in code. No image files.
 */

import * as THREE from "three";

/** Small deterministic PRNG so the sky is stable between reloads. */
function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Soft radial glow sprite drawn on a canvas (white core, transparent edge). */
export function makeGlowTexture(size = 128, softness = 1.8) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d");
  const img = ctx.createImageData(size, size);
  const half = size / 2;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (x + 0.5 - half) / half;
      const dy = (y + 0.5 - half) / half;
      const d = Math.min(1, Math.sqrt(dx * dx + dy * dy));
      const a = Math.pow(1 - d, softness);
      const i = (y * size + x) * 4;
      img.data[i] = 255; img.data[i + 1] = 255; img.data[i + 2] = 255;
      img.data[i + 3] = Math.round(255 * a);
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Star colour palette: ice blue, soft violet, warm white, with weights.
const STAR_COLORS = [
  { c: new THREE.Color(0.72, 0.84, 1.0), w: 0.4 },
  { c: new THREE.Color(0.78, 0.68, 1.0), w: 0.3 },
  { c: new THREE.Color(1.0, 0.95, 0.88), w: 0.2 },
  { c: new THREE.Color(0.6, 0.92, 1.0), w: 0.1 },
];

function pickStarColor(r) {
  let acc = 0;
  for (const s of STAR_COLORS) {
    acc += s.w;
    if (r <= acc) return s.c;
  }
  return STAR_COLORS[0].c;
}

/** Point on a dome (upper hemisphere plus a little below the horizon). */
function domePoint(rand, radius, minY = -0.15) {
  const u = rand();
  const y = minY + (1 - minY) * u;
  const theta = rand() * Math.PI * 2;
  const r = Math.sqrt(Math.max(0, 1 - y * y));
  return new THREE.Vector3(Math.cos(theta) * r * radius, y * radius, Math.sin(theta) * r * radius);
}

/**
 * Build the constellation dome and add it to the scene.
 * @param {THREE.Scene} scene
 * @param {object} [opts]
 * @returns {{ group: THREE.Group, update: Function, setPalette: Function }}
 */
export function createConstellationDome(scene, opts = {}) {
  const rand = mulberry32(opts.seed ?? 4242);
  const radius = opts.radius ?? 48;
  const starCount = opts.starCount ?? 2200;
  const clusterCount = opts.clusterCount ?? 9;

  const group = new THREE.Group();
  group.name = "constellationDome";

  // ---------------------------------------------------------- background dome
  // Large inward-facing sphere with a vertical gradient: deep indigo at the
  // horizon fading to near-black blue overhead.
  const domeGeo = new THREE.SphereGeometry(radius * 1.15, 24, 16);
  const domeColors = [];
  const top = new THREE.Color(0x02030c);
  const mid = new THREE.Color(0x0a0a2e);
  const horizon = new THREE.Color(0x1a1250);
  const pos = domeGeo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const h = THREE.MathUtils.clamp(pos.getY(i) / (radius * 1.15), -1, 1);
    const c = h > 0.25 ? mid.clone().lerp(top, (h - 0.25) / 0.75) : horizon.clone().lerp(mid, (h + 1) / 1.25);
    domeColors.push(c.r, c.g, c.b);
  }
  domeGeo.setAttribute("color", new THREE.Float32BufferAttribute(domeColors, 3));
  const dome = new THREE.Mesh(
    domeGeo,
    new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, depthWrite: false, fog: false })
  );
  dome.renderOrder = -10;
  group.add(dome);

  // ---------------------------------------------------------- starfield
  const glow = makeGlowTexture(64, 1.6);
  const starPos = new Float32Array(starCount * 3);
  const starCol = new Float32Array(starCount * 3);
  const starBase = new Float32Array(starCount * 3);
  const starPhase = new Float32Array(starCount);
  const starSpeed = new Float32Array(starCount);

  for (let i = 0; i < starCount; i++) {
    const p = domePoint(rand, radius);
    starPos.set([p.x, p.y, p.z], i * 3);
    const c = pickStarColor(rand());
    const bright = 0.45 + 0.55 * Math.pow(rand(), 2.0);
    starBase.set([c.r * bright, c.g * bright, c.b * bright], i * 3);
    starCol.set([c.r * bright, c.g * bright, c.b * bright], i * 3);
    starPhase[i] = rand() * Math.PI * 2;
    starSpeed[i] = 0.4 + rand() * 0.9; // slow twinkle, well under 1 Hz
  }

  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute("position", new THREE.BufferAttribute(starPos, 3));
  starGeo.setAttribute("color", new THREE.BufferAttribute(starCol, 3));
  const stars = new THREE.Points(
    starGeo,
    new THREE.PointsMaterial({
      size: 0.55,
      map: glow,
      vertexColors: true,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      sizeAttenuation: true,
    })
  );
  group.add(stars);

  // ---------------------------------------------------------- constellations
  // Clusters of brighter "anchor" stars joined by faint line segments.
  const lineVerts = [];
  const lineCols = [];
  const anchorPos = [];
  const anchorCol = [];
  const lineColor = new THREE.Color(0x6f7dff);

  for (let k = 0; k < clusterCount; k++) {
    const center = domePoint(rand, radius * 0.985, 0.05);
    const n = 5 + Math.floor(rand() * 4);
    const pts = [];
    // Local tangent frame around the cluster centre.
    const normal = center.clone().normalize();
    const tangent = new THREE.Vector3(0, 1, 0).cross(normal);
    if (tangent.lengthSq() < 1e-4) tangent.set(1, 0, 0);
    tangent.normalize();
    const bitangent = normal.clone().cross(tangent).normalize();
    const spread = 4.5 + rand() * 4.0;

    for (let j = 0; j < n; j++) {
      const a = rand() * Math.PI * 2;
      const d = (0.25 + 0.75 * rand()) * spread;
      const p = center.clone()
        .addScaledVector(tangent, Math.cos(a) * d)
        .addScaledVector(bitangent, Math.sin(a) * d)
        .normalize()
        .multiplyScalar(radius * 0.985);
      pts.push(p);
      anchorPos.push(p.x, p.y, p.z);
      const c = pickStarColor(rand());
      anchorCol.push(c.r, c.g, c.b);
    }

    // Connect each star to its nearest neighbour(s) -> a chain-like figure.
    const used = new Set();
    for (let j = 0; j < n; j++) {
      let best = -1;
      let bestD = Infinity;
      for (let m = 0; m < n; m++) {
        if (m === j) continue;
        const key = Math.min(j, m) + "-" + Math.max(j, m);
        if (used.has(key)) continue;
        const dd = pts[j].distanceToSquared(pts[m]);
        if (dd < bestD) { bestD = dd; best = m; }
      }
      if (best >= 0) {
        used.add(Math.min(j, best) + "-" + Math.max(j, best));
        lineVerts.push(pts[j].x, pts[j].y, pts[j].z, pts[best].x, pts[best].y, pts[best].z);
        for (let e = 0; e < 2; e++) lineCols.push(lineColor.r, lineColor.g, lineColor.b);
      }
    }
    // One closing link for a more geometric shape.
    if (n > 3) {
      lineVerts.push(pts[0].x, pts[0].y, pts[0].z, pts[n - 1].x, pts[n - 1].y, pts[n - 1].z);
      for (let e = 0; e < 2; e++) lineCols.push(lineColor.r, lineColor.g, lineColor.b);
    }
  }

  const lineGeo = new THREE.BufferGeometry();
  lineGeo.setAttribute("position", new THREE.Float32BufferAttribute(lineVerts, 3));
  lineGeo.setAttribute("color", new THREE.Float32BufferAttribute(lineCols, 3));
  const lineMat = new THREE.LineBasicMaterial({
    vertexColors: true,
    transparent: true,
    opacity: 0.38,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const lines = new THREE.LineSegments(lineGeo, lineMat);
  group.add(lines);

  const anchorGeo = new THREE.BufferGeometry();
  anchorGeo.setAttribute("position", new THREE.Float32BufferAttribute(anchorPos, 3));
  anchorGeo.setAttribute("color", new THREE.Float32BufferAttribute(anchorCol, 3));
  const anchors = new THREE.Points(
    anchorGeo,
    new THREE.PointsMaterial({
      size: 1.25,
      map: glow,
      vertexColors: true,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  );
  group.add(anchors);

  // ---------------------------------------------------------- nebula clouds
  const nebulaTints = [new THREE.Color(0x3b4dff), new THREE.Color(0x8a4dff), new THREE.Color(0x2fc6ff), new THREE.Color(0xb060ff)];
  const nebulaTex = makeGlowTexture(128, 2.6);
  const clouds = [];
  const cloudCount = opts.cloudCount ?? 14;
  for (let i = 0; i < cloudCount; i++) {
    const tint = nebulaTints[i % nebulaTints.length];
    const mat = new THREE.SpriteMaterial({
      map: nebulaTex,
      color: tint,
      transparent: true,
      opacity: 0.16 + rand() * 0.1,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const s = new THREE.Sprite(mat);
    const p = domePoint(rand, radius * 0.9, -0.05);
    s.position.copy(p);
    const scale = 18 + rand() * 22;
    s.scale.set(scale, scale * (0.6 + rand() * 0.5), 1);
    s.material.rotation = rand() * Math.PI;
    s.userData.drift = 0.3 + rand() * 0.6;
    s.userData.phase = rand() * Math.PI * 2;
    s.userData.baseOpacity = mat.opacity;
    clouds.push(s);
    group.add(s);
  }

  scene.add(group);

  let time = 0;
  const tmpColor = new THREE.Color();

  /**
   * Per-frame update.
   * @param {number} dt seconds
   * @param {{high:number, energy:number}} f safety-limited features
   */
  function update(dt, f) {
    time += dt;
    group.rotation.y += dt * 0.006; // very gentle sky drift

    // Subtle twinkle: colour brightness modulation at < 1.3 Hz per star,
    // depth grows slightly with the (already limited) high band.
    const depth = 0.12 + 0.18 * (f.high ?? 0);
    const col = starGeo.attributes.color.array;
    for (let i = 0; i < starCount; i++) {
      const tw = 1 - depth + depth * (0.5 + 0.5 * Math.sin(time * starSpeed[i] + starPhase[i]));
      const b = i * 3;
      col[b] = starBase[b] * tw;
      col[b + 1] = starBase[b + 1] * tw;
      col[b + 2] = starBase[b + 2] * tw;
    }
    starGeo.attributes.color.needsUpdate = true;

    lineMat.opacity = 0.3 + 0.18 * (f.high ?? 0);

    for (const c of clouds) {
      const breathe = 0.5 + 0.5 * Math.sin(time * 0.15 * c.userData.drift + c.userData.phase);
      c.material.opacity = c.userData.baseOpacity * (0.75 + 0.35 * breathe) * (0.9 + 0.25 * (f.energy ?? 0));
      c.material.rotation += dt * 0.01 * c.userData.drift;
    }
  }

  /** Tint constellation lines and clouds toward a palette. */
  function setPalette(palette) {
    tmpColor.set(palette.line);
    lineMat.color.set(0xffffff);
    const lc = lineGeo.attributes.color;
    for (let i = 0; i < lc.count; i++) lc.setXYZ(i, tmpColor.r, tmpColor.g, tmpColor.b);
    lc.needsUpdate = true;
    clouds.forEach((c, i) => c.material.color.set(palette.clouds[i % palette.clouds.length]));
  }

  return { group, update, setPalette };
}

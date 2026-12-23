/**
 * main.js - Spatial Prism Stage entry point.
 * Copyright (c) 2026 G&R Mad Lab 42 LLC - MIT License
 *
 * Desktop: orbit camera with optional auto-orbit.
 * PICO Browser / WebXR: immersive VR with the stage placed around the viewer.
 */

import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { VRButton } from "three/addons/webxr/VRButton.js";

import { SafetyLimiter } from "./safety.js";
import { AudioEngine } from "./audio.js";
import { createConstellationDome } from "./constellation.js";
import { createLightingRig, PALETTES } from "./lightingRig.js";

const STAGE_CENTER = new THREE.Vector3(0, 0, -3.2);

const $ = (id) => document.getElementById(id);
const banner = $("banner");
function showBanner(msg, isError = false) {
  banner.textContent = msg;
  banner.classList.toggle("error", isError);
  banner.hidden = false;
}
function setStatus(msg) {
  $("status").textContent = msg || "";
}

function webglAvailable() {
  try {
    const c = document.createElement("canvas");
    return !!(window.WebGLRenderingContext && (c.getContext("webgl2") || c.getContext("webgl")));
  } catch (_) {
    return false;
  }
}

function boot() {
  if (!webglAvailable()) {
    showBanner("Sorry, this browser cannot show 3D graphics (WebGL is not available).", true);
    return;
  }

  // ------------------------------------------------------------ renderer
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
  } catch (err) {
    showBanner("Could not start 3D graphics: " + (err && err.message ? err.message : err), true);
    return;
  }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2)); // cap for mobile VR / cheap phones
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.xr.enabled = true;
  renderer.xr.setReferenceSpaceType("local-floor");
  $("app").appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x02030c);

  const camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.05, 200);
  camera.position.set(0, 2.6, 7.6);

  // The XR rig holds the camera so we can place the viewer comfortably.
  const rig = new THREE.Group();
  rig.add(camera);
  scene.add(rig);

  // ------------------------------------------------------------ controls
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.copy(STAGE_CENTER).setY(2.3);
  controls.enableDamping = true;
  controls.dampingFactor = 0.06;
  controls.minDistance = 1.5;
  controls.maxDistance = 20;
  controls.maxPolarAngle = Math.PI * 0.52;
  controls.autoRotate = false;
  controls.autoRotateSpeed = 0.45;
  controls.update();

  // ------------------------------------------------------------ content
  const limiter = new SafetyLimiter();
  const audio = new AudioEngine();
  const sky = createConstellationDome(scene, { radius: 48 });
  const stage = createLightingRig(scene, { center: STAGE_CENTER, limiter });

  // ------------------------------------------------------------ VR button
  const vrSlot = $("vr-slot");
  const vrNote = $("vr-note");
  try {
    const btn = VRButton.createButton(renderer);
    btn.classList.add("vr-button");
    vrSlot.appendChild(btn);
  } catch (_) { /* VRButton unavailable */ }

  if (!("xr" in navigator)) {
    vrNote.textContent = "WebXR is not available in this browser. On a PICO headset, open this page in PICO Browser over HTTPS.";
  } else {
    navigator.xr.isSessionSupported("immersive-vr").then((ok) => {
      vrNote.textContent = ok
        ? "VR ready: press ENTER VR."
        : "No VR headset detected. Desktop orbit view is active. On PICO, open this page in PICO Browser.";
    }).catch(() => {
      vrNote.textContent = "WebXR needs a secure (HTTPS) connection.";
    });
  }

  renderer.xr.addEventListener("sessionstart", () => {
    controls.enabled = false;
    rig.position.set(0, 0, 0); // local-floor: viewer stands at the origin, eye ~1.6 m
    document.body.classList.add("in-xr");
  });
  renderer.xr.addEventListener("sessionend", () => {
    controls.enabled = true;
    document.body.classList.remove("in-xr");
    rig.position.set(0, 0, 0);
    camera.position.set(0, 2.6, 7.6);
    controls.target.copy(STAGE_CENTER).setY(2.3);
    controls.update();
  });

  // ------------------------------------------------------------ controllers
  function onSelect() {
    const name = stage.cyclePalette();
    applyPaletteUI(name);
    setStatus("Palette: " + PALETTES[name].label);
  }
  for (let i = 0; i < 2; i++) {
    const controller = renderer.xr.getController(i);
    controller.addEventListener("selectstart", onSelect);
    rig.add(controller);
  }

  // ------------------------------------------------------------ HUD wiring
  const demoBtn = $("btn-demo");
  const micBtn = $("btn-mic");
  const orbitBtn = $("btn-orbit");
  const paletteSel = $("palette");
  const hud = $("hud");
  const hudToggle = $("hud-toggle");

  function applyPaletteUI(name) {
    paletteSel.value = name;
    sky.setPalette(PALETTES[name]);
  }

  demoBtn.addEventListener("click", async () => {
    try {
      if (audio.mode === "demo") {
        audio.stopDemo();
        demoBtn.setAttribute("aria-pressed", "false");
        setStatus("Demo audio paused. Calm idle breathing.");
      } else {
        await audio.startDemo();
        demoBtn.setAttribute("aria-pressed", "true");
        micBtn.setAttribute("aria-pressed", "false");
        setStatus("Demo audio playing (116 BPM synth).");
      }
    } catch (err) {
      setStatus("Audio could not start: " + (err && err.message ? err.message : err));
    }
  });

  micBtn.addEventListener("click", async () => {
    if (audio.mode === "mic") {
      await audio.stopMic();
      micBtn.setAttribute("aria-pressed", "false");
      setStatus("Microphone off.");
      return;
    }
    setStatus("Asking for microphone…");
    const res = await audio.startMic();
    if (res.ok) {
      micBtn.setAttribute("aria-pressed", "true");
      demoBtn.setAttribute("aria-pressed", "false");
      setStatus("Listening to the microphone (stays on this device).");
    } else {
      micBtn.setAttribute("aria-pressed", "false");
      setStatus(res.reason + ". Showing calm idle breathing.");
    }
  });

  orbitBtn.addEventListener("click", () => {
    controls.autoRotate = !controls.autoRotate;
    orbitBtn.setAttribute("aria-pressed", String(controls.autoRotate));
  });

  paletteSel.addEventListener("change", () => {
    const name = stage.setPalette(paletteSel.value);
    applyPaletteUI(name);
    setStatus("Palette: " + PALETTES[name].label);
  });

  hudToggle.addEventListener("click", () => {
    const collapsed = hud.classList.toggle("collapsed");
    hudToggle.setAttribute("aria-expanded", String(!collapsed));
    hudToggle.textContent = collapsed ? "☰" : "×";
    hudToggle.title = collapsed ? "Show controls" : "Hide controls";
  });

  applyPaletteUI(stage.getPalette());

  // ------------------------------------------------------------ resize
  window.addEventListener("resize", () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(window.innerWidth, window.innerHeight);
  });

  renderer.domElement.addEventListener("webglcontextlost", (e) => {
    e.preventDefault();
    showBanner("3D graphics paused (context lost). Reload the page to continue.", true);
  });

  // ------------------------------------------------------------ loop
  const clock = new THREE.Clock();
  let hudTimer = 0;
  const pill = $("limiter-pill");

  renderer.setAnimationLoop(() => {
    const dt = Math.min(clock.getDelta(), 0.1);
    const raw = audio.getFeatures(dt);
    const safe = limiter.update(raw, dt); // epilepsy-safe limiter, always on

    sky.update(dt, safe);
    stage.update(dt, safe);

    if (!renderer.xr.isPresenting) controls.update();
    renderer.render(scene, camera);

    // Update the limiter pill about twice per second.
    hudTimer += dt;
    if (hudTimer > 0.5) {
      hudTimer = 0;
      const s = limiter.status();
      pill.dataset.depth = s.modulationDepth.toFixed(2);
      pill.title = "Transitions in last second: " + s.transitionsLastSecond +
        " / max " + s.maxTransitionsPerSecond + " · modulation depth " + s.modulationDepth.toFixed(2);
    }
  });

  // Expose a tiny debug handle (read-only use in tests).
  window.__spatialPrismStage = { renderer, scene, audio, limiter, stage, sky };
}

window.addEventListener("error", (e) => {
  if (e && e.message) showBanner("Something went wrong: " + e.message, true);
});
window.addEventListener("unhandledrejection", (e) => {
  const r = e && e.reason;
  showBanner("Something went wrong: " + (r && r.message ? r.message : r), true);
});

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", boot);
} else {
  boot();
}

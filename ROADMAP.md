# Spatial Prism Stage: 16-Day Roadmap

> **v2.0.0-native (Dec 23, 2026):** Spatial Prism Stage is now a **native Kotlin + PICO OS 6 Spatial SDK (BOM 6.3.4)** app; the Gradle project lives at the repository root. The day-by-day goals below stay the plan. File paths written for the earlier browser prototype now map to the native Kotlin sources: audio → `audio/ProceduralSynthEngine.kt`, stars and constellations → `visual/StarfieldModel.kt`, lighting and safety → `visual/StageRenderer.kt`, controls and HUD → `ui/SpatialStageScreen.kt` and `ui/SpatialMixerPanel.kt`. Controller, hand and Stage features will use the PICO Spatial SDK input and Stage APIs.

Daily micro-features and releases for the *Build with AI – PICO Space Program* hackathon. Each day is a small, self-contained change (about 1–2 hours of clean code) with its own release tag. Every feature keeps the **Calm / Safe Limiter ON by default** (max 3 flashes per second, smooth swells, damped red) and stays light enough for PICO Browser and low-RAM phones.

| Day | Version | Feature |
| --- | --- | --- |
| 1 | v1.0.0 | v1 launch |
| 2 | v1.1.0 | VR controller ray-pointer and palette cycling |
| 3 | v1.2.0 | Spatial constellation presets |
| 4 | v1.3.0 | WebXR wrist / floating mini-HUD |
| 5 | v1.4.0 | Bass-reactive floor ripple |
| 6 | v1.5.0 | DMX-style beam chase patterns |
| 7 | v1.6.0 | Microphone sensitivity and noise gate |
| 8 | v1.7.0 | Spatial 3D audio sources |
| 9 | v1.8.0 | PICO hand-tracking pinch gestures |
| 10 | v1.9.0 | Performance / FPS and draw-call overlay |
| 11 | v1.10.0 | Colour-theme editor and URL-hash sharing |
| 12 | v1.11.0 | Local audio file drag-and-drop player |
| 13 | v1.12.0 | Passthrough / MR background toggle |
| 14 | v1.13.0 | Calm / focus meditation mode |
| 15 | v1.14.0 | Offline PWA manifest and service worker |
| 16 | v2.0.0 | Showcase polish, safety tests, demo guide |

---

## Day 1 · v1.0.0 · v1 launch
- **Scope**: Standalone WebXR stage: constellation dome, lighting truss, six beams, crystal prism with three rings, demo synth, optional mic, three palettes, safety limiter, VRButton, controller trigger palette cycling.
- **Files**: all current files.
- **Why it matters**: A working baseline that runs in PICO Browser and on desktop with no build step.

## Day 2 · v1.1.0 · VR controller ray-pointer and palette cycling
- **Scope**: Draw a thin ray from each controller, show a small cursor where it hits the HUD or prism, and give a short colour glow on the prism when the trigger cycles the palette. Keep the existing select-to-cycle behaviour.
- **Files**: `src/main.js`, new `src/controllers.js`.
- **Why it matters**: Clear, visible feedback makes controller interaction understandable in VR.

## Day 3 · v1.2.0 · Spatial constellation presets
- **Scope**: Procedural star figures inspired by Orion, Lyra and Cygnus (original point layouts, not copied star charts), selectable from the HUD and by controller. Smooth crossfade between presets.
- **Files**: `src/constellation.js`, `index.html`, `src/main.js`.
- **Why it matters**: Recognisable "space" landmarks make the dome feel like a real sky around the viewer.

## Day 4 · v1.3.0 · WebXR wrist / floating mini-HUD
- **Scope**: A small floating panel in VR (canvas texture on a plane) attached near the left controller, showing palette, audio mode and limiter status, with ray-clickable buttons.
- **Files**: new `src/xrHud.js`, `src/main.js`.
- **Why it matters**: The HTML HUD is not visible inside an immersive session, so VR users need in-world controls.

## Day 5 · v1.4.0 · Bass-reactive floor ripple
- **Scope**: A lightweight custom shader on the floor disc: soft concentric rings that expand from the stage centre, driven by the safety-limited bass. Low segment count, no extra render targets.
- **Files**: `src/lightingRig.js`, new `src/shaders/floorRipple.js`.
- **Why it matters**: Ground-level motion gives VR users a sense of scale and rhythm under their feet.

## Day 6 · v1.5.0 · DMX-style beam chase patterns
- **Scope**: Choreography modes for the six beams: *sweep*, *fan*, *breathe*, *orbit*. Beat/bar counters from the audio engine switch or step patterns. All brightness changes still pass through the limiter.
- **Files**: `src/lightingRig.js`, new `src/beamChaser.js`, `index.html`.
- **Why it matters**: Real lighting rigs use programmed chases; this brings stage-lighting language into spatial VR.

## Day 7 · v1.6.0 · Microphone sensitivity and noise gate
- **Scope**: HUD sliders for mic gain and a noise-gate threshold, so quiet rooms stay calm and loud rooms do not over-drive the visuals. Settings saved in `localStorage`.
- **Files**: `src/audio.js`, `index.html`, `src/main.js`.
- **Why it matters**: Headset microphones and rooms vary widely; users need to tune reactivity.

## Day 8 · v1.7.0 · Spatial 3D audio sources
- **Scope**: Use `PannerNode` (HRTF) to place a few soft synth voices around the prism, slowly orbiting it, matched to the orbiting rings. Volume kept modest.
- **Files**: `src/audio.js`, `src/main.js`.
- **Why it matters**: Spatial sound plus spatial visuals is the core of a convincing XR "stage".

## Day 9 · v1.8.0 · PICO hand-tracking pinch gestures
- **Scope**: Enable the WebXR `hand-tracking` feature when available; detect a pinch to cycle palettes and a pinch-drag to rotate the prism. Falls back to controllers.
- **Files**: `src/main.js`, new `src/hands.js`.
- **Why it matters**: PICO headsets support hand tracking; controller-free interaction is more natural.

## Day 10 · v1.9.0 · Performance / FPS and draw-call overlay
- **Scope**: Optional small overlay showing FPS, frame time, draw calls and triangles (from `renderer.info`), plus an automatic quality step-down (fewer stars/clouds) if FPS stays low.
- **Files**: new `src/telemetry.js`, `src/main.js`.
- **Why it matters**: Standalone VR must hold frame rate for comfort; measuring helps keep it there.

## Day 11 · v1.10.0 · Colour-theme editor and URL-hash sharing
- **Scope**: Pick custom beam, core and ring colours (cool hues only; the limiter still applies), save as a theme, and encode the theme in the URL hash so it can be shared by link.
- **Files**: new `src/themes.js`, `index.html`, `src/main.js`.
- **Why it matters**: Personalisation and easy sharing without servers or accounts.

## Day 12 · v1.11.0 · Local audio file drag-and-drop player
- **Scope**: Drag and drop (or pick) a local audio file; decode with Web Audio and play it through the same analyser. Client-side only: nothing is uploaded. Simple play/pause and seek.
- **Files**: `src/audio.js`, `index.html`, `src/main.js`.
- **Why it matters**: Users can visualise their own music while keeping files private.

## Day 13 · v1.12.0 · Passthrough / MR background toggle
- **Scope**: Check `immersive-ar` support; if available (for example on PICO 4 Ultra), start an AR session with a transparent background so the stage appears in the real room. Keep VR as the default.
- **Files**: `src/main.js`, `index.html`.
- **Why it matters**: Mixed reality lets the light show live in the user's own space.

## Day 14 · v1.13.0 · Calm / focus meditation mode
- **Scope**: Ultra-slow mode: ~0.1 Hz breathing, slower beam motion, softer brightness range, gentle demo pad only. One-click toggle.
- **Files**: `src/main.js`, `src/audio.js`, `src/lightingRig.js`.
- **Why it matters**: A relaxing spatial experience broadens the audience beyond music shows.

## Day 15 · v1.14.0 · Offline PWA manifest and service worker
- **Scope**: Add `manifest.webmanifest`, icons generated as SVG, and a service worker that caches the app and the Three.js module for offline use after the first visit.
- **Files**: new `manifest.webmanifest`, new `sw.js`, `index.html`.
- **Why it matters**: Faster repeat loads and offline use in PICO Browser.

## Day 16 · v2.0.0 · Showcase polish, safety tests, demo guide
- **Scope**: Automated unit tests for `SafetyLimiter` (slew limits, flash-rate ceiling under strobe-like inputs, red damping) run with plain Node; final visual polish; README screenshots; a short demo recording guide (framing, length, safety notes).
- **Files**: new `tests/safety.test.mjs`, `README.md`, new `docs/DEMO_GUIDE.md`.
- **Why it matters**: A tested safety limiter and a clear showcase make the project ready to share.

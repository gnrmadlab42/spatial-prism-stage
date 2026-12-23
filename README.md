# Spatial Prism Stage

**A free, open-source 3D WebXR spatial lighting and constellation visualizer for PICO Browser and desktop.**

Spatial Prism Stage puts you inside a deep-space stage: a star dome with glowing constellation figures, drifting blue and violet nebula clouds, an overhead lighting truss with six soft sweeping beams, a floor stage ring, and a floating crystal prism with three orbiting rings. Everything moves gently with music, from a built-in procedural synth or your microphone.

Built by **G&R Mad Lab 42 LLC** for the *Build with AI – PICO Space Program* hackathon. MIT licensed. No build step, no installs, no accounts.

---

## Key features

- **Immersive WebXR on PICO Browser** with the native Three.js `VRButton` (Enter VR), plus a desktop orbit view with mouse/touch controls.
- **Procedural demo music**: a calm 116 BPM synth (detuned pad chords, soft sub-bass pulse, filtered arpeggio and shimmer), generated live with the Web Audio API. No audio files.
- **Optional microphone input**: reacts to live sound. Audio stays on your device. If permission is denied, the scene falls back to a calm idle "breathing" animation.
- **Alive from the first frame**: when no audio is playing, the stage breathes slowly on its own.
- **Three cool-toned palettes**: *Nebula Blue-Violet* (default), *Aurora Cyan*, *Deep Indigo*. No harsh red palettes.
- **Built-in photosensitivity safety limiter**, ON by default (see below).
- **VR controller support**: press the trigger (select) to cycle palettes in VR.
- **Lightweight**: low-poly geometry, about 40 draw calls, pixel ratio capped at 2, no post-processing passes. Made for standalone mobile VR GPUs and low-RAM phones.
- **100% original code**: every mesh, texture and sound is generated in code. No external images, models or audio.

## Photosensitivity safety

The **Calm / Safe Limiter** is always **ON** (No-Strobe default ON). It is designed around the principles of [WCAG 2.2 SC 2.3.1 "Three Flashes or Below Threshold"](https://www.w3.org/WAI/WCAG22/Understanding/three-flashes-or-below-threshold.html) and [ITU-R BT.1702](https://www.itu.int/rec/R-REC-BT.1702) guidance on reducing photosensitive epileptic seizures:

- **Smooth swells only**: music-reactive brightness passes through low-pass filtering and slew-rate limiting, so changes swell and fade instead of cutting hard on and off.
- **Max 3 flashes per second**: the final output cannot change faster than a fixed rate, and significant brightness transitions are counted over a sliding 1-second window. If the rate reaches the ceiling, modulation depth is automatically damped.
- **No harsh red flashes**: the red channel of reactive colours is rate-limited, and saturated red is capped and softened.
- **Cool palette**: all palettes are blue, indigo, violet and cyan.

This is a best-effort safety design, not a medical certification. If you are photosensitive, please use caution with any flashing or animated content.

## Run locally

ES modules and the microphone need to be served over HTTP (opening the file directly with `file://` will not work).

```bash
cd spatial-prism-stage
python3 -m http.server 8080
```

Then open <http://localhost:8080> in your browser.

You can also host the folder as-is on GitHub Pages: it is plain static files.

> Three.js r170 is loaded from the unpkg CDN through an import map, so the first load needs an internet connection.

## Open in PICO Browser

1. Host the folder on an **HTTPS** site (for example GitHub Pages). WebXR only runs in secure contexts (HTTPS, or `localhost` on the same device).
2. Put on the headset and open **PICO Browser**.
3. Go to the HTTPS address of the page.
4. Press **ENTER VR** in the control panel.
5. You stand at the centre of the stage (floor at y = 0). The crystal prism floats about 3.2 m ahead of you, the lighting truss is overhead, and the constellation dome surrounds you.
6. Press the **trigger** on either controller to cycle the colour palette.

On desktop browsers without VR, the button shows *VR NOT SUPPORTED* and the orbit view stays active.

## Controls

| Action | Desktop | PICO (in VR) |
| --- | --- | --- |
| Look around | Drag to orbit, scroll/pinch to zoom | Move your head |
| Start / stop demo music | **Demo Audio** button | Point and click with the controller ray before entering VR |
| Use microphone | **Mic Input** button | Same, before entering VR |
| Change palette | **Palette** menu | **Trigger** (select) cycles palettes |
| Auto camera orbit | **Auto-Orbit** button | n/a |
| Hide / show controls | **×** / **☰** button | n/a |
| Enter / exit VR | **ENTER VR** (if a headset is available) | **ENTER VR** / **EXIT VR** |

## Project structure

```
spatial-prism-stage/
├── index.html            Page, import map (Three.js r170), floating HUD
├── styles.css            Dark translucent glass HUD, desktop + mobile
├── src/
│   ├── main.js           Renderer, camera, OrbitControls, WebXR, controllers, HUD wiring
│   ├── safety.js         SafetyLimiter: smoothing, flash-rate ceiling, red damping
│   ├── audio.js          AudioEngine: demo synth, microphone, feature extraction
│   ├── constellation.js  Star dome, constellation lines, nebula clouds
│   └── lightingRig.js    Truss, floor stage, beams, crystal prism, palettes
├── ROADMAP.md            16-day feature and release plan
├── LICENSE               MIT
└── .gitignore
```

## Roadmap

See [ROADMAP.md](ROADMAP.md) for the 16-day daily micro-feature and release plan.

## Third-party software

- [Three.js](https://threejs.org/) r170, MIT License, loaded from unpkg.

## License

[MIT](LICENSE) © 2026 G&R Mad Lab 42 LLC.

## PICO OS 6 Spatial SDK (Android / Kotlin — Track A)

The `android/` module integrates the official **PICO OS 6 Spatial SDK (`com.pico.spatial:bom:6.3.4`)** via Volcengine Maven:
- `SpatialLaunchActivity` entry point and `SpatialApplication` registering `DefaultWindowContainer` (1600×900 free-resize world-scaled spatial panel) plus a companion `WindowContainer` (`spatial_prism_stage_controls`).
- `PicoTheme` & `LocalSpatialNavigator` spatial UI composition in `SpatialStageScreen.kt`.
- Official `pico.spatial.windowcontainer.*` manifest metadata in `AndroidManifest.xml`.

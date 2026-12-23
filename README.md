# Spatial Prism Stage

**A free, open-source native Kotlin spatial lighting and constellation stage for PICO OS 6, built with the official PICO Spatial SDK (BOM 6.3.4).**

Spatial Prism Stage puts you in front of a deep-space stage drawn natively in Kotlin: a dome of 2,200 seeded stars, nine glowing constellation figures, a perspective stage floor with rings, an overhead truss with six soft audio-reactive prism light beams, and a rotating crystal prism with three orbiting rings. Everything moves gently with a built-in 116 BPM procedural synth generated live by Android `AudioTrack`.

Built by **G&R Mad Lab 42 LLC** for the *Build with AI – PICO Space Program* hackathon. MIT licensed. No accounts, no network access, no audio files, no web views.

---

## Native Kotlin + PICO OS 6 Spatial SDK architecture

The repository root **is** the Android Studio / Gradle project. Everything visible and audible is native Kotlin and Jetpack-style Compose rendered through the PICO Spatial UI.

| Piece | What it does |
| --- | --- |
| `SpatialPrismApplication` | Registers two native PICO OS 6 Spatial `WindowContainer`s through `launch { }`: the main stage (`DefaultWindowContainer`, 1600 x 900, resizable) and the companion mixer (`WindowContainer` `spatial_prism_mixer`, 520 x 760). |
| `LaunchActivity` | Extends the SDK's `SpatialLaunchActivity`. The manifest carries the official `pico.spatial.windowcontainer.*` metadata. |
| `audio/ProceduralSynthEngine` | Native `AudioTrack` (44.1 kHz, PCM 16-bit, stereo) 116 BPM synth: kick, off-beat hi-hats, bassline and sixteenth-note arpeggiator. Publishes real-time RMS and bass / mid / treble band energy as `StateFlow<AudioBands>`, and holds peaks at or below -2 dBFS with a soft-knee safety limiter. |
| `visual/StarfieldModel` | Seeded procedural star dome (2,200 stars) and nine original constellation figures. |
| `visual/StageRenderer` | Native Kotlin 3D projection engine (camera yaw/pitch, perspective divide) that draws the stars, constellations, floor, truss, beams and prism in a Compose `Canvas`. Includes the epilepsy-safe temporal flash limiter. |
| `ui/SpatialStageScreen` | Main spatial panel inside `PicoTheme`: drag to orbit, pinch to zoom, double-tap to cycle palettes, plus a status strip with an **Open Mixer** button that uses `LocalSpatialNavigator`. |
| `ui/SpatialMixerPanel` | Companion spatial panel: Play/Pause, tempo (80-150 BPM), volume, four palettes, beam intensity, constellation lines, slow auto-orbit, the Epilepsy-Safe Limiter toggle and live audio band meters. |

Official SDK dependencies (from `https://artifact.bytedance.com/repository/Volcengine`):

```kotlin
implementation(platform("com.pico.spatial:bom:6.3.4"))
implementation("com.pico.spatial.core:core")
implementation("com.pico.spatial.foundation:foundation")
implementation("com.pico.spatial.ui:foundation")
implementation("com.pico.spatial.ui:platform")
implementation("com.pico.spatial.ui:design")
```

As required by PICO Spatial UI, the standard AndroidX Compose `ui`, `ui-graphics`, `ui-text` and `foundation` artifacts are excluded so the Spatial UI equivalents are used.

## Key features

- **Two native spatial panels**: the stage and a companion lighting / synth mixer that can be opened and closed from the stage.
- **Procedural demo music**: a calm 116 BPM synth (kick, hi-hat, bassline, arpeggio) generated live in Kotlin. No audio files.
- **Audio-reactive light**: bass, mid and treble energy drive the six prism beams and the prism glow, always through the safety limiter.
- **Four cool-toned palettes**: *Cosmic Blue-Violet* (default), *Aurora Cyan*, *Deep Indigo*, *Starlight Teal*. No harsh red palettes.
- **Interactive camera**: drag to orbit, pinch to zoom, optional slow auto-orbit.
- **Built-in photosensitivity safety limiter**, ON by default (see below).
- **100% original code**: every star, shape and sound is generated in code. No external images, models or audio.

## Photosensitivity safety

The **Epilepsy-Safe Limiter** is **ON by default**. It is designed around the principles of [WCAG 2.2 SC 2.3.1 "Three Flashes or Below Threshold"](https://www.w3.org/WAI/WCAG22/Understanding/three-flashes-or-below-threshold.html) and [ITU-R BT.1702](https://www.itu.int/rec/R-REC-BT.1702) guidance on reducing photosensitive epileptic seizures:

- **Smooth swells only**: music-reactive brightness passes through a low-pass filter and a slew-rate limit, so changes swell and fade instead of cutting hard on and off.
- **Max 2 Hz modulation**: a new rising brightness phase can begin at most twice per second, below the three-flashes-per-second threshold.
- **Star twinkle** is very slow (under 0.1 Hz).
- **Cool palette**: all palettes are blue, indigo, violet, teal and cyan.
- **Audio ceiling**: the synth output is limited to -2 dBFS.

This is a best-effort safety design, not a medical certification. If you are photosensitive, please use caution with any flashing or animated content.

## Build and run

Requirements: Android Studio (Ladybug or newer) or a command-line Android SDK with platform 35, JDK 17.

```bash
git clone https://github.com/gnrmadlab42/spatial-prism-stage.git
cd spatial-prism-stage
./gradlew assembleDebug
```

The debug APK is written to `app/build/outputs/apk/debug/app-debug.apk`. Install it on a PICO OS 6 device or the PICO emulator:

```bash
adb install -r app/build/outputs/apk/debug/app-debug.apk
```

## Controls

| Action | How |
| --- | --- |
| Look around the stage | Drag to orbit, pinch to zoom |
| Change palette | Double-tap the stage, or pick one in the mixer |
| Start / stop the synth | **Play** / **Pause** on the stage strip or in the mixer |
| Open the mixer panel | **Open Mixer** on the stage strip |
| Tempo, volume, beams, safety | Mixer panel sliders and switches |

## Project structure

```
spatial-prism-stage/
├── settings.gradle.kts          Gradle root (Volcengine Maven for the PICO Spatial SDK)
├── build.gradle.kts             Plugin versions
├── gradle.properties
├── gradlew, gradle/wrapper/     Gradle wrapper
├── app/
│   ├── build.gradle.kts         PICO Spatial SDK BOM 6.3.4 dependencies
│   └── src/main/
│       ├── AndroidManifest.xml  SpatialLaunchActivity + pico.spatial.windowcontainer.* metadata
│       ├── java/com/gnrmadlab42/spatialprismstage/
│       │   ├── LaunchActivity.kt
│       │   ├── SpatialPrismApplication.kt
│       │   ├── StageSession.kt
│       │   ├── audio/ProceduralSynthEngine.kt
│       │   ├── visual/StarfieldModel.kt
│       │   ├── visual/StageRenderer.kt
│       │   └── ui/
│       │       ├── SpatialStageScreen.kt
│       │       ├── SpatialMixerPanel.kt
│       │       └── StageControls.kt
│       └── res/values/          App name and spatial theme
├── ROADMAP.md                   16-day feature and release plan
├── LICENSE                      MIT
└── .gitignore
```

## Status

- Builds cleanly with `./gradlew assembleDebug` (Kotlin 2.0.21, AGP 8.7.3, compileSdk 35, minSdk 29).
- Not yet tested on a real PICO headset or the PICO emulator.

## Roadmap

See [ROADMAP.md](ROADMAP.md) for the 16-day daily micro-feature and release plan.

## License

[MIT](LICENSE) © 2026 G&R Mad Lab 42 LLC.

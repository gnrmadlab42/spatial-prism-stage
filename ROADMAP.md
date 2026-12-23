# Spatial Prism Stage — Native PICO OS 6 Spatial SDK Roadmap

All milestones target **native Kotlin + Jetpack Compose + PICO OS 6 Spatial SDK (`com.pico.spatial:bom:6.3.4`)** using `SpatialLaunchActivity`, `PicoTheme`, and `WindowContainer` panels.

| Day | Version | Milestone |
| --- | --- | --- |
| 1 | v1.0.0 | Native Kotlin + PICO OS 6 Spatial SDK core (`WindowContainer`, epilepsy-safe limiter ON by default, 3 palettes, live prism canvas) |
| 2 | v1.1.0 | Expanded multi-window spatial stage controls (`SpatialStagePanel` + floating palette/limiter dock) |
| 3 | v1.2.0 | Real-time microphone / audio-reactive spectrum analyzer via Android `AudioRecord` + FFT smoothing |
| 4 | v1.3.0 | Spatial hand-tracking & pinch gestures for rotating the prism and cycling palettes |
| 5 | v1.4.0 | Custom beam chaser presets & user-saved palette slots persisted via DataStore |
| 6 | v1.5.0 | Ambient constellation presets + WCAG 2.2 / ITU-R BT.1702 flash-rate telemetry overlay |
| 7 | v1.6.0 | Release packaging, unit tests for limiter/audio math, and PICO OS 6 emulator QA |

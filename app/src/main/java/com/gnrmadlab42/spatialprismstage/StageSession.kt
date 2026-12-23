// Spatial Prism Stage - Copyright (c) 2026 G&R Mad Lab 42 LLC. MIT License.
package com.gnrmadlab42.spatialprismstage

import com.gnrmadlab42.spatialprismstage.audio.AudioBands
import com.gnrmadlab42.spatialprismstage.audio.ProceduralSynthEngine
import com.gnrmadlab42.spatialprismstage.visual.OrbitCamera
import com.gnrmadlab42.spatialprismstage.visual.StagePalette
import com.gnrmadlab42.spatialprismstage.visual.StageRenderer
import com.gnrmadlab42.spatialprismstage.visual.StageSettings
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update

/**
 * Process-wide session shared by the main stage panel and the companion mixer panel,
 * which live in two separate PICO OS 6 Spatial WindowContainers.
 */
object StageSession {
    val synth = ProceduralSynthEngine()
    val renderer = StageRenderer()
    val camera = OrbitCamera()

    private val _settings = MutableStateFlow(StageSettings())
    val settings: StateFlow<StageSettings> = _settings.asStateFlow()

    private val _bpm = MutableStateFlow(ProceduralSynthEngine.DEFAULT_BPM)
    val bpm: StateFlow<Float> = _bpm.asStateFlow()

    private val _volume = MutableStateFlow(0.7f)
    val volume: StateFlow<Float> = _volume.asStateFlow()

    val bands: StateFlow<AudioBands> get() = synth.bands
    val playing: StateFlow<Boolean> get() = synth.playing

    fun togglePlayback() {
        if (synth.playing.value) synth.stop() else synth.start()
    }

    fun setBpm(value: Float) {
        _bpm.value = value.coerceIn(ProceduralSynthEngine.MIN_BPM, ProceduralSynthEngine.MAX_BPM)
        synth.setBpm(_bpm.value)
    }

    fun setVolume(value: Float) {
        _volume.value = value.coerceIn(0f, 1f)
        synth.setMasterLevel(_volume.value)
    }

    fun setPalette(p: StagePalette) = _settings.update { it.copy(palette = p) }
    fun cyclePalette() = _settings.update {
        val all = StagePalette.entries
        it.copy(palette = all[(all.indexOf(it.palette) + 1) % all.size])
    }
    fun setConstellations(on: Boolean) = _settings.update { it.copy(showConstellations = on) }
    fun setBeamIntensity(v: Float) = _settings.update { it.copy(beamIntensity = v.coerceIn(0f, 1f)) }
    fun setEpilepsySafeLimiter(on: Boolean) = _settings.update { it.copy(epilepsySafeLimiter = on) }
    fun setAutoOrbit(on: Boolean) = _settings.update { it.copy(autoOrbit = on) }
}

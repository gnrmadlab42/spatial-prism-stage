// Spatial Prism Stage - Copyright (c) 2026 G&R Mad Lab 42 LLC. MIT License.
package com.gnrmadlab42.spatialprismstage.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.gnrmadlab42.spatialprismstage.StageSession
import com.gnrmadlab42.spatialprismstage.audio.ProceduralSynthEngine
import com.gnrmadlab42.spatialprismstage.visual.StagePalette
import com.pico.spatial.ui.design.PicoTheme
import com.pico.spatial.ui.design.Slider
import com.pico.spatial.ui.design.Text
import com.pico.spatial.ui.platform.containers.LocalSpatialNavigator

/**
 * Companion native PICO OS 6 Spatial panel (`spatial_prism_mixer`, 520 x 760 dp):
 * Play/Pause, tempo, volume, palette, constellation lines, beam intensity and the
 * Epilepsy-Safe Limiter toggle, plus live audio band meters.
 */
@Composable
fun SpatialMixerPanel() {
    val navigator = LocalSpatialNavigator.current
    val settings by StageSession.settings.collectAsStateWithLifecycle()
    val playing by StageSession.playing.collectAsStateWithLifecycle()
    val bpm by StageSession.bpm.collectAsStateWithLifecycle()
    val volume by StageSession.volume.collectAsStateWithLifecycle()
    val bands by StageSession.bands.collectAsStateWithLifecycle()

    PicoTheme {
        Column(
            modifier = Modifier
                .fillMaxSize()
                .background(Color(0xFF0B0E24))
                .verticalScroll(rememberScrollState())
                .padding(22.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            Text(text = "Prism Mixer", fontSize = 26.sp, fontWeight = FontWeight.Bold, color = Color.White)
            Text(text = "Lighting & synth controls", fontSize = 14.sp, color = Color(0xFFB9C6FF))

            Row(horizontalArrangement = Arrangement.spacedBy(12.dp), verticalAlignment = Alignment.CenterVertically) {
                StageButton(if (playing) "Pause" else "Play", selected = playing) { StageSession.togglePlayback() }
                StageButton("Close") { navigator.closeWindowContainer() }
            }

            SectionLabel("Tempo  ${bpm.toInt()} BPM")
            Slider(
                value = bpm,
                onValueChange = { StageSession.setBpm(it) },
                valueRange = ProceduralSynthEngine.MIN_BPM..ProceduralSynthEngine.MAX_BPM,
                modifier = Modifier.fillMaxWidth(),
            )

            SectionLabel("Volume  ${(volume * 100).toInt()}%")
            Slider(
                value = volume,
                onValueChange = { StageSession.setVolume(it) },
                valueRange = 0f..1f,
                modifier = Modifier.fillMaxWidth(),
            )

            SectionLabel("Colour palette")
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                StagePalette.entries.chunked(2).forEach { rowItems ->
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        rowItems.forEach { p ->
                            StageButton(p.label, selected = p == settings.palette) { StageSession.setPalette(p) }
                        }
                    }
                }
            }

            SectionLabel("Beam intensity  ${(settings.beamIntensity * 100).toInt()}%")
            Slider(
                value = settings.beamIntensity,
                onValueChange = { StageSession.setBeamIntensity(it) },
                valueRange = 0f..1f,
                modifier = Modifier.fillMaxWidth(),
            )

            ToggleRow("Constellation lines", settings.showConstellations) { StageSession.setConstellations(it) }
            ToggleRow("Slow auto-orbit", settings.autoOrbit) { StageSession.setAutoOrbit(it) }
            ToggleRow("Epilepsy-Safe Limiter (max 2 Hz)", settings.epilepsySafeLimiter) {
                StageSession.setEpilepsySafeLimiter(it)
            }

            SectionLabel("Live audio bands")
            Column(
                Modifier
                    .fillMaxWidth()
                    .background(Color(0xFF141A3A), RoundedCornerShape(12.dp))
                    .padding(12.dp),
                verticalArrangement = Arrangement.spacedBy(4.dp),
            ) {
                Meter("RMS", bands.rms * 3f)
                Meter("Bass", bands.bass)
                Meter("Mid", bands.mid)
                Meter("High", bands.treble)
                Text(
                    text = "Peak ${"%+.1f".format(if (bands.peak > 0f) 20.0 * kotlin.math.log10(bands.peak.toDouble()) else -99.0)} dBFS (safety ceiling -2 dBFS)",
                    fontSize = 13.sp,
                    color = Color(0xFFB9C6FF),
                )
            }
        }
    }
}

@Composable
private fun SectionLabel(text: String) {
    Text(text = text, fontSize = 16.sp, fontWeight = FontWeight.SemiBold, color = Color(0xFFDDE4FF), modifier = Modifier.padding(top = 6.dp))
}

@Composable
private fun Meter(label: String, value: Float) {
    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        Text(text = label, fontSize = 13.sp, color = Color(0xFFDDE4FF), modifier = Modifier.padding(end = 4.dp))
        androidx.compose.foundation.Canvas(Modifier.fillMaxWidth().padding(vertical = 2.dp)) {
            val h = 8.dp.toPx()
            drawRoundRect(Color(0xFF232B55), size = androidx.compose.ui.geometry.Size(size.width, h))
            drawRoundRect(
                Color(0xFF7C8CFF),
                size = androidx.compose.ui.geometry.Size(size.width * value.coerceIn(0f, 1f), h),
            )
        }
    }
}

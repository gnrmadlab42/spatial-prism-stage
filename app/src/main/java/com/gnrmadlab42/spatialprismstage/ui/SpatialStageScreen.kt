// Spatial Prism Stage - Copyright (c) 2026 G&R Mad Lab 42 LLC. MIT License.
package com.gnrmadlab42.spatialprismstage.ui

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.gestures.detectTransformGestures
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.runtime.withFrameNanos
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.gnrmadlab42.spatialprismstage.StageSession
import com.gnrmadlab42.spatialprismstage.WINDOW_MIXER_ID
import com.pico.spatial.ui.design.PicoTheme
import com.pico.spatial.ui.design.Text
import com.pico.spatial.ui.platform.containers.LocalSpatialNavigator

/**
 * Main native PICO OS 6 Spatial panel: the 3D starfield, constellation and prism light-beam stage
 * rendered with Compose Canvas, plus a compact status strip.
 *
 * Gestures: drag to orbit, pinch to zoom, double-tap to cycle the colour palette.
 */
@Composable
fun SpatialStageScreen() {
    val navigator = LocalSpatialNavigator.current
    val settings by StageSession.settings.collectAsStateWithLifecycle()
    val bands by StageSession.bands.collectAsStateWithLifecycle()
    val playing by StageSession.playing.collectAsStateWithLifecycle()
    val bpm by StageSession.bpm.collectAsStateWithLifecycle()

    var time by remember { mutableFloatStateOf(0f) }
    LaunchedEffect(Unit) {
        val start = withFrameNanos { it }
        while (true) {
            withFrameNanos { now -> time = (now - start) / 1_000_000_000f }
        }
    }

    DisposableEffect(Unit) {
        onDispose { StageSession.synth.stop() }
    }

    PicoTheme {
        Box(Modifier.fillMaxSize().background(Color(0xFF05061A))) {
            Canvas(
                modifier = Modifier
                    .fillMaxSize()
                    .pointerInput(Unit) {
                        detectTransformGestures { _, pan, zoom, _ ->
                            StageSession.camera.orbit(pan.x, pan.y)
                            if (zoom != 1f) StageSession.camera.pinch(zoom)
                        }
                    }
                    .pointerInput(Unit) {
                        detectTapGestures(onDoubleTap = { StageSession.cyclePalette() })
                    }
            ) {
                StageSession.renderer.draw(this, time, StageSession.camera, settings, bands, playing)
            }

            // Title and status strip
            Column(
                modifier = Modifier
                    .align(Alignment.TopStart)
                    .padding(20.dp)
                    .background(Color(0x66101430), RoundedCornerShape(16.dp))
                    .padding(horizontal = 18.dp, vertical = 12.dp)
            ) {
                Text(text = "Spatial Prism Stage", fontSize = 26.sp, fontWeight = FontWeight.Bold, color = Color.White)
                Text(
                    text = "Native Kotlin · PICO OS 6 Spatial SDK 6.3.4",
                    fontSize = 14.sp,
                    color = Color(0xFFB9C6FF),
                )
            }

            Row(
                modifier = Modifier
                    .align(Alignment.BottomCenter)
                    .fillMaxWidth()
                    .padding(20.dp),
                horizontalArrangement = Arrangement.spacedBy(12.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                StageButton(if (playing) "Pause" else "Play") { StageSession.togglePlayback() }
                StageButton("Open Mixer") { navigator.openWindowContainer(WINDOW_MIXER_ID) }
                StatusChip("${bpm.toInt()} BPM")
                StatusChip(settings.palette.label)
                StatusChip(if (settings.epilepsySafeLimiter) "Epilepsy-Safe Limiter ON" else "Limiter OFF")
                StatusChip("Bass ${(bands.bass * 100).toInt()}%  Mid ${(bands.mid * 100).toInt()}%  High ${(bands.treble * 100).toInt()}%")
            }
        }
    }
}

@Composable
internal fun StatusChip(text: String) {
    Box(
        Modifier
            .background(Color(0x88101430), RoundedCornerShape(12.dp))
            .padding(horizontal = 12.dp, vertical = 8.dp)
    ) {
        Text(text = text, fontSize = 14.sp, color = Color(0xFFDDE4FF))
    }
}

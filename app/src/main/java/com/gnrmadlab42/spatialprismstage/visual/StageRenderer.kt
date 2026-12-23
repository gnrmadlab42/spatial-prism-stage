// Spatial Prism Stage - Copyright (c) 2026 G&R Mad Lab 42 LLC. MIT License.
package com.gnrmadlab42.spatialprismstage.visual

import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import com.gnrmadlab42.spatialprismstage.audio.AudioBands
import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.cos
import kotlin.math.max
import kotlin.math.min
import kotlin.math.sin
import kotlin.math.sqrt

/** Four cool-toned colour palettes (no harsh reds). */
enum class StagePalette(val label: String, val primary: Color, val secondary: Color, val accent: Color) {
    COSMIC_VIOLET("Cosmic Blue-Violet", Color(0xFF6C7BFF), Color(0xFFB060FF), Color(0xFF3FD2FF)),
    AURORA_CYAN("Aurora Cyan", Color(0xFF2FE0D0), Color(0xFF3FA9FF), Color(0xFFB6FFF2)),
    DEEP_INDIGO("Deep Indigo", Color(0xFF4B4FD8), Color(0xFF7A5CFF), Color(0xFF9FB4FF)),
    STARLIGHT_TEAL("Starlight Teal", Color(0xFF35C6A8), Color(0xFF5F8CFF), Color(0xFFE0F7FF)),
}

/** User-controlled visual settings shared by the stage and mixer panels. */
data class StageSettings(
    val palette: StagePalette = StagePalette.COSMIC_VIOLET,
    val showConstellations: Boolean = true,
    val beamIntensity: Float = 0.8f,
    val epilepsySafeLimiter: Boolean = true,
    val autoOrbit: Boolean = true,
)

/** Camera orbit controlled by drag-to-orbit and pinch-zoom. */
class OrbitCamera {
    var yaw = 0f
    var pitch = 0.08f
    var zoom = 1f

    fun orbit(dx: Float, dy: Float) {
        yaw += dx * 0.005f
        pitch = (pitch + dy * 0.005f).coerceIn(-1.1f, 1.1f)
    }

    fun pinch(factor: Float) {
        zoom = (zoom * factor).coerceIn(0.55f, 2.2f)
    }
}

/**
 * Photosensitivity safety limiter for the stage brightness.
 *
 * When enabled (default) it:
 *  - low-pass filters and slew-rate limits reactive brightness so changes swell instead of flashing,
 *  - caps brightness modulation at [MAX_MODULATION_HZ] (2 Hz), below the WCAG 2.2 SC 2.3.1 three-flash limit,
 *  - holds back saturated red (palettes are cool-toned anyway).
 * Best-effort design, not a medical certification.
 */
class TemporalFlashLimiter {
    companion object {
        const val MAX_MODULATION_HZ = 2f
        private const val MAX_RISE_PER_SECOND = 1.6f
        private const val MAX_FALL_PER_SECOND = 1.2f
    }

    private var smoothed = 0f
    private var lastPeakTime = -10f
    private var rising = false

    fun process(target: Float, timeSeconds: Float, dt: Float, enabled: Boolean): Float {
        val t = target.coerceIn(0f, 1f)
        if (!enabled) {
            smoothed = t
            return smoothed
        }
        // one-pole low-pass with ~0.25 s time constant
        val alpha = (dt / (0.25f + dt)).coerceIn(0f, 1f)
        var next = smoothed + (t - smoothed) * alpha
        // slew-rate limit
        val maxUp = MAX_RISE_PER_SECOND * dt
        val maxDown = MAX_FALL_PER_SECOND * dt
        next = next.coerceIn(smoothed - maxDown, smoothed + maxUp)
        // modulation-rate ceiling: a new rising phase may begin at most every 1/2 Hz = 0.5 s
        val goingUp = next > smoothed + 1e-4f
        if (goingUp && !rising) {
            if (timeSeconds - lastPeakTime < 1f / MAX_MODULATION_HZ) {
                next = smoothed
            } else {
                lastPeakTime = timeSeconds
            }
        }
        rising = goingUp
        smoothed = next.coerceIn(0f, 1f)
        return smoothed
    }
}

/**
 * Native Kotlin 3D projection engine for the stage, drawn with Compose Canvas:
 * star dome, constellation figures, stage floor grid and ring, a central crystal prism with
 * orbiting rings, and six audio-reactive prism light beams.
 */
class StageRenderer(private val model: StarfieldModel = StarfieldModel()) {

    private val flashLimiter = TemporalFlashLimiter()
    private var beamEnergy = 0f
    private var lastTime = 0f
    private var prismAngle = 0f

    private class Projected(val x: Float, val y: Float, val depth: Float, val visible: Boolean)

    fun draw(
        scope: DrawScope,
        timeSeconds: Float,
        camera: OrbitCamera,
        settings: StageSettings,
        bands: AudioBands,
        playing: Boolean,
    ) = with(scope) {
        val dt = (timeSeconds - lastTime).coerceIn(0f, 0.1f)
        lastTime = timeSeconds
        val w = size.width
        val h = size.height
        val cx = w / 2f
        val cy = h / 2f
        val focal = min(w, h) * 0.95f * camera.zoom

        // background
        drawRect(
            Brush.verticalGradient(
                listOf(Color(0xFF05061A), Color(0xFF0B0A2A), Color(0xFF120B33), Color(0xFF04030E))
            )
        )

        val yaw = camera.yaw + if (settings.autoOrbit) timeSeconds * 0.03f else 0f
        val cyaw = cos(yaw); val syaw = sin(yaw)
        val cp = cos(camera.pitch); val sp = sin(camera.pitch)

        fun project(p: Vec3): Projected {
            // rotate world around Y by -yaw, then around X by pitch; camera at origin looking +Z
            val x1 = p.x * cyaw - p.z * syaw
            val z1 = p.x * syaw + p.z * cyaw
            val y2 = p.y * cp - z1 * sp
            val z2 = p.y * sp + z1 * cp
            if (z2 < 1.5f) return Projected(0f, 0f, z2, false)
            return Projected(cx + focal * x1 / z2, cy - focal * y2 / z2, z2, true)
        }

        val palette = settings.palette

        // ---- stars ----
        for (s in model.stars) {
            val pr = project(s.position)
            if (!pr.visible) continue
            if (pr.x < -10f || pr.x > w + 10f || pr.y < -10f || pr.y > h + 10f) continue
            // very slow twinkle (<= 0.1 Hz), never a flash
            val tw = 0.85f + 0.15f * sin(s.phase + timeSeconds * 0.4f)
            val a = (s.brightness * tw).coerceIn(0f, 1f)
            val col = if (s.warmth > 0.8f) Color(0xFFFFF1DC) else if (s.warmth > 0.4f) Color(0xFFE6ECFF) else Color(0xFFBFD4FF)
            drawCircle(col.copy(alpha = a), radius = s.size * 1.1f * camera.zoom.coerceAtMost(1.4f), center = Offset(pr.x, pr.y))
        }

        // ---- constellations ----
        if (settings.showConstellations) {
            for (c in model.constellations) {
                val pts = c.nodes.map { project(it) }
                for ((a, b) in c.lines) {
                    val pa = pts[a]; val pb = pts[b]
                    if (pa.visible && pb.visible) {
                        drawLine(
                            palette.accent.copy(alpha = 0.45f),
                            Offset(pa.x, pa.y), Offset(pb.x, pb.y),
                            strokeWidth = 1.6f, cap = StrokeCap.Round,
                        )
                    }
                }
                for (p in pts) {
                    if (!p.visible) continue
                    drawCircle(palette.accent.copy(alpha = 0.25f), radius = 7f, center = Offset(p.x, p.y))
                    drawCircle(Color.White.copy(alpha = 0.95f), radius = 2.8f, center = Offset(p.x, p.y))
                }
            }
        }

        // ---- stage floor: perspective grid and ring ----
        val floorY = -9f
        val gridColor = palette.primary.copy(alpha = 0.18f)
        var g = -30
        while (g <= 30) {
            val a = project(Vec3(g.toFloat(), floorY, 4f))
            val b = project(Vec3(g.toFloat(), floorY, 60f))
            if (a.visible && b.visible) drawLine(gridColor, Offset(a.x, a.y), Offset(b.x, b.y), 1.2f)
            g += 5
        }
        var gz = 5
        while (gz <= 60) {
            val a = project(Vec3(-30f, floorY, gz.toFloat()))
            val b = project(Vec3(30f, floorY, gz.toFloat()))
            if (a.visible && b.visible) drawLine(gridColor, Offset(a.x, a.y), Offset(b.x, b.y), 1.2f)
            gz += 5
        }
        drawRing(18f, floorY, 96, palette.secondary.copy(alpha = 0.55f), 2.5f, ::project)
        drawRing(22f, floorY, 96, palette.primary.copy(alpha = 0.3f), 1.5f, ::project)

        // ---- reactive energy with safety limiter ----
        val idle = 0.18f + 0.08f * sin(timeSeconds * 0.5f)
        val drive = if (playing) (bands.bass * 0.7f + bands.mid * 0.3f).coerceIn(0f, 1f) else idle
        beamEnergy = flashLimiter.process(drive, timeSeconds, dt, settings.epilepsySafeLimiter)
        val energy = beamEnergy * settings.beamIntensity

        // ---- six prism light beams from an overhead truss ----
        val prismCentre = Vec3(0f, 0f, 26f)
        for (i in 0 until 6) {
            val a = i / 6f * 2f * PI.toFloat()
            val origin = Vec3(14f * sin(a), 16f, 26f + 14f * cos(a))
            val sweep = 0.25f * sin(timeSeconds * 0.35f + i)
            val target = Vec3(prismCentre.x + 3f * sin(a + sweep), prismCentre.y - 1f, prismCentre.z + 3f * cos(a + sweep))
            val po = project(origin)
            val pt = project(target)
            if (!po.visible || !pt.visible) continue
            val beamAlpha = (0.12f + 0.55f * energy).coerceIn(0f, 0.7f)
            val col = if (i % 2 == 0) palette.primary else palette.secondary
            val dx = pt.x - po.x; val dy = pt.y - po.y
            val len = max(1f, sqrt(dx * dx + dy * dy))
            val nx = -dy / len; val ny = dx / len
            val spread = 10f + 26f * energy
            val path = Path().apply {
                moveTo(po.x, po.y)
                lineTo(pt.x + nx * spread, pt.y + ny * spread)
                lineTo(pt.x - nx * spread, pt.y - ny * spread)
                close()
            }
            drawPath(
                path,
                Brush.linearGradient(
                    listOf(col.copy(alpha = beamAlpha * 0.35f), col.copy(alpha = beamAlpha)),
                    start = Offset(po.x, po.y), end = Offset(pt.x, pt.y),
                ),
            )
            drawCircle(Color.White.copy(alpha = 0.5f + 0.4f * energy), radius = 3.5f, center = Offset(po.x, po.y))
        }

        // truss ring overhead
        drawRing(14f, 16f, 72, palette.primary.copy(alpha = 0.35f), 2f, ::project, centreZ = 26f)

        // ---- crystal prism ----
        prismAngle += dt * (0.35f + 0.6f * energy)
        drawPrism(prismCentre, prismAngle, energy, palette, ::project)

        // ---- orbiting rings around the prism ----
        for (k in 0 until 3) {
            val tilt = 0.5f + k * 0.45f
            val ringR = 5.5f + k * 1.6f
            val path = Path()
            var started = false
            for (j in 0..72) {
                val t = j / 72f * 2f * PI.toFloat() + prismAngle * (if (k % 2 == 0) 1f else -0.7f)
                val lx = ringR * cos(t)
                val lz = ringR * sin(t)
                val p = Vec3(
                    prismCentre.x + lx,
                    prismCentre.y + lz * sin(tilt),
                    prismCentre.z + lz * cos(tilt),
                )
                val pr = project(p)
                if (!pr.visible) { started = false; continue }
                if (!started) { path.moveTo(pr.x, pr.y); started = true } else path.lineTo(pr.x, pr.y)
            }
            val col = when (k) { 0 -> palette.accent; 1 -> palette.secondary; else -> palette.primary }
            drawPath(path, col.copy(alpha = 0.45f + 0.4f * energy), style = Stroke(width = 2f))
        }
    }

    private fun DrawScope.drawRing(
        radius: Float,
        y: Float,
        segments: Int,
        color: Color,
        width: Float,
        project: (Vec3) -> Projected,
        centreZ: Float = 26f,
    ) {
        var prev: Projected? = null
        for (j in 0..segments) {
            val t = j / segments.toFloat() * 2f * PI.toFloat()
            val p = project(Vec3(radius * cos(t), y, centreZ + radius * sin(t)))
            val q = prev
            if (q != null && q.visible && p.visible) {
                drawLine(color, Offset(q.x, q.y), Offset(p.x, p.y), width)
            }
            prev = p
        }
    }

    private fun DrawScope.drawPrism(
        centre: Vec3,
        angle: Float,
        energy: Float,
        palette: StagePalette,
        project: (Vec3) -> Projected,
    ) {
        val sides = 6
        val r = 2.6f
        val top = ArrayList<Projected>()
        val mid = ArrayList<Projected>()
        val bot = ArrayList<Projected>()
        for (i in 0 until sides) {
            val a = angle + i / sides.toFloat() * 2f * PI.toFloat()
            val x = centre.x + r * cos(a)
            val z = centre.z + r * sin(a)
            top += project(Vec3(x, centre.y + 3.2f, z))
            mid += project(Vec3(centre.x + r * 1.25f * cos(a), centre.y, z + (r * 0.25f) * sin(a)))
            bot += project(Vec3(x, centre.y - 3.2f, z))
        }
        val apexTop = project(Vec3(centre.x, centre.y + 5.2f, centre.z))
        val apexBot = project(Vec3(centre.x, centre.y - 5.2f, centre.z))
        val glow = 0.35f + 0.5f * energy
        for (i in 0 until sides) {
            val j = (i + 1) % sides
            val face = if (i % 2 == 0) palette.primary else palette.secondary
            // upper facets
            if (apexTop.visible && top[i].visible && top[j].visible) {
                val path = Path().apply {
                    moveTo(apexTop.x, apexTop.y); lineTo(top[i].x, top[i].y); lineTo(top[j].x, top[j].y); close()
                }
                drawPath(path, face.copy(alpha = 0.25f + 0.25f * abs(cos(angle + i))))
            }
            // middle band
            if (top[i].visible && top[j].visible && bot[j].visible && bot[i].visible) {
                val path = Path().apply {
                    moveTo(top[i].x, top[i].y); lineTo(top[j].x, top[j].y)
                    lineTo(bot[j].x, bot[j].y); lineTo(bot[i].x, bot[i].y); close()
                }
                drawPath(path, face.copy(alpha = 0.18f + 0.3f * glow * (0.5f + 0.5f * sin(angle * 0.7f + i))))
                drawPath(path, palette.accent.copy(alpha = 0.55f), style = Stroke(width = 1.4f))
            }
            // lower facets
            if (apexBot.visible && bot[i].visible && bot[j].visible) {
                val path = Path().apply {
                    moveTo(apexBot.x, apexBot.y); lineTo(bot[i].x, bot[i].y); lineTo(bot[j].x, bot[j].y); close()
                }
                drawPath(path, face.copy(alpha = 0.22f + 0.2f * abs(sin(angle + i))))
            }
        }
        val c = project(centre)
        if (c.visible) {
            drawCircle(
                Brush.radialGradient(
                    listOf(Color.White.copy(alpha = 0.35f * glow), palette.accent.copy(alpha = 0.18f * glow), Color.Transparent),
                    center = Offset(c.x, c.y), radius = 90f + 60f * energy,
                ),
                radius = 90f + 60f * energy, center = Offset(c.x, c.y),
            )
        }
    }
}

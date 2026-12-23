// Spatial Prism Stage - Copyright (c) 2026 G&R Mad Lab 42 LLC. MIT License.
package com.gnrmadlab42.spatialprismstage.visual

import kotlin.math.PI
import kotlin.math.cos
import kotlin.math.sin
import kotlin.math.sqrt
import kotlin.random.Random

/** A point in 3D space (world units). */
data class Vec3(val x: Float, val y: Float, val z: Float)

/** One background star on the surrounding dome. */
class Star(
    val position: Vec3,
    /** Base brightness 0..1. */
    val brightness: Float,
    /** Apparent size multiplier. */
    val size: Float,
    /** Slow twinkle phase (twinkle speed is kept well below 1 Hz). */
    val phase: Float,
    /** Colour temperature tint: 0 = cool blue-white, 1 = warm white. */
    val warmth: Float,
)

/** A constellation figure: named star nodes plus index pairs of connecting lines. */
class Constellation(
    val name: String,
    val nodes: List<Vec3>,
    val lines: List<Pair<Int, Int>>,
)

/**
 * Procedural, seeded star dome and nine original constellation figures for Spatial Prism Stage.
 * The same seed always produces the same sky. Constellation layouts are original stylised figures,
 * not copied star charts.
 */
class StarfieldModel(seed: Int = 2042, val starCount: Int = 2_200) {

    val stars: List<Star>
    val constellations: List<Constellation>

    init {
        val rng = Random(seed)
        stars = List(starCount) {
            // uniform distribution on a sphere (dome around the viewer)
            val u = rng.nextFloat() * 2f - 1f
            val theta = rng.nextFloat() * (2f * PI.toFloat())
            val r = sqrt(1f - u * u)
            val radius = 60f
            Star(
                position = Vec3(radius * r * cos(theta), radius * u, radius * r * sin(theta)),
                brightness = 0.25f + 0.75f * rng.nextFloat() * rng.nextFloat(),
                size = 0.6f + 1.6f * rng.nextFloat() * rng.nextFloat(),
                phase = rng.nextFloat() * 2f * PI.toFloat(),
                warmth = rng.nextFloat(),
            )
        }
        constellations = buildConstellations(Random(seed + 7))
    }

    /**
     * Places nine figures on the dome. Each figure is a small chain/branch graph laid out on a
     * tangent patch of the sphere so the lines read as a recognisable shape from the centre.
     */
    private fun buildConstellations(rng: Random): List<Constellation> {
        data class Figure(val name: String, val pts: List<Pair<Float, Float>>, val edges: List<Pair<Int, Int>>)

        val figures = listOf(
            Figure(
                "Hunter",
                listOf(-1.2f to 2.2f, 1.1f to 2.0f, -0.6f to 0.2f, 0f to 0f, 0.6f to -0.2f, -1.4f to -2.3f, 1.3f to -2.1f, -2.2f to 0.9f),
                listOf(0 to 1, 0 to 2, 1 to 4, 2 to 3, 3 to 4, 2 to 5, 4 to 6, 0 to 7),
            ),
            Figure(
                "Lyre",
                listOf(0f to 1.6f, -0.8f to 0.4f, 0.8f to 0.5f, -0.6f to -1.2f, 0.7f to -1.1f),
                listOf(0 to 1, 0 to 2, 1 to 3, 2 to 4, 3 to 4),
            ),
            Figure(
                "Swan",
                listOf(0f to 2.6f, 0f to 1.0f, 0f to -0.6f, 0f to -2.2f, -2.0f to 0.4f, 2.0f to 0.2f),
                listOf(0 to 1, 1 to 2, 2 to 3, 4 to 1, 1 to 5),
            ),
            Figure(
                "Crown",
                listOf(-2f to -0.6f, -1.3f to 0.6f, -0.4f to 1.1f, 0.6f to 1.0f, 1.4f to 0.4f, 2f to -0.7f),
                listOf(0 to 1, 1 to 2, 2 to 3, 3 to 4, 4 to 5),
            ),
            Figure(
                "Kite",
                listOf(0f to 2.2f, -1.3f to 0.3f, 1.3f to 0.3f, 0f to -1.0f, 0.3f to -2.0f, -0.2f to -2.9f),
                listOf(0 to 1, 0 to 2, 1 to 3, 2 to 3, 3 to 4, 4 to 5),
            ),
            Figure(
                "Archer",
                listOf(-1.8f to -0.8f, -0.9f to 0.4f, 0f to 1.2f, 0.9f to 0.4f, 1.8f to -0.8f, 0f to 0.1f, 0f to -1.6f),
                listOf(0 to 1, 1 to 2, 2 to 3, 3 to 4, 1 to 5, 5 to 3, 5 to 6),
            ),
            Figure(
                "Lantern",
                listOf(-0.9f to 1.4f, 0.9f to 1.4f, 1.2f to -0.4f, 0f to -1.6f, -1.2f to -0.4f, 0f to 2.2f),
                listOf(0 to 1, 1 to 2, 2 to 3, 3 to 4, 4 to 0, 0 to 5, 1 to 5),
            ),
            Figure(
                "Serpent",
                listOf(-2.6f to 0.3f, -1.6f to 1.0f, -0.6f to 0.2f, 0.4f to -0.8f, 1.4f to 0.1f, 2.4f to 0.9f),
                listOf(0 to 1, 1 to 2, 2 to 3, 3 to 4, 4 to 5),
            ),
            Figure(
                "Sail",
                listOf(-1.8f to -1.4f, 1.8f to -1.4f, 0.2f to 2.2f, 0.1f to -1.4f, -0.6f to 0.4f),
                listOf(0 to 1, 1 to 2, 2 to 0, 2 to 3, 0 to 4),
            ),
        )

        val radius = 52f
        return figures.mapIndexed { index, fig ->
            // spread figures around the horizon band and upper dome
            val azimuth = (index / figures.size.toFloat()) * 2f * PI.toFloat() + 0.35f
            val elevation = (-0.05f + 0.55f * ((index * 3) % 5) / 4f)
            val cx = cos(elevation) * sin(azimuth)
            val cy = sin(elevation)
            val cz = cos(elevation) * cos(azimuth)
            // tangent basis
            var tx = cos(azimuth); var ty = 0f; var tz = -sin(azimuth)
            val tl = sqrt(tx * tx + ty * ty + tz * tz)
            tx /= tl; ty /= tl; tz /= tl
            val bx = cy * tz - cz * ty
            val by = cz * tx - cx * tz
            val bz = cx * ty - cy * tx
            val scale = 0.075f
            val nodes = fig.pts.map { (px, py) ->
                val jx = (rng.nextFloat() - 0.5f) * 0.08f
                val jy = (rng.nextFloat() - 0.5f) * 0.08f
                val x = cx + (px * scale + jx) * tx + (py * scale + jy) * bx
                val y = cy + (px * scale + jx) * ty + (py * scale + jy) * by
                val z = cz + (px * scale + jx) * tz + (py * scale + jy) * bz
                val len = sqrt(x * x + y * y + z * z)
                Vec3(radius * x / len, radius * y / len, radius * z / len)
            }
            Constellation(fig.name, nodes, fig.edges)
        }
    }
}

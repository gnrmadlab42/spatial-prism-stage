// Spatial Prism Stage - Copyright (c) 2026 G&R Mad Lab 42 LLC. MIT License.
package com.gnrmadlab42.spatialprismstage.audio

import android.media.AudioAttributes
import android.media.AudioFormat
import android.media.AudioTrack
import android.os.Process
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.exp
import kotlin.math.pow
import kotlin.math.sin
import kotlin.math.tanh
import kotlin.random.Random

/** Real-time loudness telemetry measured from the audio that is actually written to the output. */
data class AudioBands(
    /** Overall root-mean-square level, 0..1. */
    val rms: Float = 0f,
    /** Low band energy (kick + bass), 0..1. */
    val bass: Float = 0f,
    /** Mid band energy (arpeggio body), 0..1. */
    val mid: Float = 0f,
    /** High band energy (hi-hats, arpeggio sparkle), 0..1. */
    val treble: Float = 0f,
    /** Peak absolute sample of the last block after the safety limiter, 0..1. */
    val peak: Float = 0f,
)

/**
 * Native procedural synth for Spatial Prism Stage.
 *
 * Generates a 116 BPM pattern live in Kotlin and streams it to a stereo 44.1 kHz PCM 16-bit
 * [AudioTrack]. No audio files are used. Voices:
 *  - kick: sine with a fast pitch drop (150 Hz -> 45 Hz) on beats 1 and 3,
 *  - hi-hat: high-passed noise bursts on the off-beat eighths,
 *  - bassline: triangle-ish tone following an A minor progression, eighth notes,
 *  - arpeggiator: soft sine plucks on sixteenth notes through an A minor pentatonic pattern.
 *
 * Every block passes a safety peak limiter that holds the output at or below -2 dBFS.
 * Band energies are published as [bands] for the audio-reactive visuals.
 */
class ProceduralSynthEngine {

    companion object {
        const val SAMPLE_RATE = 44_100
        const val DEFAULT_BPM = 116f
        const val MIN_BPM = 80f
        const val MAX_BPM = 150f

        /** -2 dBFS expressed as linear amplitude (10^(-2/20)). */
        val LIMIT_CEILING: Float = 10f.pow(-2f / 20f)

        private const val BLOCK_FRAMES = 512
        private const val TWO_PI = (2.0 * PI).toFloat()
    }

    private val _bands = MutableStateFlow(AudioBands())
    val bands: StateFlow<AudioBands> = _bands.asStateFlow()

    private val _playing = MutableStateFlow(false)
    val playing: StateFlow<Boolean> = _playing.asStateFlow()

    @Volatile private var bpm = DEFAULT_BPM
    @Volatile private var masterLevel = 0.7f
    @Volatile private var muted = false
    @Volatile private var running = false
    private var thread: Thread? = null

    // ---- sequencer state (audio thread only) ----
    private var stepIndex = 0
    private var samplesIntoStep = 0.0
    private val rng = Random(42)

    // kick
    private var kickEnv = 0f
    private var kickPhase = 0f
    // hat
    private var hatEnv = 0f
    private var hatPrevNoise = 0f
    // bass
    private var bassEnv = 0f
    private var bassPhase = 0f
    private var bassFreq = 55f
    // arp (two alternating voices for overlap)
    private val arpEnv = FloatArray(2)
    private val arpPhase = FloatArray(2)
    private val arpFreq = FloatArray(2)
    private var arpVoice = 0

    // analysis filters
    private var lpBass = 0f
    private var lpMid = 0f

    private val bassRoots = floatArrayOf(55.00f, 43.65f, 65.41f, 49.00f) // A1, F1, C2, G1
    private val arpNotes = floatArrayOf(
        440.00f, 523.25f, 659.25f, 783.99f, 880.00f, 783.99f, 659.25f, 523.25f,
        349.23f, 440.00f, 523.25f, 659.25f, 698.46f, 659.25f, 523.25f, 440.00f,
        523.25f, 659.25f, 783.99f, 1046.50f, 880.00f, 783.99f, 659.25f, 523.25f,
        392.00f, 493.88f, 587.33f, 783.99f, 987.77f, 783.99f, 587.33f, 493.88f,
    )

    fun setBpm(value: Float) { bpm = value.coerceIn(MIN_BPM, MAX_BPM) }
    fun currentBpm(): Float = bpm
    fun setMasterLevel(value: Float) { masterLevel = value.coerceIn(0f, 1f) }
    fun setMuted(value: Boolean) { muted = value }

    @Synchronized
    fun start() {
        if (running) return
        running = true
        _playing.value = true
        thread = Thread({ renderLoop() }, "PrismSynthAudio").also { it.start() }
    }

    @Synchronized
    fun stop() {
        running = false
        thread?.join(500)
        thread = null
        _playing.value = false
        _bands.value = AudioBands()
    }

    private fun renderLoop() {
        Process.setThreadPriority(Process.THREAD_PRIORITY_URGENT_AUDIO)
        val minBuf = AudioTrack.getMinBufferSize(
            SAMPLE_RATE, AudioFormat.CHANNEL_OUT_STEREO, AudioFormat.ENCODING_PCM_16BIT
        )
        val track = AudioTrack.Builder()
            .setAudioAttributes(
                AudioAttributes.Builder()
                    .setUsage(AudioAttributes.USAGE_MEDIA)
                    .setContentType(AudioAttributes.CONTENT_TYPE_MUSIC)
                    .build()
            )
            .setAudioFormat(
                AudioFormat.Builder()
                    .setEncoding(AudioFormat.ENCODING_PCM_16BIT)
                    .setSampleRate(SAMPLE_RATE)
                    .setChannelMask(AudioFormat.CHANNEL_OUT_STEREO)
                    .build()
            )
            .setTransferMode(AudioTrack.MODE_STREAM)
            .setBufferSizeInBytes(maxOf(minBuf, BLOCK_FRAMES * 2 * 2 * 4))
            .build()

        val left = FloatArray(BLOCK_FRAMES)
        val right = FloatArray(BLOCK_FRAMES)
        val pcm = ShortArray(BLOCK_FRAMES * 2)
        var fade = 0f
        try {
            track.play()
            while (running) {
                synthesize(left, right)
                // gentle 30 ms fade-in to avoid a click at start
                val level = if (muted) 0f else masterLevel
                var sumSq = 0.0
                var lowSq = 0.0
                var midSq = 0.0
                var highSq = 0.0
                var peak = 0f
                for (i in 0 until BLOCK_FRAMES) {
                    fade += (1f - fade) * 0.0008f
                    var l = limit(left[i] * level * fade)
                    var r = limit(right[i] * level * fade)
                    if (abs(l) > peak) peak = abs(l)
                    if (abs(r) > peak) peak = abs(r)
                    val mono = (l + r) * 0.5f
                    // one-pole splits: bass < ~150 Hz, mid ~150-2000 Hz, treble above
                    lpBass += 0.021f * (mono - lpBass)
                    lpMid += 0.25f * (mono - lpMid)
                    val bass = lpBass
                    val mid = lpMid - lpBass
                    val treble = mono - lpMid
                    sumSq += (mono * mono).toDouble()
                    lowSq += (bass * bass).toDouble()
                    midSq += (mid * mid).toDouble()
                    highSq += (treble * treble).toDouble()
                    pcm[2 * i] = (l * 32767f).toInt().toShort()
                    pcm[2 * i + 1] = (r * 32767f).toInt().toShort()
                }
                track.write(pcm, 0, pcm.size)
                val n = BLOCK_FRAMES.toDouble()
                _bands.value = AudioBands(
                    rms = kotlin.math.sqrt(sumSq / n).toFloat().coerceIn(0f, 1f),
                    bass = (kotlin.math.sqrt(lowSq / n).toFloat() * 4f).coerceIn(0f, 1f),
                    mid = (kotlin.math.sqrt(midSq / n).toFloat() * 4f).coerceIn(0f, 1f),
                    treble = (kotlin.math.sqrt(highSq / n).toFloat() * 6f).coerceIn(0f, 1f),
                    peak = peak,
                )
            }
            // short fade-out
            pcm.fill(0)
            track.write(pcm, 0, pcm.size)
        } finally {
            runCatching { track.stop() }
            track.release()
        }
    }

    /** Soft-knee peak limiter: linear below the knee, smooth saturation up to [LIMIT_CEILING]. */
    private fun limit(x: Float): Float {
        val knee = LIMIT_CEILING * 0.7f
        val a = abs(x)
        if (a <= knee) return x
        val over = (a - knee) / (LIMIT_CEILING - knee)
        val y = knee + (LIMIT_CEILING - knee) * tanh(over)
        return if (x < 0f) -y else y
    }

    private fun triggerStep(step: Int) {
        val s16 = step % 16
        if (s16 % 8 == 0) kickEnv = 1f
        if (s16 % 4 == 2) hatEnv = 0.6f
        if (s16 % 2 == 0) {
            bassEnv = 1f
            bassFreq = bassRoots[(step / 16) % bassRoots.size]
        }
        arpVoice = 1 - arpVoice
        arpEnv[arpVoice] = 0.7f
        arpFreq[arpVoice] = arpNotes[step % arpNotes.size]
    }

    private fun synthesize(left: FloatArray, right: FloatArray) {
        val samplesPerStep = SAMPLE_RATE * 60.0 / bpm / 4.0 // sixteenth notes
        val sr = SAMPLE_RATE.toFloat()
        for (i in left.indices) {
            if (samplesIntoStep <= 0.0) {
                triggerStep(stepIndex)
                stepIndex++
                samplesIntoStep += samplesPerStep
            }
            samplesIntoStep -= 1.0

            // kick
            var kick = 0f
            if (kickEnv > 0.0005f) {
                val f = 45f + 105f * kickEnv * kickEnv
                kickPhase += TWO_PI * f / sr
                if (kickPhase > TWO_PI) kickPhase -= TWO_PI
                kick = sin(kickPhase) * kickEnv * 0.55f
                kickEnv *= exp(-1f / (0.18f * sr))
            }

            // hi-hat (high-passed noise)
            var hat = 0f
            if (hatEnv > 0.0005f) {
                val noise = rng.nextFloat() * 2f - 1f
                hat = (noise - hatPrevNoise) * 0.5f * hatEnv * 0.18f
                hatPrevNoise = noise
                hatEnv *= exp(-1f / (0.035f * sr))
            }

            // bassline: fundamental + soft second harmonic
            var bass = 0f
            if (bassEnv > 0.0005f) {
                bassPhase += TWO_PI * bassFreq / sr
                if (bassPhase > TWO_PI) bassPhase -= TWO_PI
                bass = (sin(bassPhase) + 0.3f * sin(2f * bassPhase)) * bassEnv * 0.28f
                bassEnv *= exp(-1f / (0.16f * sr))
            }

            // arpeggiator
            var arp = 0f
            for (v in 0..1) {
                if (arpEnv[v] > 0.0005f) {
                    arpPhase[v] += TWO_PI * arpFreq[v] / sr
                    if (arpPhase[v] > TWO_PI) arpPhase[v] -= TWO_PI
                    arp += (sin(arpPhase[v]) + 0.2f * sin(3f * arpPhase[v])) * arpEnv[v] * 0.12f
                    arpEnv[v] *= exp(-1f / (0.22f * sr))
                }
            }

            val centre = kick + bass
            left[i] = centre + hat * 0.8f + arp * 1.0f
            right[i] = centre + hat * 1.0f + arp * 0.75f
        }
    }
}

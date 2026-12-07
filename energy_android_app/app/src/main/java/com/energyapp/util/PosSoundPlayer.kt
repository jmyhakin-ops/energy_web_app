package com.energyapp.util

import android.media.AudioAttributes
import android.media.AudioFormat
import android.media.AudioTrack
import kotlin.math.PI
import kotlin.math.exp
import kotlin.math.sin

/**
 * Generates clean, melodic forecourt POS notification chimes via AudioTrack PCM synthesis
 * so chimes play crisply on any Android POS / Samsung device without external MP3 assets.
 */
object PosSoundPlayer {

    private const val SAMPLE_RATE = 44100
    @Volatile
    private var lastAlertSoundMs: Long = 0L

    /**
     * Prevents overlapping chimes when both foreground monitor and SalesViewModel
     * observe the exact same incoming C2B payment within a 1.8s window.
     */
    @Synchronized
    private fun claimAlertWindow(): Boolean {
        val now = System.currentTimeMillis()
        return if (now - lastAlertSoundMs > 1800L) {
            lastAlertSoundMs = now
            true
        } else {
            false
        }
    }

    /**
     * Gentle sparkling two-note ascending chime played when a new unlinked C2B M-Pesa
     * payment arrives on the Till feed.
     */
    fun playNewUnlinkedTransactionChime() {
        if (!claimAlertWindow()) return
        playNotes(
            notes = listOf(
                Note(freqHz = 987.77, durationMs = 150, gapAfterMs = 20, gain = 0.85),  // B5
                Note(freqHz = 1318.51, durationMs = 250, gapAfterMs = 20, gain = 0.92), // E6
                Note(freqHz = 1567.98, durationMs = 280, gapAfterMs = 0, gain = 0.92)   // G6
            ),
            usage = AudioAttributes.USAGE_NOTIFICATION_EVENT
        )
    }

    /**
     * Extra-loud crystal forecourt notification chime played alongside OS heads-up popups
     * when a new unlinked C2B M-Pesa payment arrives on the Till.
     */
    fun playLoudC2BAlertNotification() {
        if (!claimAlertWindow()) return
        playNotes(
            notes = listOf(
                Note(freqHz = 880.00, durationMs = 120, gapAfterMs = 15, gain = 0.92),  // A5
                Note(freqHz = 1174.66, durationMs = 120, gapAfterMs = 15, gain = 0.95), // D6
                Note(freqHz = 1479.98, durationMs = 135, gapAfterMs = 15, gain = 0.95), // F#6
                Note(freqHz = 1760.00, durationMs = 310, gapAfterMs = 0, gain = 0.98)   // A6
            ),
            usage = AudioAttributes.USAGE_NOTIFICATION_RINGTONE
        )
    }

    /**
     * Upbeat three-note crystal confirmation chime played when a pump attendant
     * successfully links a payment (C2B link / Reconcile / M-Pesa confirmed).
     */
    fun playPaymentLinkedSuccessChime() {
        playNotes(
            notes = listOf(
                Note(freqHz = 659.25, durationMs = 105, gapAfterMs = 15, gain = 0.65),  // E5
                Note(freqHz = 830.61, durationMs = 105, gapAfterMs = 15, gain = 0.70),  // G#5
                Note(freqHz = 1046.50, durationMs = 120, gapAfterMs = 15, gain = 0.75), // C6
                Note(freqHz = 1318.51, durationMs = 260, gapAfterMs = 0, gain = 0.82)   // E6
            ),
            usage = AudioAttributes.USAGE_NOTIFICATION_EVENT
        )
    }

    private data class Note(
        val freqHz: Double,
        val durationMs: Int,
        val gapAfterMs: Int,
        val gain: Double
    )

    private fun playNotes(
        notes: List<Note>,
        usage: Int = AudioAttributes.USAGE_NOTIFICATION_EVENT
    ) {
        Thread {
            try {
                val totalSamples = notes.sumOf {
                    ((it.durationMs + it.gapAfterMs) * SAMPLE_RATE) / 1000
                }
                if (totalSamples <= 0) return@Thread

                val pcm = ShortArray(totalSamples)
                var cursor = 0

                for (n in notes) {
                    val noteSamples = (n.durationMs * SAMPLE_RATE) / 1000
                    val gapSamples = (n.gapAfterMs * SAMPLE_RATE) / 1000
                    val attackSamples = (SAMPLE_RATE * 0.008).toInt().coerceAtLeast(1)

                    for (i in 0 until noteSamples) {
                        val t = i.toDouble() / SAMPLE_RATE
                        val attack = if (i < attackSamples) i.toDouble() / attackSamples else 1.0
                        val decay = exp(-4.8 * (i.toDouble() / noteSamples))
                        // Fundamental + soft octave overtone for crystal bell warmth
                        val wave = 0.78 * sin(2.0 * PI * n.freqHz * t) +
                            0.22 * sin(2.0 * PI * (n.freqHz * 2.0) * t)
                        val sampleVal = (wave * attack * decay * n.gain * Short.MAX_VALUE)
                            .toInt()
                            .coerceIn(Short.MIN_VALUE.toInt(), Short.MAX_VALUE.toInt())
                        pcm[cursor + i] = sampleVal.toShort()
                    }
                    cursor += noteSamples + gapSamples
                }

                val attrs = AudioAttributes.Builder()
                    .setUsage(usage)
                    .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                    .build()

                val format = AudioFormat.Builder()
                    .setEncoding(AudioFormat.ENCODING_PCM_16BIT)
                    .setSampleRate(SAMPLE_RATE)
                    .setChannelMask(AudioFormat.CHANNEL_OUT_MONO)
                    .build()

                val bufferSize = (pcm.size * 2).coerceAtLeast(
                    AudioTrack.getMinBufferSize(
                        SAMPLE_RATE,
                        AudioFormat.CHANNEL_OUT_MONO,
                        AudioFormat.ENCODING_PCM_16BIT
                    )
                )

                val track = AudioTrack.Builder()
                    .setAudioAttributes(attrs)
                    .setAudioFormat(format)
                    .setTransferMode(AudioTrack.MODE_STATIC)
                    .setBufferSizeInBytes(bufferSize)
                    .build()

                track.write(pcm, 0, pcm.size)
                track.play()

                val playMs = (totalSamples * 1000L) / SAMPLE_RATE + 140L
                Thread.sleep(playMs)
                track.stop()
                track.release()
            } catch (_: Throwable) {
                // Fail safely without impacting POS checkout
            }
        }.apply {
            isDaemon = true
            start()
        }
    }
}

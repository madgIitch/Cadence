package app.cadence.wear.sync

import kotlin.math.abs

internal enum class Origin { SENSOR, SIMULATOR }
internal data class Sample(
    val timeMs: Long, val origin: Origin, val bpm: Double? = null,
    val accelerationNorm: Double? = null, val reliable: Boolean = true,
)

internal data class Window(val bpm: Double?, val moving: Boolean?)
internal enum class Warning(val pulses: Int) { RED(3), PULSE(3), AMBER(2), STILL(2) }

private fun List<Double>.median(): Double? {
    if (isEmpty()) return null
    val values = sorted()
    return (values[(size - 1) / 2] + values[size / 2]) / 2
}

/** El tiempo procede del mismo reloj monotónico que SensorEvent.timestamp. */
internal class SignalWindows(private var start: Long, private val origin: Origin) {
    private val pulses = mutableListOf<Double>()
    private var seconds = 0
    private var total = 0.0
    private var count = 0
    private var lastPulse = -1L
    var recent: Double? = null
        private set

    fun add(sample: Sample) {
        val offset = sample.timeMs - start
        if (sample.origin != origin || !sample.reliable || offset !in 0L..9999L) return
        sample.bpm?.takeIf { it.isFinite() && it > 0 && sample.timeMs > lastPulse }?.let {
            lastPulse = sample.timeMs
            recent = it
            pulses.add(it)
        }
        sample.accelerationNorm?.takeIf { it.isFinite() && it >= 0 }?.let {
            seconds = seconds or (1 shl (offset / 1000).toInt())
            total += abs(it - 9.81)
            count++
        }
    }

    fun advance(now: Long, emit: (Window) -> Unit) {
        if (now - lastPulse >= 10000) recent = null
        if (now < start + 10000) return
        val missed = (now - start) / 10000
        val motion = if (Integer.bitCount(seconds) >= 8) total / count >= 0.5 else null
        // Tras suspensión no reproducir ventanas antiguas ni inventar muestras.
        val result = if (missed > 1) Window(null, null) else Window(pulses.median(), motion)
        start += missed * 10000
        pulses.clear()
        seconds = 0
        total = 0.0
        count = 0
        emit(result)
    }
}

internal class Detector {
    private val calibration = mutableListOf<Double>()
    var reference: Double? = null
        private set
    val calibrationCount get() = if (reference == null) calibration.size else 6
    private var elevated = 0
    private var still = 0

    fun clearStreaks() {
        calibration.clear()
        elevated = 0
        still = 0
    }

    fun evaluate(window: Window): Set<Warning> {
        val quiet = window.moving == false
        still = if (quiet) still + 1 else 0
        val bpm = window.bpm
        val base = reference
        if (base == null) {
            if (quiet && bpm != null) calibration.add(bpm) else calibration.clear()
            if (calibration.size == 6) {
                reference = calibration.median()
                calibration.clear()
            }
        }
        elevated = if (quiet && bpm != null && base != null && bpm >= base + 20) elevated + 1 else 0
        return buildSet {
            if (elevated >= 3) add(Warning.PULSE)
            if (still >= 180) add(Warning.STILL)
        }
    }
}

internal class Alerts {
    private var source: ReadingMode? = null
    private var lastId: String? = null
    private var previous: Energy? = null
    private var ongoing = emptySet<Warning>()
    private val notified = mutableMapOf<Warning, Long>()

    fun reading(mode: ReadingMode, id: String?, energy: Energy?): Warning? {
        if (mode == source && id == lastId) return null
        val before = previous.takeIf { mode == source }
        source = mode
        lastId = id
        previous = energy
        return when {
            before == null || energy == null -> null
            energy == Energy.RECOVERY && before != energy -> Warning.RED
            energy == Energy.MAINTENANCE && before == Energy.PEAK -> Warning.AMBER
            else -> null
        }
    }

    fun choose(now: Long, transition: Warning?, signals: Set<Warning>?): Warning? {
        val fresh = if (signals == null) emptySet() else signals - ongoing
        if (signals != null) ongoing = signals
        val result = Warning.entries.firstOrNull {
            (it == transition || it in fresh) && now - (notified[it] ?: -300000L) >= 300000L
        }
        if (result != null) notified[result] = now
        return result
    }
}

internal const val GUIDE_MS = 120000L
internal enum class Phase(val title: String, val pulses: Int) {
    INHALE("Inhala", 1), HOLD("Mantén", 2), EXHALE("Exhala", 3)
}

internal fun phaseAt(elapsed: Long): Phase? = when {
    elapsed !in 0 until GUIDE_MS -> null
    elapsed % 10000 < 4000 -> Phase.INHALE
    elapsed % 10000 < 6000 -> Phase.HOLD
    else -> Phase.EXHALE
}

internal fun guideTime(start: Long?, now: Long) =
    if (start == null) 0L else (now - start).coerceIn(0, GUIDE_MS)

internal fun effectiveSeconds(start: Long, end: Long, paused: Long) =
    ((end - start - paused).coerceAtLeast(0) / 1000).coerceAtMost(Int.MAX_VALUE.toLong()).toInt()

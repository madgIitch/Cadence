package app.cadence.wear.sync

import android.content.Context
import android.content.Intent
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.os.VibrationEffect
import android.os.Vibrator
import android.provider.Settings
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import app.cadence.wear.BuildConfig
import java.time.Instant

internal enum class Scenario(val label: String, val pulse: Double?, val norm: Double?) {
    REST("Estable", 65.0, 9.81), HIGH("Subida", 90.0, 9.81),
    MOVING("Movimiento", 90.0, 11.0), STILL("Sin pulso", null, 9.81), GAP("Sin señal", null, null)
}

/** Una instancia por proceso. Los callbacks del servicio, Firestore y Compose usan el hilo principal. */
internal class SessionCoach(
    private val context: Context,
    private val model: WatchSync,
    private val publisher: LivePublisher,
) {
    private val handler = Handler(Looper.getMainLooper())
    private val vibrator = context.getSystemService(Vibrator::class.java)
    private var lastReading: Pair<ReadingMode, String?>? = null
    private var alerts = Alerts()
    private var detector = Detector()
    private var windows: SignalWindows? = null
    private var signals: Set<Warning>? = null
    private var lastFake = -1000L
    private var phaseIndex = -1
    var sessionId: String? = null
        private set
    var origin by mutableStateOf<Origin?>(null)
        private set
    var scenario by mutableStateOf(Scenario.REST)
        private set
    var status by mutableStateOf("")
        private set
    var calibration by mutableStateOf(0)
        private set
    var sharing by mutableStateOf(false)
        private set
    var pulse by mutableStateOf<Double?>(null)
        private set
    var moving by mutableStateOf<Boolean?>(null)
        private set
    var warning by mutableStateOf<Warning?>(null)
        private set
    var guideElapsed by mutableStateOf(0L)
        private set

    private val timer = object : Runnable {
        override fun run() {
            if (sessionId == null) return
            tick()
            handler.postDelayed(this, if (model.cached.block?.guideStart != null) 100 else 500)
        }
    }

    fun bind(block: Block?) {
        val next = block?.takeIf { it.delivery == Delivery.ACTIVE }?.session?.id
        if (next == sessionId) return
        stop()
        vibrator?.cancel()
        handler.removeCallbacks(timer)
        sessionId = next
        alerts = Alerts()
        lastReading = null
        warning = null
        phaseIndex = -1
        guideElapsed = 0
        if (next != null) {
            readTransition()
            handler.post(timer)
        }
    }

    @Suppress("DEPRECATION") // En API 30–32 se consulta el ajuste global antes de usar el vibrador.
    fun vibrate(count: Int, long: Boolean = false) {
        if (vibrator?.hasVibrator() != true ||
            Settings.System.getInt(context.contentResolver, Settings.System.HAPTIC_FEEDBACK_ENABLED, 1) == 0) return
        val pattern = LongArray(count * 2) { if (it == 0) 0 else if (it % 2 == 0) 120 else if (long) 300 else 75 }
        val effect = VibrationEffect.createWaveform(pattern, -1)
        if (android.os.Build.VERSION.SDK_INT >= 33) {
            vibrator.vibrate(effect, android.os.VibrationAttributes.createForUsage(android.os.VibrationAttributes.USAGE_TOUCH))
        } else {
            vibrator.vibrate(effect)
        }
    }

    fun startSensors() {
        val id = sessionId ?: return
        if (origin != null) return
        if (!context.canMeasure()) {
            status = "Sin permiso para medir"
            return
        }
        status = "Conectando sensores…"
        origin = Origin.SENSOR
        try {
            context.startForegroundService(Intent(context, MeasurementService::class.java).putExtra("session", id))
        } catch (_: RuntimeException) {
            stop("Medición no disponible")
        }
    }

    fun connected(heart: Boolean, motion: Boolean) {
        if (origin != Origin.SENSOR) return
        status = when {
            !heart -> "Sin sensor de pulso"
            !motion -> "Sin acelerómetro"
            else -> "Sensores del reloj"
        }
        resetWindows()
    }

    fun simulate() {
        if (!BuildConfig.FIREBASE_EMULATORS || sessionId == null || origin != null) return
        scenario = Scenario.REST
        origin = Origin.SIMULATOR
        status = "Simulación"
        resetWindows()
    }

    fun nextScenario() {
        scenario = Scenario.entries[(scenario.ordinal + 1) % Scenario.entries.size]
    }

    fun share(value: Boolean) {
        sharing = value && origin != null && sessionId != null
        publisher.enable(sharing)
    }

    fun stop(reason: String = "") {
        val wasReal = origin == Origin.SENSOR
        origin = null
        if (wasReal) context.stopService(Intent(context, MeasurementService::class.java))
        share(false)
        resetWindows()
        status = reason
        if (warning == Warning.PULSE || warning == Warning.STILL) dismiss()
    }

    private fun resetWindows(keepReference: Boolean = false) {
        windows = origin?.let { SignalWindows(SystemClock.elapsedRealtime(), it) }
        if (keepReference) detector.clearStreaks() else detector = Detector()
        calibration = detector.calibrationCount
        pulse = null
        moving = null
        signals = emptySet()
        lastFake = -1000L
    }

    fun dismiss() {
        warning = null
        vibrator?.cancel()
    }

    fun guideChanged(start: Long?) {
        dismiss()
        phaseIndex = -1
        guideElapsed = 0
        resetWindows(keepReference = true)
        alerts.choose(SystemClock.elapsedRealtime(), null, emptySet())
        if (start != null) tick()
    }

    fun sample(value: Sample) {
        if (model.cached.block?.guideStart != null) return
        windows?.advance(value.timeMs, ::window)
        windows?.add(value)
    }

    private fun window(value: Window) {
        moving = value.moving
        signals = detector.evaluate(value)
        calibration = detector.calibrationCount
        val id = sessionId ?: return
        val uid = model.uid ?: return
        if (model.online && sharing) publisher.publish(uid, id, origin ?: return, value)
    }

    private fun readTransition(): Warning? {
        val cached = model.cached
        val reading = cached.currentReading(Instant.now())
        val key = cached.mode to reading?.id
        if (key == lastReading) return null
        lastReading = key
        return alerts.reading(cached.mode, reading?.id, cached.currentPlan(reading)?.energy)
    }

    private fun tick() {
        val now = SystemClock.elapsedRealtime()
        if (origin == Origin.SENSOR && !context.canMeasure()) stop("Permiso retirado")
        val start = model.cached.block?.guideStart
        val transition = readTransition()
        if (start != null) {
            guideElapsed = guideTime(start, System.currentTimeMillis())
            val phase = phaseAt(guideElapsed)
            if (phase == null) {
                model.finishGuide()
                return
            }
            val index = (guideElapsed / 10000).toInt() * 3 + phase.ordinal
            if (index != phaseIndex) {
                phaseIndex = index
                vibrate(phase.pulses)
            }
            return
        }
        windows?.advance(now, ::window)
        if (origin == Origin.SIMULATOR && now - lastFake >= 1000) {
            lastFake = now
            sample(Sample(now, Origin.SIMULATOR, scenario.pulse, scenario.norm))
        }
        pulse = windows?.recent
        val candidate = alerts.choose(now, transition, signals)
        signals = null
        if (candidate != null && candidate.ordinal <= (warning?.ordinal ?: Int.MAX_VALUE)) {
            warning = candidate
            vibrate(candidate.pulses)
        }
    }
}

package app.cadence.wear.sync

import app.cadence.wear.model.BiometricReading
import app.cadence.wear.model.ReadingSource
import kotlinx.serialization.Serializable
import java.time.Instant

@Serializable
enum class ReadingMode { SIMULATOR, REAL }

@Serializable
data class PersonalBaseline(val hrvRmssdMs: Double, val restingHeartRateBpm: Double)

@Serializable
internal data class HealthSnapshot(
    val source: String,
    val provider: String,
    val synchronizedAt: String,
    val observedDate: String? = null,
    val expiresAt: String? = null,
    val hrvRmssdMs: Double? = null,
    val heartRateBpm: Double? = null,
    val sleepMinutes: Double? = null,
    val movementLevel: Double? = null,
    val baselineDays: Int,
    val baseline: PersonalBaseline? = null,
    val missing: List<String>,
) {
    fun expired(now: Instant) = expiresAt?.let { Instant.parse(it) <= now } == true

    fun reading(now: Instant): BiometricReading? {
        if (source != "sensor" || provider != "google-health" ||
            baseline == null || missing.isNotEmpty() || expiresAt == null || expired(now)
        ) return null
        return BiometricReading(
            id = synchronizedAt,
            capturedAt = synchronizedAt,
            source = ReadingSource.SENSOR,
            hrvRmssdMs = hrvRmssdMs ?: return null,
            heartRateBpm = heartRateBpm ?: return null,
            sleepMinutes = sleepMinutes,
            movementLevel = movementLevel ?: return null,
        )
    }

    fun issue(now: Instant): String = when {
        expired(now) -> "Lectura caducada"
        baselineDays < 7 -> "Calibración: $baselineDays de 7 días"
        missing.isNotEmpty() -> "Falta " + missing.joinToString(", ") {
            when (it) {
                "hrv" -> "HRV"
                "pulse" -> "pulso"
                "movement" -> "movimiento"
                else -> "línea base"
            }
        }
        else -> "Esperando datos reales"
    }
}

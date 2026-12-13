package app.cadence.wear.model

import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable

// Espejo manual de packages/shared (Zod). La fuente de verdad es el JSON Schema de shared:
// el test de contrato (packages/shared/test/kotlin-contract.test.ts) falla si algo diverge.
// Las fechas son ISO-8601 UTC en String; el parseo a tipos de fecha llega con las features que las usan.

@Serializable
enum class CognitiveLoad {
    @SerialName("high") HIGH,
    @SerialName("medium") MEDIUM,
    @SerialName("mechanical") MECHANICAL,
}

@Serializable
enum class TaskStatus {
    @SerialName("todo") TODO,
    @SerialName("in_progress") IN_PROGRESS,
    @SerialName("done") DONE,
    @SerialName("skipped") SKIPPED,
}

@Serializable
enum class SessionStatus {
    @SerialName("active") ACTIVE,
    @SerialName("completed") COMPLETED,
    @SerialName("interrupted") INTERRUPTED,
}

@Serializable
enum class ReadingSource {
    @SerialName("sensor") SENSOR,
    @SerialName("simulator") SIMULATOR,
}

@Serializable
data class Task(
    val id: String,
    val title: String,
    val subject: String,
    val durationMin: Int,
    val cognitiveLoad: CognitiveLoad,
    val deadline: String? = null,
    val urgent: Boolean? = null,
    val difficulty: Int? = null,
    val status: TaskStatus,
    val createdAt: String,
    val updatedAt: String,
)

@Serializable
data class StudySession(
    val id: String,
    val taskId: String,
    val startedAt: String,
    val endedAt: String? = null,
    val plannedMin: Int,
    val activeSeconds: Int? = null,
    val finalCci: Int? = null,
    val status: SessionStatus,
)

@Serializable
data class BiometricReading(
    val id: String,
    val capturedAt: String,
    val source: ReadingSource,
    val hrvRmssdMs: Double,
    val heartRateBpm: Double,
    val sleepMinutes: Double? = null,
    val movementLevel: Double,
)

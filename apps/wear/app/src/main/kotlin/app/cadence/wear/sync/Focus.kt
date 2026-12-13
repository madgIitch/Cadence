package app.cadence.wear.sync

import app.cadence.wear.model.CognitiveLoad

internal val CognitiveLoad.label get() = when (this) {
    CognitiveLoad.HIGH -> "Alta"
    CognitiveLoad.MEDIUM -> "Media"
    CognitiveLoad.MECHANICAL -> "Mecánica"
}

internal fun StudyPlan.lighterThan(current: PlannedBlock): PlannedBlock? =
    blocks.firstOrNull { candidate ->
        !candidate.deferred && when (current.task.cognitiveLoad) {
            CognitiveLoad.HIGH -> candidate.task.cognitiveLoad != CognitiveLoad.HIGH
            CognitiveLoad.MEDIUM -> candidate.task.cognitiveLoad == CognitiveLoad.MECHANICAL
            CognitiveLoad.MECHANICAL -> false
        }
    }

internal const val PAUSE_SECONDS = 15 * 60L

internal fun remainingSeconds(endMillis: Long, nowMillis: Long, durationSeconds: Long): Long =
    ((endMillis - nowMillis + 999) / 1000).coerceIn(0, durationSeconds)

package app.cadence.wear.sync

import app.cadence.wear.model.BiometricReading
import app.cadence.wear.model.CognitiveLoad
import app.cadence.wear.model.Task
import app.cadence.wear.model.TaskStatus
import java.time.Instant
import kotlin.math.roundToInt

enum class Energy(val blockMinutes: Int) {
    PEAK(45), MAINTENANCE(25), RECOVERY(0),
}

data class PlannedBlock(val task: Task, val minutes: Int, val urgent: Boolean) {
    val deferred: Boolean get() = minutes == 0
}

data class StudyPlan(val cci: Int, val energy: Energy, val blocks: List<PlannedBlock>)

/** Port del motor CAD-002 en packages/shared. El mismo instante de lectura fija el orden en ambos clientes. */
fun computePlan(
    reading: BiometricReading,
    tasks: List<Task>,
    now: Instant,
    baseline: PersonalBaseline = PersonalBaseline(42.0, 65.0),
): StudyPlan {
    fun ramp(value: Double, zero: Double, full: Double) =
        ((value - zero) / (full - zero)).coerceIn(0.0, 1.0) * 100

    val components = buildList {
        add(ramp(reading.hrvRmssdMs / baseline.hrvRmssdMs, .5, 1.2) to .40)
        add(ramp(reading.heartRateBpm - baseline.restingHeartRateBpm, 30.0, 0.0) to .25)
        add(ramp(reading.movementLevel, 0.0, .3) to .10)
        reading.sleepMinutes?.let { add(ramp(it, 240.0, 420.0) to .25) }
    }
    val cci = (components.sumOf { (score, weight) -> score * weight } / components.sumOf { it.second })
        .roundToInt().coerceIn(0, 100)
    val energy = energyFor(cci)

    val blocks = tasks.filter { it.status == TaskStatus.TODO || it.status == TaskStatus.IN_PROGRESS }
        .map { task ->
            val hoursLeft = task.deadline?.let { (Instant.parse(it).toEpochMilli() - now.toEpochMilli()) / 3_600_000.0 }
            val urgency = when {
                hoursLeft == null -> if (task.urgent == true) 1.0 else 0.0
                hoursLeft <= 0 -> 1.0
                else -> 1.0 / (1.0 + hoursLeft / 48)
            }
            val weight = when (energy) {
                Energy.PEAK -> when (task.cognitiveLoad) {
                    CognitiveLoad.HIGH -> 1.0
                    CognitiveLoad.MEDIUM -> .6
                    CognitiveLoad.MECHANICAL -> .3
                }
                Energy.MAINTENANCE -> when (task.cognitiveLoad) {
                    CognitiveLoad.HIGH -> 0.0
                    CognitiveLoad.MEDIUM -> .8
                    CognitiveLoad.MECHANICAL -> 1.0
                }
                Energy.RECOVERY -> 0.0
            }
            val minutes = if (weight == 0.0) 0 else minOf(task.durationMin, energy.blockMinutes)
            val block = PlannedBlock(task, minutes, task.urgent == true || (hoursLeft != null && hoursLeft <= 24))
            ScoredBlock(block, urgency, if (block.deferred) urgency else .5 * weight + .5 * urgency)
        }
        .sortedWith(compareBy<ScoredBlock> { it.block.deferred }
            .thenByDescending { it.priority }
            .thenByDescending { it.urgency }
            .thenBy { Instant.parse(it.block.task.createdAt).toEpochMilli() }
            .thenBy { it.block.task.id })
        .map { it.block }
    return StudyPlan(cci, energy, blocks)
}

private data class ScoredBlock(val block: PlannedBlock, val urgency: Double, val priority: Double)

internal fun energyFor(cci: Int): Energy = when {
    cci >= 70 -> Energy.PEAK
    cci >= 40 -> Energy.MAINTENANCE
    else -> Energy.RECOVERY
}

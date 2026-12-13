package app.cadence.wear.sync

import app.cadence.wear.model.CognitiveLoad
import app.cadence.wear.model.Task
import app.cadence.wear.model.TaskStatus
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class FocusTest {
    private fun block(id: String, load: CognitiveLoad, minutes: Int = 20) = PlannedBlock(
        Task(id, id, "Física", 20, load, status = TaskStatus.TODO, createdAt = "", updatedAt = ""),
        minutes, false,
    )

    @Test
    fun energyBoundaries() {
        assertEquals(listOf(Energy.RECOVERY, Energy.RECOVERY, Energy.MAINTENANCE,
            Energy.MAINTENANCE, Energy.PEAK, Energy.PEAK), listOf(0, 39, 40, 69, 70, 100).map(::energyFor))
    }

    @Test
    fun lighterUsesPlanOrderAndExcludesDeferredAndEqualLoads() {
        val high = block("a", CognitiveLoad.HIGH)
        val medium = block("b", CognitiveLoad.MEDIUM)
        val low = block("c", CognitiveLoad.MECHANICAL)
        val blocks = listOf(high, medium.copy(minutes = 0), medium, low)
        val plan = StudyPlan(80, Energy.PEAK, blocks)
        assertEquals(medium, plan.lighterThan(high))
        assertEquals(low, plan.lighterThan(medium))
        assertNull(plan.lighterThan(low))
        assertEquals(low, plan.copy(blocks = listOf(high, low, medium)).lighterThan(high))
        assertNull(plan.copy(blocks = emptyList()).lighterThan(high))
    }

    @Test
    fun pauseUsesAbsoluteDeadlineAndRoundsUpUntilExpiry() {
        val start = 1_800_000_000_000L
        fun after(elapsed: Long) = remainingSeconds(start + PAUSE_SECONDS * 1000, start + elapsed, PAUSE_SECONDS)
        assertEquals(900L, after(-1000))
        assertEquals(900L, after(0))
        assertEquals(780L, after(120_000))
        assertEquals(1L, after(899_999))
        assertEquals(0L, after(900_000))
        assertEquals(0L, after(910_000))
    }
}

package app.cadence.wear.sync

import app.cadence.wear.model.BiometricReading
import app.cadence.wear.model.Task
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json
import org.junit.Assert.assertEquals
import org.junit.Test
import java.time.Instant

class PlannerTest {
    private val json = Json { ignoreUnknownKeys = true }

    @Test
    fun `reproduce el CCI y el orden validados por el motor TypeScript`() {
        val fixtures = checkNotNull(javaClass.getResource("/cci-scenarios.json")).readText()
        val data = json.decodeFromString<Fixtures>(fixtures)
        for (scenario in data.scenarios) {
            val plan = computePlan(scenario.reading, data.tasks, Instant.parse(data.nowIso))
            assertEquals(scenario.id, scenario.expected.cci, plan.cci)
            assertEquals(scenario.id, scenario.expected.state, plan.energy.name.lowercase())
            assertEquals(scenario.id, scenario.expected.recommendedBlockMin, plan.energy.blockMinutes)
            assertEquals(scenario.id, scenario.expectedPlan.items, plan.blocks.mapIndexed { index, block ->
                Item(block.task.id, index + 1, block.deferred, block.urgent, block.minutes)
            })
        }
    }

    @Test
    fun `usa la linea base personal y deja de usar un plan real caducado`() {
        val fixtures = checkNotNull(javaClass.getResource("/cci-scenarios.json")).readText()
        val plans = json.decodeFromString<Fixtures>(fixtures)
        val health = checkNotNull(javaClass.getResource("/google-health-plan.json")).readText()
        val fixture = json.decodeFromString<RealFixture>(health)
        val now = Instant.parse(plans.nowIso)
        val reading = checkNotNull(fixture.snapshot.reading(now))
        val plan = computePlan(reading, plans.tasks, now, checkNotNull(fixture.snapshot.baseline))
        assertEquals(fixture.cci, plan.cci)
        assertEquals(fixture.state, plan.energy.name.lowercase())
        val expected = plans.scenarios.first { it.expected.state == fixture.state }.expectedPlan
        assertEquals(expected.items, plan.blocks.mapIndexed { index, block ->
            Item(block.task.id, index + 1, block.deferred, block.urgent, block.minutes)
        })
        assertEquals(null, fixture.snapshot.reading(Instant.parse(fixture.snapshot.expiresAt)))
    }

    @Serializable private data class RealFixture(val snapshot: HealthSnapshot, val cci: Int, val state: String)

    @Serializable private data class Fixtures(val nowIso: String, val tasks: List<Task>, val scenarios: List<Scenario>)
    @Serializable private data class Scenario(val id: String, val reading: BiometricReading, val expected: Expected, val expectedPlan: Plan)
    @Serializable private data class Expected(val cci: Int, val state: String, val recommendedBlockMin: Int)
    @Serializable private data class Plan(val items: List<Item>)
    @Serializable private data class Item(val taskId: String, val order: Int, val deferred: Boolean, val urgent: Boolean, val blockMin: Int)
}

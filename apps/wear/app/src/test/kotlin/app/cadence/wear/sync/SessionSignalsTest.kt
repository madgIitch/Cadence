package app.cadence.wear.sync

import org.junit.Assert.*
import org.junit.Test

class SessionSignalsTest {
    @Test fun windowNeedsEightDistinctSecondsAndFreshReliablePulse() {
        val windows = SignalWindows(0, Origin.SENSOR)
        val out = mutableListOf<Window>()
        fun fill(n: Int, norm: Double) {
            repeat(n) { windows.add(Sample(out.size * 10000L + it * 1000, Origin.SENSOR, accelerationNorm = norm)) }
        }
        fill(7, 9.81)
        windows.add(Sample(0, Origin.SENSOR, 90.0, 9.81, reliable = false))
        windows.add(Sample(1, Origin.SIMULATOR, 80.0))
        windows.add(Sample(2, Origin.SENSOR, Double.NaN))
        windows.advance(9999, out::add)
        assertTrue(out.isEmpty())
        windows.advance(10000, out::add)
        assertEquals(Window(null, null), out.single())
        fill(8, 10.31)
        listOf(70.0, 68.0, 90.0, 72.0).forEachIndexed { i, bpm ->
            windows.add(Sample(10000L + i, Origin.SENSOR, bpm))
        }
        windows.add(Sample(10003, Origin.SENSOR, 200.0))
        windows.advance(20000, out::add)
        assertEquals(Window(71.0, true), out.last())
        fill(10, 9.81)
        windows.advance(30000, out::add)
        assertEquals(Window(null, false), out.last())
        assertNull(windows.recent)
    }

    @Test fun pulseRequiresCalibrationAndConsecutiveQuietWindows() {
        val detector = Detector()
        fun quiet(bpm: Double) = detector.evaluate(Window(bpm, false))
        repeat(5) { quiet(100.0) }
        detector.evaluate(Window(null, false))
        listOf(60.0, 62.0, 64.0, 66.0, 68.0, 90.0).forEach { quiet(it) }
        assertEquals(65.0, detector.reference)
        repeat(3) { assertTrue(quiet(84.9).isEmpty()) }
        for (gap in listOf(Window(null, false), Window(110.0, true), Window(90.0, null))) {
            repeat(2) { assertTrue(quiet(85.0).isEmpty()) }
            assertTrue(detector.evaluate(gap).isEmpty())
        }
        repeat(2) { assertTrue(quiet(85.0).isEmpty()) }
        assertEquals(setOf(Warning.PULSE), quiet(85.0))
    }

    @Test fun inactivityDoesNotRequireHeartRate() {
        val detector = Detector()
        repeat(179) { assertTrue(detector.evaluate(Window(null, false)).isEmpty()) }
        assertEquals(setOf(Warning.STILL), detector.evaluate(Window(null, false)))
        assertTrue(detector.evaluate(Window(null, true)).isEmpty())
    }

    @Test fun cciDoesNotAlertOnInitialDuplicateOrSourceChange() {
        val alerts = Alerts()
        assertNull(alerts.reading(ReadingMode.REAL, "a", Energy.PEAK))
        assertNull(alerts.reading(ReadingMode.REAL, "a", Energy.RECOVERY))
        assertEquals(Warning.AMBER, alerts.reading(ReadingMode.REAL, "b", Energy.MAINTENANCE))
        assertEquals(Warning.RED, alerts.reading(ReadingMode.REAL, "c", Energy.RECOVERY))
        assertNull(alerts.reading(ReadingMode.REAL, "d", Energy.RECOVERY))
        assertNull(alerts.reading(ReadingMode.REAL, "e", Energy.PEAK))
        assertNull(alerts.reading(ReadingMode.SIMULATOR, "f", Energy.RECOVERY))
    }

    @Test fun prioritizesTransitionsAndRequiresRecoveryAndCooldown() {
        val alerts = Alerts()
        val both = setOf(Warning.PULSE, Warning.STILL)
        assertEquals(Warning.RED, alerts.choose(0, Warning.RED, both))
        assertNull(alerts.choose(300000, null, both))
        alerts.choose(310000, null, emptySet())
        assertEquals(Warning.PULSE, alerts.choose(320000, Warning.AMBER, both))
        alerts.choose(330000, null, emptySet())
        assertNull(alerts.choose(619999, null, setOf(Warning.PULSE)))
        assertNull(alerts.choose(630000, null, setOf(Warning.PULSE)))
        alerts.choose(640000, null, emptySet())
        assertEquals(Warning.AMBER, alerts.choose(650000, Warning.AMBER, setOf(Warning.STILL)))
    }

    @Test fun guideAndStudyUseAbsoluteTimes() {
        repeat(12) {
            val t = it * 10000L
            assertEquals(Phase.INHALE, phaseAt(t))
            assertEquals(Phase.HOLD, phaseAt(t + 4000))
            assertEquals(Phase.EXHALE, phaseAt(t + 6000))
            assertEquals(Phase.EXHALE, phaseAt(t + 9999))
        }
        assertNull(phaseAt(120000))
        assertEquals(120000L, guideTime(1000, 160000))
        assertEquals(39, effectiveSeconds(1000, 160990, guideTime(1000, 160000)))
        assertEquals(10, effectiveSeconds(0, 15500, guideTime(5000, 10500)))
        assertEquals(0, effectiveSeconds(500, 300, 0))
    }
}

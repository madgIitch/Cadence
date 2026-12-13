package app.cadence.wear

import android.Manifest
import android.os.Build
import androidx.activity.compose.BackHandler
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.wear.compose.material.Text
import app.cadence.wear.model.CognitiveLoad
import app.cadence.wear.sync.Block
import app.cadence.wear.sync.GUIDE_MS
import app.cadence.wear.sync.Origin
import app.cadence.wear.sync.SessionCoach
import app.cadence.wear.sync.StudyPlan
import app.cadence.wear.sync.Warning
import app.cadence.wear.sync.WatchSync
import app.cadence.wear.sync.phaseAt
import java.time.Instant
import kotlin.math.roundToInt

@Composable
private fun Link(label: String, onTap: () -> Unit) {
    Text(label, color = Blue, fontSize = 12.sp, lineHeight = 14.sp, textAlign = TextAlign.Center,
        modifier = Modifier.clickable(role = Role.Button, onClick = onTap).padding(5.dp))
}

@Composable
internal fun StudyScreen(
    model: WatchSync, block: Block, plan: StudyPlan?, sync: String,
    modifier: Modifier, ring: Float, color: Color, account: () -> Unit,
) {
    val coach = model.coach
    var monitoring by remember(block.session.id) { mutableStateOf(false) }
    val warning = coach.warning
    val guide = block.guideStart != null
    val breathe = { monitoring = false; model.beginGuide() }
    BackHandler(guide || warning != null || monitoring) {
        when {
            guide -> model.finishGuide()
            warning != null -> coach.dismiss()
            else -> monitoring = false
        }
    }
    when {
        guide -> Breathing(coach.guideElapsed, model::finishGuide)
        warning != null -> WatchFace(modifier, ring, color) {
            val alternative = plan?.blocks?.firstOrNull {
                !it.deferred && it.task.cognitiveLoad == CognitiveLoad.MECHANICAL && it.task.id != block.session.taskId
            }
            Heading(when (warning) {
                Warning.RED -> "Mejor una pausa"
                Warning.PULSE -> "Pulso más alto"
                Warning.AMBER -> "Bajó tu energía"
                Warning.STILL -> "¿Te apetece moverte?"
            })
            Text(when {
                warning == Warning.AMBER && alternative != null -> "Más ligera · ${alternative.task.title}"
                warning == Warning.STILL -> "30 min sin apenas movimiento"
                else -> "Puedes parar 2 minutos"
            }, color = Muted, fontSize = 12.sp, textAlign = TextAlign.Center, maxLines = 2, overflow = TextOverflow.Ellipsis)
            Action("Respirar · 2 min", onClick = breathe)
            Link("Seguir estudiando", coach::dismiss)
        }
        monitoring -> Monitor(coach) { monitoring = false }
        else -> WatchFace(modifier, ring, color) {
            Link(sync, account)
            if (model.localError) Text("Error al guardar", color = Amber, fontSize = 12.sp)
            val bpm = coach.pulse?.roundToInt()?.let { "$it lpm" } ?: "Sin pulso reciente"
            val label = when (coach.origin) {
                Origin.SENSOR -> "Reloj · $bpm"
                Origin.SIMULATOR -> "Sim. · $bpm"
                null -> block.subject
            }
            Text(label, color = Muted, fontSize = 12.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
            val duration = block.session.plannedMin * 60L
            Timer(Instant.parse(block.session.startedAt).toEpochMilli() + duration * 1000 + block.pausedMs, duration)
            Action("Completar", color = Light, onClick = model::complete)
            Row {
                Link("Medición") { monitoring = true }
                Link("Respirar", breathe)
            }
        }
    }
}

@Composable
private fun Monitor(coach: SessionCoach, back: () -> Unit) {
    val id = coach.sessionId
    val permissions = rememberLauncherForActivityResult(ActivityResultContracts.RequestMultiplePermissions()) {
        if (coach.sessionId == id) coach.startSensors()
    }
    WatchFace {
        if (coach.origin == null) {
            Heading("Medición local")
            Text(coach.status.ifEmpty { "Pulso y movimiento" }, color = Muted, fontSize = 12.sp, textAlign = TextAlign.Center)
            Action("Activar sensores") {
                val ask = mutableListOf(Manifest.permission.BODY_SENSORS)
                if (Build.VERSION.SDK_INT >= 33) ask.add(Manifest.permission.POST_NOTIFICATIONS)
                permissions.launch(ask.toTypedArray())
            }
            if (BuildConfig.FIREBASE_EMULATORS) Link("Simular señales", coach::simulate)
        } else {
            if (coach.origin == Origin.SIMULATOR) Link("Sim. · ${coach.scenario.label}", coach::nextScenario)
            else Text(coach.status, color = Muted, fontSize = 12.sp, textAlign = TextAlign.Center)
            val pulse = coach.pulse?.let { "${it.roundToInt()} lpm" } ?: "Pulso —"
            val motion = when (coach.moving) { true -> "Activa"; false -> "Quieta"; null -> "Muñeca —" }
            Text("$pulse · $motion", color = Light, fontSize = 12.sp)
            Text(if (coach.calibration == 6) "Referencia lista" else "Calibración · ${coach.calibration}/6",
                color = Muted, fontSize = 11.sp, lineHeight = 12.sp)
            Action("Detener", color = Light) { coach.stop() }
            Link(if (coach.sharing) "Dejar de compartir" else "Compartir en web") { coach.share(!coach.sharing) }
        }
        Link("Volver", back)
    }
}

@Composable
private fun Breathing(elapsed: Long, finish: () -> Unit) {
    val phase = phaseAt(elapsed) ?: return
    val t = (elapsed % 10000) / 1000f
    val scale = when {
        t < 4 -> t / 4
        t < 6 -> 1f
        else -> (10 - t) / 4
    }
    WatchFace(progress = elapsed.toFloat() / GUIDE_MS) {
        Box(contentAlignment = Alignment.Center) {
            Canvas(Modifier.size(86.dp)) {
                val radius = size.minDimension * (0.32f + 0.16f * scale)
                drawCircle(Blue.copy(alpha = 0.16f), radius)
                drawCircle(Blue, radius, style = Stroke(2.dp.toPx()))
            }
            Text(phase.title, color = Light, fontSize = 13.sp)
        }
        Text("Ciclo ${elapsed / 10000 + 1} de 12", color = Muted, fontSize = 12.sp)
        Action("Reanudar", onClick = finish)
    }
}

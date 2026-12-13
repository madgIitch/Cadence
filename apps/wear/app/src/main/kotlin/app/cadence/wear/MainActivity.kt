package app.cadence.wear

import android.os.Bundle
import android.util.Log
import android.view.WindowManager
import androidx.activity.ComponentActivity
import androidx.activity.compose.BackHandler
import androidx.activity.compose.setContent
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawWithCache
import androidx.compose.ui.draw.drawWithContent
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.RoundRect
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.PathMeasure
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.platform.LocalSoftwareKeyboardController
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.wear.compose.material.MaterialTheme
import androidx.wear.compose.material.Text
import app.cadence.wear.sync.Delivery
import app.cadence.wear.sync.Energy
import app.cadence.wear.sync.PAUSE_SECONDS
import app.cadence.wear.sync.ReadingMode
import app.cadence.wear.sync.WatchSync
import app.cadence.wear.sync.computePlan
import app.cadence.wear.sync.firebase
import app.cadence.wear.sync.label
import app.cadence.wear.sync.lighterThan
import app.cadence.wear.sync.remainingSeconds
import java.time.Instant
import kotlinx.coroutines.delay

private val Light = Color(0xFFF5F5F0)
private val Muted = Color(0xFFC9CCD6)
private val Blue = Color(0xFF7FA0FF)
private val Amber = Color(0xFFF2A65A)

class MainActivity : ComponentActivity() {
    private var sync: WatchSync? = null

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        sync = firebase(this)?.let { (auth, store) -> WatchSync(applicationContext, auth, store) }
        if (BuildConfig.FIREBASE_EMULATORS) {
            window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        }
        setContent {
            MaterialTheme {
                val model = sync
                if (model == null) {
                    WatchFace { Text("Configura Firebase para conectar el reloj.", color = Light, textAlign = TextAlign.Center) }
                } else {
                    Watch(model)
                }
            }
        }
    }

    override fun onDestroy() {
        sync?.close()
        super.onDestroy()
    }
}

@Composable
private fun Watch(model: WatchSync) {
    val uid = model.uid
    var showAccount by remember(uid) { mutableStateOf(false) }
    if (uid == null) {
        SignIn(model)
        return
    }

    BackHandler(enabled = showAccount) { showAccount = false }
    if (showAccount) {
        WatchFace {
            Text("Ajustes", color = Light, fontSize = 17.sp)
            val mode = model.cached.mode
            Text(if (mode == ReadingMode.REAL) "Modo actual: Datos reales" else "Modo actual: Simulador",
                color = Muted, fontSize = 12.sp)
            Action(if (mode == ReadingMode.REAL) "Usar simulador" else "Usar datos reales") {
                model.selectMode(if (mode == ReadingMode.REAL) ReadingMode.SIMULATOR else ReadingMode.REAL)
                showAccount = false
            }
            Action("Cerrar sesión", onClick = model::signOut)
            Text("Volver", color = Blue, modifier = Modifier.clickable { showAccount = false }.padding(6.dp))
        }
        return
    }

    val cached = model.cached
    val real = cached.mode == ReadingMode.REAL
    val health = cached.realHealth
    val expiry = health?.expiresAt?.let(Instant::parse)
    var now by remember(uid, real, expiry) { mutableStateOf(Instant.now()) }
    LaunchedEffect(real, expiry) {
        if (real && expiry != null) {
            while (now < expiry) {
                delay((expiry.toEpochMilli() - now.toEpochMilli()).coerceIn(1, 60_000))
                now = Instant.now()
            }
        }
    }
    val reading = if (real) health?.reading(now) else cached.reading
    val baseline = if (real) health?.baseline else null
    val tasks = cached.tasks
    val plan = remember(reading, tasks, baseline) {
        if (reading != null && tasks != null) {
            val evaluatedAt = Instant.parse(reading.capturedAt)
            if (baseline == null) computePlan(reading, tasks, evaluatedAt) else computePlan(reading, tasks, evaluatedAt, baseline)
        } else null
    }
    var selected by remember(uid, plan, real, cached.block) {
        mutableStateOf(plan?.blocks?.firstOrNull { !it.deferred })
    }
    val next = selected
    val pauseEnd = model.pauseEnd
    val block = cached.block
    val energyColor = when (plan?.energy) {
        Energy.PEAK -> Color(0xFF61E6A7)
        Energy.MAINTENANCE -> Amber
        Energy.RECOVERY -> Color(0xFFFF7979)
        null -> Blue
    }
    val syncLabel = when {
        model.syncError -> "Fallo de sincronización"
        !model.online -> "Sin conexión"
        else -> "Conectado"
    }
    val ring = (plan?.cci ?: 0) / 100f

    // Antes de registrar la latencia se dibuja la composición que contiene este plan.
    val drawMarker = remember(reading?.id, plan, uid) { DrawMarker() }
    val instrumentation = if (BuildConfig.FIREBASE_EMULATORS && !real && reading != null && plan != null) {
        Modifier.drawWithContent {
            drawContent()
            if (!drawMarker.logged) {
                drawMarker.logged = true
                val order = plan.blocks.joinToString(",") { it.task.id }
                Log.i("CadenceSync", "CADENCE_RENDERED ${reading.id} ${System.currentTimeMillis()} ${plan.cci} $order")
            }
        }
    } else Modifier

    WatchFace(instrumentation, ring, energyColor) {
        Text(
            syncLabel, color = Muted, fontSize = 11.sp, lineHeight = 13.sp,
            modifier = Modifier.clickable { if (model.syncError) model.retrySync() else showAccount = true }
                .semantics { contentDescription = if (model.syncError) "Reintentar sincronización" else "Cuenta: $syncLabel" }
                .padding(vertical = 3.dp),
        )
        if (model.localError) Text("No se pudo guardar en el reloj", color = Amber, fontSize = 12.sp)
        if (pauseEnd != null) {
            Heading("Pausa")
            Timer(pauseEnd, PAUSE_SECONDS) { model.finishPause(pauseEnd) }
            Action("Finalizar pausa", color = Light) { model.finishPause(pauseEnd) }
            return@WatchFace
        }
        when (block?.delivery) {
            Delivery.ACTIVE -> {
                Text(block.subject, color = Muted, fontSize = 13.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
                val duration = block.session.plannedMin * 60L
                Timer(Instant.parse(block.session.startedAt).toEpochMilli() + duration * 1000, duration)
                Text("de ${block.session.plannedMin} min", color = Muted, fontSize = 11.sp)
                Action("Completar", color = Light, onClick = model::complete)
            }
            Delivery.PENDING -> {
                Heading("Bloque completado")
                Text("Pendiente de envío", color = Amber, fontSize = 13.sp)
            }
            Delivery.REJECTED -> {
                Heading("No se pudo enviar")
                Action("Reintentar", onClick = model::retryBlock)
            }
            Delivery.CONFIRMED -> {
                Heading("Bloque completado")
                Text("${block.session.plannedMin} min · Sesión sincronizada", color = Muted, fontSize = 12.sp,
                    textAlign = TextAlign.Center)
                Action("Siguiente", onClick = model::acknowledge)
            }
            null -> {
                val source = if (real) listOfNotNull("Datos reales", health?.observedDate).joinToString(" · ") else "Simulador"
                Text(
                    buildAnnotatedString {
                        append(source)
                        if (plan != null) {
                            append(if (real) "\n" else "  ·  ")
                            withStyle(SpanStyle(color = energyColor, fontSize = 14.sp, fontWeight = FontWeight.Bold)) {
                                append("CCI ${plan.cci}")
                            }
                        }
                    },
                    color = Muted, fontSize = 11.sp, lineHeight = 16.sp, textAlign = TextAlign.Center,
                )
                when {
                    reading == null && real -> {
                        Heading(health?.issue(now) ?: "Esperando datos reales")
                        Action("Usar simulador") { model.selectMode(ReadingMode.SIMULATOR) }
                    }
                    reading == null -> Heading("Esperando al simulador")
                    plan == null -> Heading("Esperando tareas")
                    plan.blocks.isEmpty() -> Heading("Sin tareas pendientes")
                    plan.energy == Energy.RECOVERY -> {
                        Heading("Mejor una pausa")
                        Text("15 min sin pantalla", color = Muted, fontSize = 12.sp)
                        Action("Empezar pausa", color = energyColor, onClick = model::startPause)
                    }
                    next != null -> {
                        Heading(next.task.title)
                        Text("${next.minutes} min · ${next.task.cognitiveLoad.label}", color = Muted,
                            fontSize = 12.sp, lineHeight = 14.sp)
                        Action("Iniciar", color = energyColor) { model.start(next) }
                        plan.lighterThan(next)?.let { lighter ->
                            Text("Más ligera", color = Blue, fontSize = 12.sp, lineHeight = 14.sp,
                                fontWeight = FontWeight.SemiBold,
                                modifier = Modifier.clickable(role = Role.Button) { selected = lighter }
                                    .padding(horizontal = 8.dp, vertical = 5.dp))
                        }
                    }
                    else -> Heading("Sin bloque adecuado")
                }
            }
        }
    }
}

private class DrawMarker(var logged: Boolean = false)

@Composable
private fun WatchFace(
    modifier: Modifier = Modifier,
    progress: Float = 0f,
    accent: Color = Blue,
    content: @Composable () -> Unit,
) {
    val round = LocalConfiguration.current.isScreenRound
    Box(
        modifier.fillMaxSize().background(Color.Black).drawWithCache {
            val width = 4.dp.toPx()
            val style = Stroke(width = width, cap = StrokeCap.Round)
            val track = Color(0xFF23262E)
            if (round) {
                val inset = Offset(width, width)
                val bounds = Size(size.width - 2 * width, size.height - 2 * width)
                onDrawBehind {
                    drawArc(track, -90f, 360f, false, inset, bounds, style = style)
                    if (progress > 0) drawArc(accent, -90f, 360f * progress, false, inset, bounds, style = style)
                }
            } else {
                val frame = Path().apply {
                    addRoundRect(RoundRect(width, width, size.width - width, size.height - width, CornerRadius(20.dp.toPx())))
                }
                val segment = Path()
                val measure = PathMeasure().apply { setPath(frame, true) }
                measure.getSegment(0f, measure.length * progress, segment)
                onDrawBehind {
                    drawPath(frame, track, style = style)
                    if (progress > 0) drawPath(segment, accent, style = style)
                }
            }
        },
        contentAlignment = Alignment.Center,
    ) {
        Column(
            modifier = Modifier.padding(horizontal = if (round) 24.dp else 14.dp, vertical = 10.dp).verticalScroll(rememberScrollState()),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(2.dp),
        ) { content() }
    }
}

@Composable
private fun Heading(value: String) {
    Text(value, color = Light, fontSize = 16.sp, lineHeight = 18.sp, fontWeight = FontWeight.SemiBold, textAlign = TextAlign.Center,
        maxLines = 2, overflow = TextOverflow.Ellipsis)
}

@Composable
private fun Action(label: String, color: Color = Blue, enabled: Boolean = true, onClick: () -> Unit) {
    Box(
        Modifier.widthIn(min = 96.dp).heightIn(min = 38.dp).clip(CircleShape)
            .background(if (enabled) color else Muted)
            .clickable(enabled = enabled, role = Role.Button, onClick = onClick)
            .padding(horizontal = 10.dp, vertical = 5.dp),
        contentAlignment = Alignment.Center,
    ) {
        Text(label, fontSize = 13.sp, lineHeight = 15.sp, fontWeight = FontWeight.Bold,
            textAlign = TextAlign.Center, color = Color.Black)
    }
}

@Composable
private fun Timer(end: Long, duration: Long, onFinished: () -> Unit = {}) {
    var remaining by remember(end) {
        mutableLongStateOf(remainingSeconds(end, System.currentTimeMillis(), duration))
    }
    LaunchedEffect(end) {
        while (remaining > 0) {
            delay(250)
            remaining = remainingSeconds(end, System.currentTimeMillis(), duration)
        }
        onFinished()
    }
    Text("${remaining / 60}:${(remaining % 60).toString().padStart(2, '0')}", color = Light, fontSize = 36.sp)
}

@Composable
private fun SignIn(model: WatchSync) {
    var email by remember { mutableStateOf("") }
    var password by remember { mutableStateOf("") }
    var enterPassword by remember { mutableStateOf(false) }
    val focusManager = LocalFocusManager.current
    val keyboard = LocalSoftwareKeyboardController.current
    val advance = {
        focusManager.clearFocus()
        keyboard?.hide()
        enterPassword = true
    }
    val submit = {
        if (password.isNotEmpty() && !model.signingIn) {
            keyboard?.hide()
            focusManager.clearFocus()
            model.signIn(email, password)
        }
    }
    BackHandler(enabled = enterPassword && !model.signingIn) { enterPassword = false }
    WatchFace {
        Heading("Cuenta del reloj")
        val label = if (enterPassword) "Contraseña" else "Correo"
        val value = if (enterPassword) password else email
        BasicTextField(
            value = value,
            onValueChange = { if (enterPassword) password = it else email = it },
            modifier = Modifier.semantics { contentDescription = label },
            enabled = !model.signingIn,
            textStyle = TextStyle(color = Light, fontSize = 15.sp),
            cursorBrush = SolidColor(Blue),
            singleLine = true,
            keyboardOptions = KeyboardOptions(
                keyboardType = if (enterPassword) KeyboardType.Password else KeyboardType.Email,
                imeAction = if (enterPassword) ImeAction.Done else ImeAction.Next,
            ),
            keyboardActions = KeyboardActions(
                onNext = { if (email.isNotBlank()) advance() },
                onDone = { submit() },
            ),
            visualTransformation = if (enterPassword) PasswordVisualTransformation() else VisualTransformation.None,
            decorationBox = { field ->
                Box(Modifier.background(Color(0xFF23262E)).padding(8.dp)) {
                    if (value.isEmpty()) Text(label, color = Muted, fontSize = 15.sp)
                    field()
                }
            },
        )
        if (model.authError) Text("Revisa tus datos de acceso", color = Amber, fontSize = 12.sp)
        if (enterPassword) {
            Action(if (model.signingIn) "Conectando…" else "Entrar", enabled = password.isNotEmpty() && !model.signingIn, onClick = submit)
        } else {
            Action("Continuar", enabled = email.isNotBlank(), onClick = advance)
        }
    }
}

package app.cadence.wear.sync

import android.content.Context
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import app.cadence.wear.BuildConfig
import app.cadence.wear.model.BiometricReading
import app.cadence.wear.model.ReadingSource
import app.cadence.wear.model.SessionStatus
import app.cadence.wear.model.StudySession
import app.cadence.wear.model.Task
import com.google.firebase.FirebaseApp
import com.google.firebase.FirebaseOptions
import com.google.firebase.auth.FirebaseAuth
import com.google.firebase.firestore.DocumentSnapshot
import com.google.firebase.firestore.FirebaseFirestore
import com.google.firebase.firestore.ListenerRegistration
import com.google.firebase.firestore.MetadataChanges
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.encodeToJsonElement
import kotlinx.serialization.json.jsonPrimitive
import java.time.Instant
import java.util.UUID
import org.json.JSONObject

internal fun firebase(context: Context): Pair<FirebaseAuth, FirebaseFirestore>? {
    if (BuildConfig.FIREBASE_PROJECT_ID.isBlank() || BuildConfig.FIREBASE_APP_ID.isBlank() ||
        BuildConfig.FIREBASE_API_KEY.isBlank()
    ) return null
    val existing = FirebaseApp.getApps(context).firstOrNull { it.name == "cadence" }
    val app = existing ?: FirebaseApp.initializeApp(
        context,
        FirebaseOptions.Builder()
            .setProjectId(BuildConfig.FIREBASE_PROJECT_ID)
            .setApplicationId(BuildConfig.FIREBASE_APP_ID)
            .setApiKey(BuildConfig.FIREBASE_API_KEY)
            .build(),
        "cadence",
    )
    val auth = FirebaseAuth.getInstance(app)
    val store = FirebaseFirestore.getInstance(app)
    if (existing == null && BuildConfig.FIREBASE_EMULATORS) {
        auth.useEmulator("10.0.2.2", 9099)
        store.useEmulator("10.0.2.2", 8080)
    }
    return auth to store
}

@Serializable
internal enum class Delivery { ACTIVE, PENDING, CONFIRMED, REJECTED }

@Serializable
internal data class Block(
    val session: StudySession,
    val title: String,
    val subject: String,
    val delivery: Delivery = Delivery.ACTIVE,
    val guideStart: Long? = null,
    val pausedMs: Long = 0,
)

@Serializable
internal data class CachedWatch(
    val reading: BiometricReading? = null,
    val realHealth: HealthSnapshot? = null,
    val mode: ReadingMode = ReadingMode.SIMULATOR,
    val tasks: List<Task>? = null,
    val block: Block? = null,
)

internal fun CachedWatch.currentReading(now: Instant) =
    if (mode == ReadingMode.REAL) realHealth?.reading(now) else reading

internal fun CachedWatch.currentPlan(value: BiometricReading?): StudyPlan? {
    if (value == null || tasks == null) return null
    val time = Instant.parse(value.capturedAt)
    val baseline = realHealth?.baseline.takeIf { mode == ReadingMode.REAL }
    return if (baseline == null) computePlan(value, tasks, time) else computePlan(value, tasks, time, baseline)
}

internal class WatchSync(context: Context, private val auth: FirebaseAuth, private val store: FirebaseFirestore) {
    private val publisher = LivePublisher(context, auth, store)
    val coach = SessionCoach(context, this, publisher)
    private val cache = context.getSharedPreferences("cadence-watch-${BuildConfig.FIREBASE_PROJECT_ID}", Context.MODE_PRIVATE)
    private val pauses = context.getSharedPreferences("cadence-pauses-${BuildConfig.FIREBASE_PROJECT_ID}", Context.MODE_PRIVATE)
    var pauseEnd by mutableStateOf<Long?>(null)
        private set

    private val json = Json { ignoreUnknownKeys = true }
    private var listeners = emptyList<ListenerRegistration>()
    private var generation = 0
    private var tasksOnline = false
    private var readingOnline = false
    private var sending: String? = null

    var uid by mutableStateOf<String?>(null)
        private set
    var cached by mutableStateOf(CachedWatch())
        private set
    var syncError by mutableStateOf(false)
        private set
    var localError by mutableStateOf(false)
        private set
    var online by mutableStateOf(false)
        private set
    var authError by mutableStateOf(false)
        private set
    var signingIn by mutableStateOf(false)
        private set

    private val authListener = FirebaseAuth.AuthStateListener {
        val next = it.currentUser?.uid
        if (next != uid) bind(next)
    }

    init {
        auth.addAuthStateListener(authListener)
    }

    fun signIn(email: String, password: String) {
        if (signingIn) return
        signingIn = true
        authError = false
        auth.signInWithEmailAndPassword(email.trim(), password).addOnCompleteListener {
            signingIn = false
            authError = !it.isSuccessful
        }
    }

    fun signOut() {
        coach.bind(null)
        auth.signOut()
        bind(null)
    }

    fun retrySync() {
        bind(uid)
    }

    private fun bind(next: String?) {
        if (next != uid) coach.bind(null)
        generation++
        listeners.forEach { it.remove() }
        listeners = emptyList()
        uid = next
        syncError = false
        localError = false
        authError = false
        tasksOnline = false
        readingOnline = false
        online = false
        sending = null
        cached = next?.let { cache.getString(it, null) }?.let {
            runCatching { json.decodeFromString<CachedWatch>(it) }.getOrNull()
        } ?: CachedWatch()
        pauseEnd = next?.let { pauses.getLong(it, 0L) }?.takeIf {
            cached.block == null && it > System.currentTimeMillis()
        }
        coach.bind(cached.block)
        if (next == null) return

        val activeGeneration = generation
        val user = store.collection("users").document(next)
        listeners = listOf(
            user.collection("tasks").addSnapshotListener(MetadataChanges.INCLUDE) { snapshot, error ->
                if (!isCurrent(next, activeGeneration)) return@addSnapshotListener
                if (error != null) {
                    syncError = true
                    tasksOnline = false
                } else if (snapshot != null) {
                    tasksOnline = !snapshot.metadata.isFromCache
                    if (tasksOnline || snapshot.documents.isNotEmpty()) {
                        val tasks = snapshot.documents.mapNotNull(::parseTask)
                        // Una caché parcial del SDK nunca reemplaza el último conjunto completo.
                        if (tasksOnline || cached.tasks == null) save(cached.copy(tasks = tasks))
                    }
                }
                updateConnection()
            },
            user.collection("readings").document("simulator").addSnapshotListener(MetadataChanges.INCLUDE) { snapshot, error ->
                if (!isCurrent(next, activeGeneration)) return@addSnapshotListener
                if (error != null) {
                    syncError = true
                    readingOnline = false
                } else if (snapshot != null) {
                    readingOnline = !snapshot.metadata.isFromCache
                    val reading = parseReading(snapshot)
                    if (reading != null && (readingOnline || cached.reading == null)) save(cached.copy(reading = reading))
                }
                updateConnection()
            },
            user.collection("readings").document("google-health").addSnapshotListener(MetadataChanges.INCLUDE) { snapshot, error ->
                if (!isCurrent(next, activeGeneration)) return@addSnapshotListener
                if (error == null && snapshot != null && !snapshot.metadata.isFromCache) {
                    val realHealth = snapshot.data?.let {
                        runCatching {
                            json.decodeFromString<HealthSnapshot>(JSONObject(it).toString()).also { health ->
                                Instant.parse(health.synchronizedAt)
                                health.expiresAt?.let(Instant::parse)
                            }
                        }.getOrNull()
                    }
                    save(cached.copy(realHealth = realHealth))
                }
            },
        )
    }

    fun selectMode(mode: ReadingMode) {
        save(cached.copy(mode = mode))
    }

    private fun isCurrent(owner: String, expectedGeneration: Int) =
        generation == expectedGeneration && uid == owner && auth.currentUser?.uid == owner

    // Los documentos del SDK contienen primitivos y números Long o Double.
    private inline fun <reified T> decode(document: DocumentSnapshot): T? {
        val data = document.data ?: return null
        return runCatching {
            val fields = data.mapNotNull { (key, value) ->
                val primitive = when (value) {
                    is Number -> JsonPrimitive(value)
                    is Boolean -> JsonPrimitive(value)
                    is String -> JsonPrimitive(value)
                    else -> null
                }
                primitive?.let { key to it }
            }.toMap()
            json.decodeFromJsonElement(kotlinx.serialization.serializer<T>(), JsonObject(fields))
        }.getOrNull()
    }

    private fun parseTask(document: DocumentSnapshot): Task? {
        val task = decode<Task>(document) ?: return null
        return runCatching {
            Instant.parse(task.createdAt)
            Instant.parse(task.updatedAt)
            task.deadline?.let(Instant::parse)
            task.takeIf {
                it.id == document.id && it.title.length in 1..200 && it.subject.length in 1..100 &&
                    it.durationMin in 5..480 && (it.difficulty == null || it.difficulty in 1..10)
            }
        }.getOrNull()
    }

    private fun parseReading(document: DocumentSnapshot): BiometricReading? {
        val reading = decode<BiometricReading>(document) ?: return null
        return runCatching {
            Instant.parse(reading.capturedAt)
            reading.takeIf {
                it.source == ReadingSource.SIMULATOR && it.id.isNotEmpty() &&
                    it.hrvRmssdMs.isFinite() && it.hrvRmssdMs > 0 && it.heartRateBpm in 30.0..220.0 &&
                    (it.sleepMinutes == null || it.sleepMinutes in 0.0..1440.0) && it.movementLevel in 0.0..1.0
            }
        }.getOrNull()
    }

    private fun updateConnection() {
        online = tasksOnline && readingOnline
        if (online) publisher.cleanup()
        sendPending()
    }

    private fun save(value: CachedWatch): Boolean {
        val owner = uid ?: return false
        if (auth.currentUser?.uid != owner) return false
        if (cached == value) return true
        if (!cache.edit().putString(owner, json.encodeToString(CachedWatch.serializer(), value)).commit()) {
            localError = true
            return false
        }
        cached = value
        coach.bind(value.block)
        localError = false
        return true
    }

    fun startPause() {
        if (pauseEnd != null || cached.block != null) return
        setPause(System.currentTimeMillis() + PAUSE_SECONDS * 1000)
        if (pauseEnd != null) coach.vibrate(1, long = true)
    }

    fun finishPause(expectedEnd: Long) {
        if (pauseEnd == expectedEnd) setPause(null)
    }

    private fun setPause(end: Long?) {
        val owner = uid ?: return
        if (auth.currentUser?.uid != owner) return
        val edit = pauses.edit()
        if (end == null) edit.remove(owner) else edit.putLong(owner, end)
        localError = !edit.commit()
        if (!localError || end == null) pauseEnd = end
    }

    fun start(task: PlannedBlock) {
        if (pauseEnd != null || cached.block != null || task.deferred) return
        val session = StudySession(
            id = UUID.randomUUID().toString(),
            taskId = task.task.id,
            startedAt = Instant.now().toString(),
            plannedMin = task.minutes,
            status = SessionStatus.ACTIVE,
        )
        if (save(cached.copy(block = Block(session, task.task.title, task.task.subject)))) coach.vibrate(1)
    }

    fun beginGuide() {
        val block = cached.block?.takeIf { it.delivery == Delivery.ACTIVE && it.guideStart == null } ?: return
        val now = System.currentTimeMillis()
        if (save(cached.copy(block = block.copy(guideStart = now)))) coach.guideChanged(now)
    }

    fun finishGuide() {
        val block = cached.block ?: return
        val start = block.guideStart ?: return
        val paused = block.pausedMs + guideTime(start, System.currentTimeMillis())
        if (save(cached.copy(block = block.copy(guideStart = null, pausedMs = paused)))) coach.guideChanged(null)
    }

    fun complete() {
        val block = cached.block?.takeIf { it.delivery == Delivery.ACTIVE } ?: return
        if (block.guideStart != null) return
        val start = Instant.parse(block.session.startedAt)
        val end = maxOf(Instant.now(), start)
        val session = block.session.copy(
            endedAt = end.toString(),
            activeSeconds = effectiveSeconds(start.toEpochMilli(), end.toEpochMilli(), block.pausedMs),
            finalCci = cached.currentPlan(cached.currentReading(end))?.cci,
            status = SessionStatus.COMPLETED,
        )
        if (save(cached.copy(block = block.copy(session = session, delivery = Delivery.PENDING)))) sendPending()
    }

    fun retryBlock() {
        val block = cached.block?.takeIf { it.delivery == Delivery.REJECTED } ?: return
        if (save(cached.copy(block = block.copy(delivery = Delivery.PENDING)))) sendPending()
    }

    fun acknowledge() {
        if (cached.block?.delivery == Delivery.CONFIRMED) save(cached.copy(block = null))
    }

    private fun sendPending() {
        val owner = uid ?: return
        val block = cached.block?.takeIf { it.delivery == Delivery.PENDING } ?: return
        val id = block.session.id
        val expected = generation
        if (!online || sending != null || !isCurrent(owner, expected)) return

        sending = id
        val session = block.session
        val data = mutableMapOf<String, Any>(
            "id" to id,
            "taskId" to session.taskId,
            "startedAt" to session.startedAt,
            "endedAt" to requireNotNull(session.endedAt),
            "plannedMin" to session.plannedMin,
            "status" to json.encodeToJsonElement(session.status).jsonPrimitive.content,
        )
        session.activeSeconds?.let { data["activeSeconds"] = it }
        session.finalCci?.let { data["finalCci"] = it }
        store.collection("users").document(owner).collection("sessions").document(id).set(data)
            .addOnCompleteListener { result ->
                if (!isCurrent(owner, expected)) return@addOnCompleteListener
                sending = null
                val delivery = if (result.isSuccessful) Delivery.CONFIRMED else Delivery.REJECTED
                save(cached.copy(block = block.copy(delivery = delivery)))
            }
    }
}

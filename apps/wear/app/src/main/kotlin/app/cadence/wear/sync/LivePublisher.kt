package app.cadence.wear.sync

import android.content.Context
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import app.cadence.wear.BuildConfig
import com.google.firebase.auth.FirebaseAuth
import com.google.firebase.firestore.FirebaseFirestore
import java.time.Instant

/** Solo se persiste el identificador que permite retirar el último resumen tras una desconexión. */
internal class LivePublisher(context: Context, private val auth: FirebaseAuth, private val db: FirebaseFirestore) {
    private val pending = context.getSharedPreferences("live-${BuildConfig.FIREBASE_PROJECT_ID}", Context.MODE_PRIVATE)
    @Volatile private var generation = 0
    private var publishing = false
    private var cleaning = false
    private var lastAttempt = -10000L
    private val handler = Handler(Looper.getMainLooper())
    private val retry = Runnable { cleanup() }
    var enabled = false
        private set

    fun enable(value: Boolean) {
        enabled = value
        generation++
        if (!value) cleanup()
    }

    fun cleanup() {
        val uid = auth.currentUser?.uid ?: return
        val id = pending.getString(uid, null) ?: return
        if (enabled || publishing || cleaning) return
        handler.removeCallbacks(retry)
        cleaning = true
        val doc = db.collection("users").document(uid).collection("live").document("current")
        db.runTransaction { tx ->
            if (tx.get(doc).getString("sessionId") == id) tx.delete(doc)
            true
        }.addOnCompleteListener {
            cleaning = false
            if (it.isSuccessful && pending.getString(uid, null) == id) pending.edit().remove(uid).apply()
            if (!it.isSuccessful && !enabled && auth.currentUser?.uid == uid) handler.postDelayed(retry, 15000)
        }
    }

    fun publish(uid: String, id: String, origin: Origin, window: Window) {
        val now = SystemClock.elapsedRealtime()
        if (!enabled || auth.currentUser?.uid != uid || publishing || cleaning || now - lastAttempt < 10000) return
        val data = mutableMapOf<String, Any>(
            "sessionId" to id, "source" to origin.name.lowercase(), "capturedAt" to Instant.now().toString(),
        )
        window.bpm?.takeIf { it <= 300 }?.let { data["heartRateBpm"] = it }
        window.moving?.let { data["moving"] = it }
        if (data.size == 3) return
        val token = generation
        val doc = db.collection("users").document(uid).collection("live").document("current")
        pending.edit().putString(uid, id).apply()
        publishing = true
        lastAttempt = now
        // Las transacciones requieren red. Un set() normal encolaría la muestra offline.
        db.runTransaction { tx ->
            tx.get(doc)
            if (token == generation && auth.currentUser?.uid == uid && SystemClock.elapsedRealtime() - now < 10000) {
                tx.set(doc, data)
            }
            true
        }.addOnCompleteListener {
            publishing = false
            if (!enabled) cleanup()
        }
    }
}

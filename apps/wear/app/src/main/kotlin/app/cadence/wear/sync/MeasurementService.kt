package app.cadence.wear.sync

import android.Manifest
import android.app.Application
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.content.pm.ServiceInfo
import android.hardware.Sensor
import android.hardware.SensorEvent
import android.hardware.SensorEventListener
import android.hardware.SensorManager
import android.os.Build
import android.os.SystemClock
import app.cadence.wear.MainActivity
import kotlin.math.sqrt

internal class CadenceApp : Application() {
    val sync by lazy { firebase(this)?.let { (auth, store) -> WatchSync(this, auth, store) } }
}

internal fun Context.canMeasure() =
    checkSelfPermission(Manifest.permission.BODY_SENSORS) == PackageManager.PERMISSION_GRANTED

internal class MeasurementService : Service(), SensorEventListener {
    private val sensors by lazy { getSystemService(SensorManager::class.java) }
    private val coach get() = (application as CadenceApp).sync?.coach
    private var session: String? = null

    override fun onBind(intent: Intent?) = null

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        val id = intent?.getStringExtra("session")
        val owner = coach
        if (id == null || owner == null || id != owner.sessionId || intent.action == "stop" || !canMeasure()) {
            if (id == owner?.sessionId) owner?.stop()
            stopSelf()
            return START_NOT_STICKY
        }
        session = id
        try {
            val channel = "measurements"
            getSystemService(NotificationManager::class.java).createNotificationChannel(
                NotificationChannel(channel, "Medición activa", NotificationManager.IMPORTANCE_LOW),
            )
            val immutable = PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT
            val stop = Intent(this, MeasurementService::class.java).setAction("stop").putExtra("session", id)
            val notification = Notification.Builder(this, channel)
                .setSmallIcon(android.R.drawable.ic_media_play)
                .setContentTitle("Cadence · Medición activa")
                .setContentText("Pulso y movimiento durante el bloque")
                .setContentIntent(PendingIntent.getActivity(this, 0, Intent(this, MainActivity::class.java), immutable))
                .addAction(Notification.Action.Builder(null, "Detener", PendingIntent.getService(this, 1, stop, immutable)).build())
                .setOngoing(true).build()
            if (Build.VERSION.SDK_INT >= 34) startForeground(7, notification, ServiceInfo.FOREGROUND_SERVICE_TYPE_HEALTH)
            else startForeground(7, notification)
            fun register(type: Int) = sensors.getDefaultSensor(type)?.let {
                sensors.registerListener(this, it, SensorManager.SENSOR_DELAY_NORMAL)
            } == true
            val heart = register(Sensor.TYPE_HEART_RATE)
            val motion = register(Sensor.TYPE_ACCELEROMETER)
            if (heart || motion) owner.connected(heart, motion)
            else owner.stop("Sin sensores disponibles")
        } catch (_: RuntimeException) {
            owner.stop("Medición no disponible")
            stopSelf()
        }
        return START_NOT_STICKY
    }

    override fun onSensorChanged(event: SensorEvent) {
        val owner = coach ?: return
        if (owner.sessionId != session || owner.origin != Origin.SENSOR) return
        val time = event.timestamp / 1_000_000
        if (SystemClock.elapsedRealtime() - time !in 0L..9999L) return
        val values = event.values
        when (event.sensor.type) {
            Sensor.TYPE_HEART_RATE -> owner.sample(Sample(time, Origin.SENSOR,
                bpm = values[0].toDouble(), reliable = event.accuracy > SensorManager.SENSOR_STATUS_UNRELIABLE))
            Sensor.TYPE_ACCELEROMETER -> owner.sample(Sample(time, Origin.SENSOR,
                accelerationNorm = sqrt(values.take(3).sumOf { it.toDouble() * it })))
        }
    }

    override fun onAccuracyChanged(sensor: Sensor?, accuracy: Int) = Unit

    override fun onDestroy() {
        sensors.unregisterListener(this)
        coach?.let { if (it.sessionId == session && it.origin == Origin.SENSOR) it.stop() }
        super.onDestroy()
    }
}

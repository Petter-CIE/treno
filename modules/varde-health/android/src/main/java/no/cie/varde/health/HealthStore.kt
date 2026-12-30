package no.cie.varde.health

import android.content.Context
import android.content.Intent
import androidx.health.connect.client.HealthConnectClient
import androidx.health.connect.client.permission.HealthPermission
import androidx.health.connect.client.records.DistanceRecord
import androidx.health.connect.client.records.ExerciseSessionRecord
import androidx.health.connect.client.records.Record
import androidx.health.connect.client.records.metadata.Device
import androidx.health.connect.client.records.metadata.Metadata
import androidx.health.connect.client.units.Length
import java.time.Instant
import java.time.ZoneId

/** Everything that touches the Health Connect library. Only used on Android 9+. */
internal class HealthStore(private val context: Context) {
  private val client by lazy { HealthConnectClient.getOrCreate(context) }

  suspend fun grantedPermissions(): Set<String> = client.permissionController.getGrantedPermissions()

  suspend fun write(w: WorkoutInput): Boolean {
    val granted = grantedPermissions()
    if (EXERCISE !in granted) return false
    val start = Instant.ofEpochMilli(w.start.toLong())
    val end = Instant.ofEpochMilli(w.end.toLong())
    val zone = ZoneId.systemDefault().rules
    // the client id makes a repeated write harmless
    val metadata = Metadata.activelyRecorded(
      device = Device(type = Device.TYPE_PHONE),
      clientRecordId = clientId(w.id),
    )
    val session = ExerciseSessionRecord(
      startTime = start,
      startZoneOffset = zone.getOffset(start),
      endTime = end,
      endZoneOffset = zone.getOffset(end),
      metadata = metadata,
      exerciseType = exerciseType(w.activity),
      title = w.title,
    )
    val km = w.distanceKm
    if (km != null && km > 0 && DISTANCE in granted) {
      val distance = DistanceRecord(
        startTime = start,
        startZoneOffset = zone.getOffset(start),
        endTime = end,
        endZoneOffset = zone.getOffset(end),
        distance = Length.kilometers(km),
        metadata = metadata,
      )
      client.insertRecords(listOf<Record>(session, distance))
    } else {
      client.insertRecords(listOf(session))
    }
    return true
  }

  suspend fun remove(id: String): Boolean {
    val granted = grantedPermissions()
    if (EXERCISE !in granted) return false
    client.deleteRecords(ExerciseSessionRecord::class, emptyList(), listOf(clientId(id)))
    if (DISTANCE in granted) client.deleteRecords(DistanceRecord::class, emptyList(), listOf(clientId(id)))
    return true
  }

  private fun clientId(id: String) = "varde-$id"

  private fun exerciseType(activity: String): Int = when (activity) {
    "strength" -> ExerciseSessionRecord.EXERCISE_TYPE_STRENGTH_TRAINING
    "calisthenics" -> ExerciseSessionRecord.EXERCISE_TYPE_CALISTHENICS
    "hiit" -> ExerciseSessionRecord.EXERCISE_TYPE_HIGH_INTENSITY_INTERVAL_TRAINING
    "running" -> ExerciseSessionRecord.EXERCISE_TYPE_RUNNING
    "walking" -> ExerciseSessionRecord.EXERCISE_TYPE_WALKING
    "cycling" -> ExerciseSessionRecord.EXERCISE_TYPE_BIKING_STATIONARY
    "rowing" -> ExerciseSessionRecord.EXERCISE_TYPE_ROWING_MACHINE
    "stretching" -> ExerciseSessionRecord.EXERCISE_TYPE_STRETCHING
    else -> ExerciseSessionRecord.EXERCISE_TYPE_OTHER_WORKOUT
  }

  companion object {
    val EXERCISE = HealthPermission.getWritePermission(ExerciseSessionRecord::class)
    val DISTANCE = HealthPermission.getWritePermission(DistanceRecord::class)

    fun availability(context: Context): String = when (HealthConnectClient.getSdkStatus(context)) {
      HealthConnectClient.SDK_AVAILABLE -> "yes"
      HealthConnectClient.SDK_UNAVAILABLE_PROVIDER_UPDATE_REQUIRED -> "install"
      else -> "no"
    }

    fun manageIntent(context: Context): Intent = HealthConnectClient.getHealthConnectManageDataIntent(context)
  }
}

package no.cie.varde.health

import android.content.Context
import android.content.Intent
import android.os.Build
import androidx.activity.ComponentActivity
import androidx.activity.result.ActivityResultLauncher
import androidx.health.connect.client.PermissionController
import expo.modules.kotlin.functions.Coroutine
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import expo.modules.kotlin.records.Field
import expo.modules.kotlin.records.Record
import kotlin.coroutines.resume
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.suspendCancellableCoroutine
import kotlinx.coroutines.withContext

class WorkoutInput : Record {
  @Field val id: String = ""
  @Field val title: String = ""
  @Field val activity: String = ""
  @Field val start: Double = 0.0
  @Field val end: Double = 0.0
  @Field val distanceKm: Double? = null
}

/** Saves finished workouts to Health Connect, where Google Health, Samsung Health and others can read them. */
class VardeHealthModule : Module() {
  private val context: Context
    get() = appContext.reactContext ?: throw IllegalStateException("No context")

  /** Health Connect needs Android 9. */
  private val supported = Build.VERSION.SDK_INT >= Build.VERSION_CODES.P

  private val store by lazy { HealthStore(context) }

  private fun available() = supported && HealthStore.availability(context) == "yes"

  /**
   * Shows the permission screen and waits until it closes. Uses the activity's own registry: since Android 14 these are
   * runtime permissions, and Expo's RegisterActivityContracts never gets their result (it only sees onActivityResult).
   */
  private suspend fun askForPermissions(): Unit = withContext(Dispatchers.Main) {
    val activity = appContext.currentActivity as? ComponentActivity ?: return@withContext
    suspendCancellableCoroutine<Unit> { waiting ->
      lateinit var launcher: ActivityResultLauncher<Set<String>>
      launcher = activity.activityResultRegistry.register(
        "varde-health",
        PermissionController.createRequestPermissionResultContract(),
      ) {
        launcher.unregister()
        if (waiting.isActive) waiting.resume(Unit)
      }
      waiting.invokeOnCancellation { launcher.unregister() }
      launcher.launch(setOf(HealthStore.EXERCISE, HealthStore.DISTANCE))
    }
  }

  override fun definition() = ModuleDefinition {
    Name("VardeHealth")

    AsyncFunction("availability") Coroutine { ->
      if (supported) HealthStore.availability(context) else "no"
    }

    AsyncFunction("granted") Coroutine { ->
      available() && HealthStore.EXERCISE in store.grantedPermissions()
    }

    AsyncFunction("request") Coroutine { ->
      if (!available()) {
        false
      } else {
        askForPermissions()
        // ask Health Connect itself: the result of the screen differs between Android versions
        HealthStore.EXERCISE in store.grantedPermissions()
      }
    }

    AsyncFunction("write") Coroutine { workout: WorkoutInput ->
      available() && store.write(workout)
    }

    AsyncFunction("remove") Coroutine { id: String ->
      available() && store.remove(id)
    }

    AsyncFunction("open") Coroutine { ->
      if (available()) {
        context.startActivity(HealthStore.manageIntent(context).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
      }
    }
  }
}

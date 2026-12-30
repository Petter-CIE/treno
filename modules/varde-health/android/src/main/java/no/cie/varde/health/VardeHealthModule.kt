package no.cie.varde.health

import android.content.Context
import android.content.Intent
import android.os.Build
import androidx.health.connect.client.PermissionController
import expo.modules.kotlin.activityresult.AppContextActivityResultContract
import expo.modules.kotlin.activityresult.AppContextActivityResultLauncher
import expo.modules.kotlin.functions.Coroutine
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import expo.modules.kotlin.records.Field
import expo.modules.kotlin.records.Record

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

  private lateinit var permissionScreen: AppContextActivityResultLauncher<String, Boolean>

  private fun available() = supported && HealthStore.availability(context) == "yes"

  override fun definition() = ModuleDefinition {
    Name("VardeHealth")

    RegisterActivityContracts {
      permissionScreen = registerForActivityResult(PermissionContract())
    }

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
        permissionScreen.launch("")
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

private class PermissionContract : AppContextActivityResultContract<String, Boolean> {
  override fun createIntent(context: Context, input: String): Intent =
    PermissionController.createRequestPermissionResultContract()
      .createIntent(context, setOf(HealthStore.EXERCISE, HealthStore.DISTANCE))

  override fun parseResult(input: String, resultCode: Int, intent: Intent?): Boolean = true
}

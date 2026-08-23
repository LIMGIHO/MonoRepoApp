package expo.modules.pipandroid

import android.app.PictureInPictureParams
import android.graphics.Rect
import android.util.Rational
import android.os.Build
import android.util.Log
import kotlinx.coroutines.launch
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class PipAndroidModule : Module() {
  internal fun emitPipAction(action: String) {
    appContext.mainQueue.launch {
      sendEvent("onPipAction", mapOf("action" to action))
    }
  }

  override fun definition() = ModuleDefinition {
    Name("PipAndroid")
    Events("onPipAction")

    OnCreate {
      PipOverlayController.bindModule(this@PipAndroidModule)
      PipOverlayController.attachActivity(appContext.currentActivity)
    }

    OnActivityEntersForeground {
      PipOverlayController.attachActivity(appContext.currentActivity)
    }

    OnDestroy {
      PipOverlayController.unbindModule()
    }

    Function("enterPipMode") { width: Int, height: Int ->
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
        val activity = appContext.currentActivity
        if (activity != null) {
          try {
            val aspectRatio = Rational(width, height)
            val builder = PictureInPictureParams.Builder()
              .setAspectRatio(aspectRatio)

            activity.enterPictureInPictureMode(builder.build())
            Log.d("PipAndroid", "Entered PiP mode")
            true
          } catch (e: Exception) {
            Log.e("PipAndroid", "Failed to enter PiP mode", e)
            false
          }
        } else {
          Log.e("PipAndroid", "Activity is null")
          false
        }
      } else {
        Log.e("PipAndroid", "SDK version too low for PiP")
        false
      }
    }

    Function("setAutoEnterEnabled") { enabled: Boolean ->
      if (Build.VERSION.SDK_INT >= 31) { // Android 12+
        val activity = appContext.currentActivity
        if (activity != null) {
          try {
            // Get window dimensions
            val decorView = activity.window.decorView
            val screenWidth = decorView.width
            val screenHeight = decorView.height

            // Source rect hint: bottom 40% of screen (where timer/buttons usually are)
            val topOffset = (screenHeight * 0.6).toInt()
            val sourceRect = Rect(0, topOffset, screenWidth, screenHeight)

            val params = PictureInPictureParams.Builder()
              .setAutoEnterEnabled(enabled)
              .setAspectRatio(Rational(16, 9))
              .setSourceRectHint(sourceRect)
              .build()
            activity.setPictureInPictureParams(params)
            Log.d("PipAndroid", "Auto enter set to $enabled with source rect hint: $sourceRect")
            true
          } catch (e: Exception) {
            Log.e("PipAndroid", "Failed to set auto enter pip", e)
            false
          }
        } else {
          false
        }
      } else {
        false
      }
    }

    Function("isInPipMode") {
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
        appContext.currentActivity?.isInPictureInPictureMode ?: false
      } else {
        false
      }
    }

    Function("setSessionActive") { enabled: Boolean ->
      PipOverlayController.setSessionActive(enabled)
      true
    }

    Function("updatePipState") { nextSetLabel: String, remainingSeconds: Double?, hasPendingSets: Boolean, timerToken: String? ->
      PipOverlayController.updateState(
        if (nextSetLabel.isBlank()) null else nextSetLabel,
        remainingSeconds?.toLong(),
        hasPendingSets,
        timerToken
      )
      true
    }

    Function("setPipActionsEnabled") { enabled: Boolean ->
      PipOverlayController.setPipActionsEnabled(enabled)
      true
    }

    Function("setAlarmSettings") { soundEnabled: Boolean, vibrationMs: Double, volume: Double ->
      PipOverlayController.setAlarmSettings(soundEnabled, vibrationMs.toLong(), volume)
      true
    }

    Function("getAndClearLastAlarmAt") {
      PipOverlayController.consumeLastAlarmAt()?.toDouble()
    }

    Function("consumeQueuedNextSetTaps") {
      PipOverlayController.consumeQueuedNextSetTaps()
    }
  }
}

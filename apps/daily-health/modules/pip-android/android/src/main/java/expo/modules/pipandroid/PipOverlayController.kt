package expo.modules.pipandroid

import android.app.Activity
import android.app.PendingIntent
import android.app.PictureInPictureParams
import android.app.RemoteAction
import android.content.Intent
import android.graphics.drawable.Icon
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.os.VibrationEffect
import android.os.Vibrator
import android.util.Rational
import android.view.View
import android.view.ViewGroup
import android.content.Context
import android.media.AudioAttributes
import android.media.AudioFocusRequest
import android.media.AudioManager
import android.media.MediaPlayer
import java.lang.ref.WeakReference
import kotlin.math.max

object PipOverlayController {
  internal const val ACTION_NEXT_SET = "com.healthdog.app.PIP_ACTION_NEXT_SET"
  private const val REQUEST_CODE_NEXT_SET = 9011
  private const val PIP_ASPECT_WIDTH = 16
  private const val PIP_ASPECT_HEIGHT = 9

  private var moduleRef: WeakReference<PipAndroidModule>? = null
  private var activityRef: WeakReference<Activity>? = null
  private var overlayView: PipOverlayView? = null

  private val handler = Handler(Looper.getMainLooper())
  private var timerRunning = false
  private var remainingSeconds: Long? = null
  private var remainingUpdatedAt: Long? = null
  private var nextSetLabel: String? = null
  private var hasPendingSets: Boolean = false
  private var sessionActive: Boolean = false
  private var isInPip: Boolean = false
  private var actionsEnabled: Boolean = false
  private var alarmFired: Boolean = false
  private var lastAlarmAt: Long? = null
  private var alarmSoundEnabled: Boolean = true
  private var vibrationDurationMs: Long = 0
  private var audioManager: AudioManager? = null
  private var focusRequest: AudioFocusRequest? = null

  private val tickRunnable = object : Runnable {
    override fun run() {
      updateRemaining()
      handler.postDelayed(this, 1000)
    }
  }

  fun bindModule(module: PipAndroidModule) {
    moduleRef = WeakReference(module)
  }

  fun unbindModule() {
    moduleRef = null
  }

  fun attachActivity(activity: Activity?) {
    if (activity == null) return
    activityRef = WeakReference(activity)
    ensureOverlay(activity)
  }

  fun setSessionActive(active: Boolean) {
    sessionActive = active
    if (!active) {
      // Must run on main thread since hideOverlay/stopTimer touch UI
      handler.post {
        hideOverlay()
        stopTimer()
      }
    }
  }

  fun updateState(label: String?, remaining: Long?, hasPending: Boolean) {
    val previousRemaining = remainingSeconds
    nextSetLabel = label
    remainingSeconds = remaining
    remainingUpdatedAt = if (remaining != null) System.currentTimeMillis() else null
    hasPendingSets = hasPending
    if (remaining == null) {
      alarmFired = false
    } else if (remaining > 0 && (previousRemaining == null || previousRemaining <= 0 || remaining > previousRemaining)) {
      alarmFired = false
      // 새 휴식이 시작되면 이전 알람 타임스탬프를 비워, JS가 이전 값을 읽고
      // 새 알람을 잘못 건너뛰는(중복방지 오작동으로 알람 누락) 것을 막는다.
      lastAlarmAt = null
    }
    handler.post {
      updateOverlay()
      if (sessionActive && isInPip && remaining != null) {
        startTimer()
      } else if (remaining == null) {
        stopTimer()
      }
    }
  }

  fun setPipActionsEnabled(enabled: Boolean) {
    actionsEnabled = enabled
    if (isInPip) {
      activityRef?.get()?.let { updatePipParams(it) }
    }
  }

  fun setAlarmSettings(soundEnabled: Boolean, vibrationMs: Long) {
    alarmSoundEnabled = soundEnabled
    vibrationDurationMs = vibrationMs
  }

  fun onUserLeaveHint(activity: Activity) {
    if (!sessionActive) return
    attachActivity(activity)
    showOverlay()
    val entered = enterPip(activity)
    if (!entered) {
      handler.postDelayed({ if (!isInPip) hideOverlay() }, 200)
    }
  }

  fun onPipModeChanged(inPip: Boolean) {
    isInPip = inPip
    if (inPip) {
      if (sessionActive) {
        showOverlay()
        updatePipParams(activityRef?.get())
      } else {
        hideOverlay()
      }
    } else {
      hideOverlay()
    }
  }

  fun onActionReceived(action: String) {
    if (action == ACTION_NEXT_SET) {
      moduleRef?.get()?.emitPipAction("next-set")
    }
  }

  /**
   * PiP 종료 후 React Native 루트 뷰가 PiP 치수로 남아 화면이 좌상단으로 붕괴되는 문제를 막는다.
   * 창(decorView)은 복원 즉시 풀사이즈지만 그 안의 RN 루트 서피스가 PiP 치수로 캐시되므로,
   * content 뷰(RN 루트의 부모)에 requestLayout을 걸어 재측정을 강제한다. 복원 타이밍이
   * 프레임마다 달라 여러 시점에 재시도한다.
   */
  fun refreshRootLayout() {
    for (delay in longArrayOf(0, 100, 250, 500, 800, 1200)) {
      handler.postDelayed({ forceRelayout() }, delay)
    }
  }

  private fun forceRelayout() {
    val activity = activityRef?.get() ?: return
    val decorView = activity.window?.decorView ?: return
    activity.findViewById<View>(android.R.id.content)?.requestLayout()
    decorView.requestLayout()
    decorView.invalidate()
  }

  fun consumeLastAlarmAt(): Long? {
    val value = lastAlarmAt
    lastAlarmAt = null
    return value
  }

  private fun ensureOverlay(activity: Activity) {
    val root = activity.window?.decorView as? ViewGroup ?: return
    val existing = overlayView
    if (existing != null && existing.parent === root) {
      return
    }
    if (existing != null) {
      (existing.parent as? ViewGroup)?.removeView(existing)
    }
    val view = PipOverlayView(activity).apply { visibility = View.GONE }
    root.addView(view)
    overlayView = view
  }

  private fun showOverlay() {
    overlayView?.let {
      it.visibility = View.VISIBLE
      it.bringToFront()
    }
    updateOverlay()
    if (sessionActive) {
      startTimer()
    }
  }

  private fun hideOverlay() {
    overlayView?.visibility = View.GONE
    stopTimer()
  }

  private fun updateOverlay() {
    overlayView?.updateNextSet(nextSetLabel, hasPendingSets)
    updateRemaining()
  }

  private fun updateRemaining() {
    val remaining = remainingSeconds
    val updatedAt = remainingUpdatedAt
    if (remaining == null || updatedAt == null) {
      overlayView?.updateRemainingSeconds(null)
      return
    }
    val elapsed = max(0, (System.currentTimeMillis() - updatedAt) / 1000)
    val remainingNow = max(0, remaining - elapsed)
    overlayView?.updateRemainingSeconds(remainingNow)
    if (isInPip && !alarmFired && remainingNow <= 0L) {
      alarmFired = true
      lastAlarmAt = System.currentTimeMillis()
      playAlarmIfNeeded()
      vibrateIfNeeded()
      moduleRef?.get()?.emitPipAction("alarm-finished")
    }
  }

  private val alarmAudioAttributes: AudioAttributes by lazy {
    AudioAttributes.Builder()
      .setUsage(AudioAttributes.USAGE_ALARM)
      .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
      .build()
  }

  private fun requestTransientFocus(context: Context) {
    val am = context.getSystemService(Context.AUDIO_SERVICE) as? AudioManager ?: return
    audioManager = am
    try {
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
        val request = AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN_TRANSIENT_MAY_DUCK)
          .setAudioAttributes(alarmAudioAttributes)
          .build()
        focusRequest = request
        am.requestAudioFocus(request)
      } else {
        @Suppress("DEPRECATION")
        am.requestAudioFocus(null, AudioManager.STREAM_ALARM, AudioManager.AUDIOFOCUS_GAIN_TRANSIENT_MAY_DUCK)
      }
    } catch (_: Exception) {
      // ignore
    }
  }

  private fun abandonFocus() {
    val am = audioManager ?: return
    try {
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
        focusRequest?.let { am.abandonAudioFocusRequest(it) }
      } else {
        @Suppress("DEPRECATION")
        am.abandonAudioFocus(null)
      }
    } catch (_: Exception) {
      // ignore
    }
    focusRequest = null
  }

  private fun playAlarmIfNeeded() {
    if (!alarmSoundEnabled) return
    val activity = activityRef?.get() ?: return
    val context = activity.applicationContext
    val resId = resolveAlarmResId(context)
    if (resId == 0) return
    try {
      // 다른 미디어 앱(예: 유튜브)이 오디오 포커스를 쥐고 있어도 들리도록
      // 알람 스트림(USAGE_ALARM)으로 재생하고, 상대 앱이 볼륨을 낮추도록 임시 포커스를 요청한다.
      requestTransientFocus(context)
      val player = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {
        val sessionId = audioManager?.generateAudioSessionId() ?: 0
        MediaPlayer.create(context, resId, alarmAudioAttributes, sessionId)
      } else {
        MediaPlayer.create(context, resId)
      }
      if (player == null) {
        abandonFocus()
        return
      }
      player.setOnCompletionListener {
        it.reset()
        it.release()
        abandonFocus()
      }
      player.start()
    } catch (_: Exception) {
      abandonFocus()
    }
  }

  private fun resolveAlarmResId(context: android.content.Context): Int {
    val packageName = context.packageName
    val candidates = listOf(
      // JS 휴식 알람(require('../../../../assets/rest-alarm-whistle.wav'))과 동일 음원 우선
      "assets_restalarmwhistle",
      // 기존 네이티브 fallback
      "rest_alarm",
      "assets_restalarm",
      "assets_restalarmbackup"
    )
    for (name in candidates) {
      val id = context.resources.getIdentifier(name, "raw", packageName)
      if (id != 0) {
        return id
      }
    }
    return 0
  }

  private fun vibrateIfNeeded() {
    if (vibrationDurationMs <= 0) return
    val activity = activityRef?.get() ?: return
    val vibrator = activity.getSystemService(Vibrator::class.java) ?: return
    val pattern = buildVibrationPattern(vibrationDurationMs)
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      vibrator.vibrate(VibrationEffect.createWaveform(pattern, -1))
    } else {
      @Suppress("DEPRECATION")
      vibrator.vibrate(pattern, -1)
    }
  }

  private fun buildVibrationPattern(durationMs: Long): LongArray {
    val pattern = ArrayList<Long>()
    pattern.add(0L)
    var remaining = durationMs
    while (remaining > 0) {
      val pulse = minOf(320L, remaining)
      pattern.add(pulse)
      remaining -= pulse
      if (remaining <= 0) break
      val pause = minOf(140L, remaining)
      pattern.add(pause)
      remaining -= pause
    }
    return pattern.toLongArray()
  }

  private fun startTimer() {
    if (timerRunning || remainingSeconds == null) return
    timerRunning = true
    handler.post(tickRunnable)
  }

  private fun stopTimer() {
    if (!timerRunning) return
    timerRunning = false
    handler.removeCallbacks(tickRunnable)
  }

  private fun enterPip(activity: Activity): Boolean {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return false
    return try {
      val builder = PictureInPictureParams.Builder()
        .setAspectRatio(Rational(PIP_ASPECT_WIDTH, PIP_ASPECT_HEIGHT))
      if (actionsEnabled) {
        builder.setActions(listOf(createNextSetAction(activity)))
      } else {
        builder.setActions(emptyList())
      }
      activity.enterPictureInPictureMode(builder.build())
    } catch (_: Exception) {
      false
    }
  }

  private fun updatePipParams(activity: Activity?) {
    if (activity == null || Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
    val builder = PictureInPictureParams.Builder()
      .setAspectRatio(Rational(PIP_ASPECT_WIDTH, PIP_ASPECT_HEIGHT))
    if (actionsEnabled) {
      builder.setActions(listOf(createNextSetAction(activity)))
    } else {
      builder.setActions(emptyList())
    }
    activity.setPictureInPictureParams(builder.build())
  }

  private fun createNextSetAction(activity: Activity): RemoteAction {
    val intent = Intent(activity, PipActionReceiver::class.java).apply {
      action = ACTION_NEXT_SET
    }
    val flags = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
    } else {
      PendingIntent.FLAG_UPDATE_CURRENT
    }
    val pendingIntent = PendingIntent.getBroadcast(activity, REQUEST_CODE_NEXT_SET, intent, flags)
    val icon = Icon.createWithResource(activity, android.R.drawable.ic_media_play)
    return RemoteAction(icon, "다음 세트 완료", "다음 세트 완료", pendingIntent)
  }
}

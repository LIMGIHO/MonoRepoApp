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
import androidx.core.content.ContextCompat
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
  private var alarmVolume: Float = 1f
  private var audioManager: AudioManager? = null
  private var focusRequest: AudioFocusRequest? = null
  private var activeAlarmPlayer: MediaPlayer? = null
  private var pendingNextSetTaps = 0
  private var currentTimerToken: String? = null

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
      currentTimerToken = null
      alarmFired = false
      // Must run on main thread since hideOverlay/stopTimer touch UI
      handler.post {
        hideOverlay()
        stopTimer()
        stopKeepAlive()
        stopActiveAlarm()
      }
    }
  }

  fun updateState(label: String?, remaining: Long?, hasPending: Boolean, timerToken: String?) {
    nextSetLabel = label
    remainingSeconds = remaining
    remainingUpdatedAt = if (remaining != null) System.currentTimeMillis() else null
    hasPendingSets = hasPending
    // remaining 값의 대소 비교로 "새 타이머 시작"을 추론하던 방식은, 백그라운드에서 밀린
    // 세트 완료를 짧은 간격으로 연달아 반영할 때(예: PiP 탭 큐 드레인) remaining이 같은 값
    // 근처를 오가며 alarmFired를 잘못 리셋해 알람이 반복 발화하는 문제가 있었다.
    // JS가 휴식/타임세트 인스턴스마다 고유한 토큰(예: expiresAt 포함)을 보내면, 토큰이
    // 실제로 바뀔 때만 재무장한다 — remaining 값의 흔들림에 영향받지 않는다.
    if (timerToken != currentTimerToken) {
      currentTimerToken = timerToken
      alarmFired = false
      lastAlarmAt = null
    }
    handler.post {
      updateOverlay()
      // PiP 창이 안 떠 있어도(예: 홈 제스처가 PiP 진입 없이 그냥 백그라운드로 보낸 경우)
      // 세션이 활성 상태면 네이티브 타이머는 계속 돌려 알람이 실기기에서 안정적으로 울리게 한다.
      // RN JS 스레드는 백그라운드에서 응답이 지연/정지될 수 있어(실기기·에뮬레이터 재현 완료) 신뢰할 수 없다.
      if (sessionActive && remaining != null) {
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

  fun setAlarmSettings(soundEnabled: Boolean, vibrationMs: Long, volume: Double) {
    alarmSoundEnabled = soundEnabled
    vibrationDurationMs = vibrationMs
    alarmVolume = volume.toFloat().coerceIn(0f, 1f)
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

  /**
   * 백그라운드에 머무는 동안 RN JS 스레드가 응답을 멈추는 것을 실기기·에뮬레이터 재현으로 확인했다.
   * 휴식 타이머가 도는 동안(= startTimer/stopTimer 생명주기)만 포그라운드 서비스를 띄워
   * 프로세스가 통째로 죽는 것을 막는다. 알람 자체는 이 서비스와 무관하게 네이티브 Handler가
   * sessionActive 기준으로 직접 재생하므로, JS가 멈춰도 알람은 울린다.
   */
  private fun startKeepAlive() {
    val activity = activityRef?.get() ?: return
    try {
      ContextCompat.startForegroundService(activity, Intent(activity, WorkoutKeepAliveService::class.java))
    } catch (_: Exception) {
      // ignore — 세트 완료가 여전히 실기기에서 느려질 순 있지만 타이머 자체는 계속 동작한다.
    }
  }

  private fun stopKeepAlive() {
    val activity = activityRef?.get() ?: return
    activity.stopService(Intent(activity, WorkoutKeepAliveService::class.java))
  }

  fun onActionReceived(action: String) {
    if (action == ACTION_NEXT_SET) {
      synchronized(this) { pendingNextSetTaps += 1 }
      // 즉시 전달을 시도한다. JS가 백그라운드에서 응답을 멈춰 유실되더라도,
      // pendingNextSetTaps는 남아 있어 앱 복귀 시 consumeQueuedNextSetTaps()로 따라잡을 수 있다.
      moduleRef?.get()?.emitPipAction("next-set")
    }
  }

  /**
   * PiP 버튼 탭이 JS 브릿지가 멈춰 있는 동안 유실되는 것을 막는 안전망.
   * 이벤트 발신은 최선 노력이라 유실될 수 있으므로, 누적 탭 횟수를 여기 남겨두고
   * JS가 포그라운드 복귀 시 이 값을 읽어 밀린 만큼 세트 완료를 따라잡는다.
   */
  fun consumeQueuedNextSetTaps(): Int {
    synchronized(this) {
      val count = pendingNextSetTaps
      pendingNextSetTaps = 0
      return count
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
    // 뷰만 숨긴다 — 타이머는 세션이 끝날 때(setSessionActive(false))만 멈춘다.
    // PiP를 나가거나 잠깐 포그라운드로 돌아온 것만으로 알람 스케줄을 끊으면 안 된다.
    overlayView?.visibility = View.GONE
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
    // isInPip이 아니라 sessionActive로 게이트한다: PiP 창 없이 그냥 백그라운드로만 가도
    // (홈 제스처가 PiP 진입에 실패하는 기기·타이밍이 있다) 알람은 실기기에서 신뢰성 있게 울려야 한다.
    if (sessionActive && !alarmFired && remainingNow <= 0L) {
      alarmFired = true
      lastAlarmAt = System.currentTimeMillis()
      playAlarmIfNeeded()
      vibrateIfNeeded()
      moduleRef?.get()?.emitPipAction("alarm-finished")
    }
  }

  private val alarmAudioAttributes: AudioAttributes by lazy {
    AudioAttributes.Builder()
      // JS 휴식 알림(expo-av)과 같은 미디어 스트림을 사용해, 첫 알림과 이후
      // 알림 모두 사용자가 설정한 미디어 볼륨을 따른다.
      .setUsage(AudioAttributes.USAGE_MEDIA)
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
        am.requestAudioFocus(null, AudioManager.STREAM_MUSIC, AudioManager.AUDIOFOCUS_GAIN_TRANSIENT_MAY_DUCK)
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
      // 미디어 스트림으로 재생하고, 상대 앱이 볼륨을 낮추도록 임시 포커스를 요청한다.
      stopActiveAlarm()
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
      player.setVolume(alarmVolume, alarmVolume)
      activeAlarmPlayer = player
      player.setOnCompletionListener {
        if (activeAlarmPlayer === it) {
          activeAlarmPlayer = null
        }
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
      // JS 휴식 알람(require('../../../../assets/rest-alarm-whistle.wav'))과 동일 음원 우선.
      // res/raw는 하이픈을 못 쓰므로 언더스코어 이름으로 복사해 배치한다(plugins/withRestAlarmSounds.js).
      "rest_alarm_whistle",
      "rest_alarm",
      "rest_alarm_backup"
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

  private fun stopActiveAlarm() {
    try {
      activeAlarmPlayer?.let { player ->
        if (player.isPlaying) {
          player.stop()
        }
        player.reset()
        player.release()
      }
    } catch (_: Exception) {
      // ignore
    } finally {
      activeAlarmPlayer = null
    }
    try {
      activityRef?.get()?.getSystemService(Vibrator::class.java)?.cancel()
    } catch (_: Exception) {
      // ignore
    }
    abandonFocus()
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
    startKeepAlive()
  }

  private fun stopTimer() {
    if (!timerRunning) return
    timerRunning = false
    handler.removeCallbacks(tickRunnable)
    stopKeepAlive()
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

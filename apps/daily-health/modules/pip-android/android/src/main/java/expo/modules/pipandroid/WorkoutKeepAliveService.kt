package expo.modules.pipandroid

import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Intent
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.IBinder
import androidx.core.app.NotificationCompat

/**
 * PiP 중 세트 완료가 응답하지 않는 문제 대응: PiP로 백그라운드에 머무는 동안 RN JS 스레드가
 * 20~30초대에 우선순위가 떨어져 브릿지 이벤트를 처리하지 않는 것을 실기기(에뮬레이터) 재현으로
 * 확인했다. 활성 세션 동안만 포그라운드 서비스를 띄워 프로세스 우선순위를 유지한다.
 */
class WorkoutKeepAliveService : Service() {
  override fun onCreate() {
    super.onCreate()
    createNotificationChannel()
  }

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    val notification = buildNotification()
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
      startForeground(NOTIFICATION_ID, notification, ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE)
    } else {
      startForeground(NOTIFICATION_ID, notification)
    }
    return START_STICKY
  }

  override fun onBind(intent: Intent?): IBinder? = null

  private fun buildNotification() = NotificationCompat.Builder(this, NOTIFICATION_CHANNEL_ID)
    .setSmallIcon(appIconResId())
    .setContentTitle("헬스독이 운동 세션을 기록하는 중")
    .setContentText("홈 화면으로 돌아가도 세트·휴식 타이머가 계속됩니다.")
    .setOngoing(true)
    .setOnlyAlertOnce(true)
    .setPriority(NotificationCompat.PRIORITY_LOW)
    .addAction(0, "다음 세트 완료", nextSetPendingIntent())
    .build()

  private fun appIconResId(): Int {
    val id = resources.getIdentifier("ic_launcher", "mipmap", packageName)
    return if (id != 0) id else android.R.drawable.ic_menu_compass
  }

  private fun nextSetPendingIntent(): PendingIntent {
    val intent = Intent(this, PipActionReceiver::class.java).apply {
      action = PipOverlayController.ACTION_NEXT_SET
    }
    val flags = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
    } else {
      PendingIntent.FLAG_UPDATE_CURRENT
    }
    return PendingIntent.getBroadcast(this, REQUEST_CODE_NEXT_SET, intent, flags)
  }

  private fun createNotificationChannel() {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      val channel = NotificationChannel(
        NOTIFICATION_CHANNEL_ID,
        "운동 세션 진행",
        NotificationManager.IMPORTANCE_LOW,
      )
      (getSystemService(NOTIFICATION_SERVICE) as NotificationManager).createNotificationChannel(channel)
    }
  }

  companion object {
    private const val NOTIFICATION_CHANNEL_ID = "healthdog_workout_session"
    private const val NOTIFICATION_ID = 4271
    private const val REQUEST_CODE_NEXT_SET = 9012
  }
}

package com.giholim.commentfilter

import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Intent
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.speech.tts.TextToSpeech
import androidx.core.app.NotificationCompat
import org.json.JSONArray
import java.util.Locale

class TtsPlaybackService : Service(), TextToSpeech.OnInitListener {
  private data class PlaybackItem(
    val id: String,
    val title: String,
    val utterances: List<String>,
  )

  private val handler = Handler(Looper.getMainLooper())
  private var textToSpeech: TextToSpeech? = null
  private var isTtsReady = false
  private var items: List<PlaybackItem> = emptyList()
  private var currentIndex = 0
  private var speechRate = DEFAULT_RATE
  private var currentUtteranceCount = 0

  override fun onCreate() {
    super.onCreate()
    createNotificationChannel()
    textToSpeech = TextToSpeech(this, this).also { tts ->
      tts.setOnUtteranceProgressListener(object : android.speech.tts.UtteranceProgressListener() {
        override fun onStart(utteranceId: String) {
          val itemIndex = utteranceId.substringBefore(':').toIntOrNull() ?: return
          val utteranceIndex = utteranceId.substringAfter(':', "-1").toIntOrNull() ?: return
          handler.post {
            if (itemIndex == currentIndex) {
              emitState(STATE_PLAYING, items.getOrNull(currentIndex)?.title, utteranceIndex, currentUtteranceCount)
            }
          }
        }

        override fun onDone(utteranceId: String) {
          val itemIndex = utteranceId.substringBefore(':').toIntOrNull() ?: return
          val utteranceIndex = utteranceId.substringAfter(':', "-1").toIntOrNull() ?: return
          if (itemIndex == currentIndex && utteranceIndex == currentUtteranceCount - 1) {
            handler.post { playNextAfterCompletion() }
          }
        }

        @Deprecated("Deprecated in Java")
        override fun onError(utteranceId: String) {
          handler.post { stopPlayback("텍스트를 음성으로 변환하지 못했습니다.") }
        }

        override fun onError(utteranceId: String, errorCode: Int) {
          handler.post { stopPlayback("텍스트를 음성으로 변환하지 못했습니다.") }
        }
      })
    }
  }

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    when (intent?.action) {
      ACTION_START -> startFromIntent(intent)
      ACTION_APPEND -> appendFromIntent(intent)
      ACTION_STOP -> stopPlayback()
      ACTION_NEXT -> playNext()
      ACTION_PREVIOUS -> playPrevious()
    }
    return START_NOT_STICKY
  }

  override fun onInit(status: Int) {
    if (status != TextToSpeech.SUCCESS) {
      stopPlayback("기기의 음성 엔진을 초기화하지 못했습니다.")
      return
    }
    isTtsReady = true
    textToSpeech?.language = Locale.KOREAN
    if (items.isNotEmpty()) speakCurrent()
  }

  override fun onTaskRemoved(rootIntent: Intent?) {
    // The user explicitly closed the app, so do not resume playback later.
    stopPlayback()
    super.onTaskRemoved(rootIntent)
  }

  override fun onDestroy() {
    textToSpeech?.stop()
    textToSpeech?.shutdown()
    textToSpeech = null
    super.onDestroy()
  }

  override fun onBind(intent: Intent?): IBinder? = null

  private fun startFromIntent(intent: Intent) {
    val parsedItems = parseItems(intent.getStringExtra(EXTRA_ITEMS_JSON))
    if (parsedItems.isEmpty()) {
      stopPlayback("읽을 글이 없습니다.")
      return
    }
    items = parsedItems
    currentIndex = intent.getIntExtra(EXTRA_START_INDEX, 0).coerceIn(0, items.lastIndex)
    speechRate = intent.getDoubleExtra(EXTRA_RATE, DEFAULT_RATE.toDouble()).toFloat().coerceIn(0.5f, 2.0f)
    startAsForegroundService()
    if (isTtsReady) speakCurrent()
  }

  private fun appendFromIntent(intent: Intent) {
    val appendedItems = parseItems(intent.getStringExtra(EXTRA_ITEMS_JSON))
    if (appendedItems.isEmpty() || items.isEmpty()) return
    items = (items + appendedItems).distinctBy { it.id }
  }

  private fun parseItems(rawItems: String?): List<PlaybackItem> = try {
    val array = JSONArray(rawItems ?: "[]")
    buildList {
      for (itemIndex in 0 until array.length()) {
        val item = array.optJSONObject(itemIndex) ?: continue
        val utteranceArray = item.optJSONArray("utterances") ?: continue
        val utterances = buildList {
          for (utteranceIndex in 0 until utteranceArray.length()) {
            utteranceArray.optString(utteranceIndex).trim().takeIf { it.isNotEmpty() }?.let(::add)
          }
        }
        if (utterances.isNotEmpty()) {
          add(PlaybackItem(item.optString("id"), item.optString("title", "제목 없음"), utterances))
        }
      }
    }
  } catch (_: Exception) {
    emptyList()
  }

  private fun speakCurrent() {
    val item = items.getOrNull(currentIndex) ?: run {
      stopPlayback()
      return
    }
    currentUtteranceCount = item.utterances.size
    textToSpeech?.stop()
    textToSpeech?.setSpeechRate(speechRate)
    updateNotification(item.title)
    emitState(STATE_PLAYING, item.title, 0, currentUtteranceCount)
    item.utterances.forEachIndexed { utteranceIndex, text ->
      textToSpeech?.speak(text, TextToSpeech.QUEUE_ADD, Bundle.EMPTY, "$currentIndex:$utteranceIndex")
    }
  }

  private fun playNextAfterCompletion() {
    when (val result = PlaybackCursor(currentIndex, items.size).next()) {
      is PlaybackCursorResult.At -> {
        currentIndex = result.index
        speakCurrent()
      }
      PlaybackCursorResult.Completed -> stopPlayback()
    }
  }

  private fun playNext() {
    when (val result = PlaybackCursor(currentIndex, items.size).next()) {
      is PlaybackCursorResult.At -> {
        currentIndex = result.index
        speakCurrent()
      }
      PlaybackCursorResult.Completed -> stopPlayback()
    }
  }

  private fun playPrevious() {
    currentIndex = when (val result = PlaybackCursor(currentIndex, items.size).previous()) {
      is PlaybackCursorResult.At -> result.index
      PlaybackCursorResult.Completed -> 0
    }
    speakCurrent()
  }

  private fun startAsForegroundService() {
    val notification = buildNotification(items.getOrNull(currentIndex)?.title ?: "글을 읽는 중")
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
      startForeground(NOTIFICATION_ID, notification, android.content.pm.ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK)
    } else {
      startForeground(NOTIFICATION_ID, notification)
    }
  }

  private fun updateNotification(title: String) {
    (getSystemService(NOTIFICATION_SERVICE) as NotificationManager).notify(NOTIFICATION_ID, buildNotification(title))
  }

  private fun buildNotification(title: String) = NotificationCompat.Builder(this, NOTIFICATION_CHANNEL_ID)
    .setSmallIcon(R.mipmap.ic_launcher)
    .setContentTitle("댓글필터가 글을 읽는 중")
    .setContentText(title)
    .setOngoing(true)
    .setOnlyAlertOnce(true)
    .addAction(0, "이전", actionPendingIntent(ACTION_PREVIOUS, 1))
    .addAction(0, "중지", actionPendingIntent(ACTION_STOP, 2))
    .addAction(0, "다음", actionPendingIntent(ACTION_NEXT, 3))
    .build()

  private fun actionPendingIntent(action: String, requestCode: Int): PendingIntent = PendingIntent.getService(
    this,
    requestCode,
    Intent(this, TtsPlaybackService::class.java).setAction(action),
    PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
  )

  private fun createNotificationChannel() {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      val channel = NotificationChannel(
        NOTIFICATION_CHANNEL_ID,
        "글 읽기",
        NotificationManager.IMPORTANCE_LOW,
      )
      (getSystemService(NOTIFICATION_SERVICE) as NotificationManager).createNotificationChannel(channel)
    }
  }

  private fun stopPlayback(error: String? = null) {
    textToSpeech?.stop()
    items = emptyList()
    currentUtteranceCount = 0
    emitState(if (error == null) STATE_STOPPED else STATE_ERROR, error = error)
    stopForeground(STOP_FOREGROUND_REMOVE)
    stopSelf()
  }

  private fun emitState(
    state: String,
    title: String? = null,
    currentUtteranceIndex: Int = 0,
    currentUtteranceCount: Int = 0,
    error: String? = null,
  ) {
    sendBroadcast(Intent(EVENT_ACTION).apply {
      setPackage(packageName)
      putExtra(EVENT_STATE, state)
      putExtra(EVENT_CURRENT_INDEX, currentIndex)
      putExtra(EVENT_CURRENT_UTTERANCE_INDEX, currentUtteranceIndex)
      putExtra(EVENT_CURRENT_UTTERANCE_COUNT, currentUtteranceCount)
      title?.let { putExtra(EVENT_TITLE, it) }
      error?.let { putExtra(EVENT_ERROR, it) }
    })
  }

  companion object {
    const val ACTION_START = "com.giholim.commentfilter.tts.START"
    const val ACTION_APPEND = "com.giholim.commentfilter.tts.APPEND"
    const val ACTION_STOP = "com.giholim.commentfilter.tts.STOP"
    const val ACTION_NEXT = "com.giholim.commentfilter.tts.NEXT"
    const val ACTION_PREVIOUS = "com.giholim.commentfilter.tts.PREVIOUS"
    const val EVENT_ACTION = "com.giholim.commentfilter.tts.STATE"
    const val EVENT_STATE = "state"
    const val EVENT_CURRENT_INDEX = "currentIndex"
    const val EVENT_CURRENT_UTTERANCE_INDEX = "currentUtteranceIndex"
    const val EVENT_CURRENT_UTTERANCE_COUNT = "currentUtteranceCount"
    const val EVENT_TITLE = "title"
    const val EVENT_ERROR = "error"
    const val EXTRA_ITEMS_JSON = "itemsJson"
    const val EXTRA_START_INDEX = "startIndex"
    const val EXTRA_RATE = "rate"
    const val NOTIFICATION_CHANNEL_ID = "comment_filter_tts"
    const val NOTIFICATION_ID = 3671
    const val STATE_PLAYING = "playing"
    const val STATE_STOPPED = "stopped"
    const val STATE_ERROR = "error"
    const val DEFAULT_RATE = 0.95f
  }
}

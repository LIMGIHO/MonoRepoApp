package com.giholim.commentfilter

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import androidx.core.content.ContextCompat
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.modules.core.DeviceEventManagerModule

class TtsPlaybackModule(
  private val reactContext: ReactApplicationContext,
) : ReactContextBaseJavaModule(reactContext) {
  private val stateReceiver = object : BroadcastReceiver() {
    override fun onReceive(context: Context?, intent: Intent?) {
      val event = Arguments.createMap().apply {
        putString("state", intent?.getStringExtra(TtsPlaybackService.EVENT_STATE) ?: "error")
        putInt("currentIndex", intent?.getIntExtra(TtsPlaybackService.EVENT_CURRENT_INDEX, -1) ?: -1)
        putString("currentId", intent?.getStringExtra(TtsPlaybackService.EVENT_CURRENT_ID) ?: "")
        putInt("currentUtteranceIndex", intent?.getIntExtra(TtsPlaybackService.EVENT_CURRENT_UTTERANCE_INDEX, 0) ?: 0)
        putInt("currentUtteranceCount", intent?.getIntExtra(TtsPlaybackService.EVENT_CURRENT_UTTERANCE_COUNT, 0) ?: 0)
        intent?.getStringExtra(TtsPlaybackService.EVENT_TITLE)?.let { putString("title", it) }
        intent?.getStringExtra(TtsPlaybackService.EVENT_ERROR)?.let { putString("error", it) }
      }
      reactContext.getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)
        .emit(EVENT_NAME, event)
    }
  }

  init {
    ContextCompat.registerReceiver(
      reactContext,
      stateReceiver,
      IntentFilter(TtsPlaybackService.EVENT_ACTION),
      ContextCompat.RECEIVER_NOT_EXPORTED,
    )
  }

  override fun getName(): String = MODULE_NAME

  @ReactMethod
  fun start(itemsJson: String, startIndex: Int, rate: Double, promise: Promise) {
    val intent = Intent(reactContext, TtsPlaybackService::class.java).apply {
      action = TtsPlaybackService.ACTION_START
      putExtra(TtsPlaybackService.EXTRA_ITEMS_JSON, itemsJson)
      putExtra(TtsPlaybackService.EXTRA_START_INDEX, startIndex)
      putExtra(TtsPlaybackService.EXTRA_RATE, rate)
    }
    try {
      ContextCompat.startForegroundService(reactContext, intent)
      promise.resolve(null)
    } catch (error: Exception) {
      promise.reject("TTS_START_FAILED", "낭독을 시작하지 못했습니다.", error)
    }
  }

  @ReactMethod
  fun append(itemsJson: String, promise: Promise) {
    val intent = Intent(reactContext, TtsPlaybackService::class.java).apply {
      action = TtsPlaybackService.ACTION_APPEND
      putExtra(TtsPlaybackService.EXTRA_ITEMS_JSON, itemsJson)
    }
    try {
      reactContext.startService(intent)
      promise.resolve(null)
    } catch (error: Exception) {
      promise.reject("TTS_APPEND_FAILED", "읽기 목록에 글을 추가하지 못했습니다.", error)
    }
  }

  @ReactMethod
  fun reorder(itemsJson: String, promise: Promise) {
    val intent = Intent(reactContext, TtsPlaybackService::class.java).apply {
      action = TtsPlaybackService.ACTION_REORDER
      putExtra(TtsPlaybackService.EXTRA_ITEMS_JSON, itemsJson)
    }
    try {
      reactContext.startService(intent)
      promise.resolve(null)
    } catch (error: Exception) {
      promise.reject("TTS_REORDER_FAILED", "재생 순서를 갱신하지 못했습니다.", error)
    }
  }

  @ReactMethod
  fun stop(promise: Promise) = dispatch(TtsPlaybackService.ACTION_STOP, promise)

  @ReactMethod
  fun pause(promise: Promise) = dispatch(TtsPlaybackService.ACTION_PAUSE, promise)

  @ReactMethod
  fun resume(promise: Promise) = dispatch(TtsPlaybackService.ACTION_RESUME, promise)

  @ReactMethod
  fun next(promise: Promise) = dispatch(TtsPlaybackService.ACTION_NEXT, promise)

  @ReactMethod
  fun previous(promise: Promise) = dispatch(TtsPlaybackService.ACTION_PREVIOUS, promise)

  override fun invalidate() {
    reactContext.unregisterReceiver(stateReceiver)
    super.invalidate()
  }

  private fun dispatch(action: String, promise: Promise) {
    try {
      reactContext.startService(Intent(reactContext, TtsPlaybackService::class.java).setAction(action))
      promise.resolve(null)
    } catch (error: Exception) {
      promise.reject("TTS_COMMAND_FAILED", "낭독 명령을 전달하지 못했습니다.", error)
    }
  }

  companion object {
    const val MODULE_NAME = "CommentFilterTtsPlayback"
    const val EVENT_NAME = "CommentFilterTtsPlaybackState"
  }
}

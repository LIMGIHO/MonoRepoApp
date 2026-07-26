package com.healthdog.app

import android.content.Context
import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.bridge.WritableMap
import com.facebook.react.modules.core.DeviceEventManagerModule
import com.healthdog.app.localcoach.DownloadFailure
import com.healthdog.app.localcoach.DeviceCapabilityChecker
import com.healthdog.app.localcoach.DownloadProgress
import com.healthdog.app.localcoach.LiteRtCoachRuntime
import com.healthdog.app.localcoach.LocalCoachState
import com.healthdog.app.localcoach.ModelManifest
import com.healthdog.app.localcoach.ModelManifestSource
import com.healthdog.app.localcoach.ModelManifestVerifier
import com.healthdog.app.localcoach.ModelStore
import com.healthdog.app.localcoach.ResumableModelDownloader
import okhttp3.OkHttpClient
import okhttp3.Request
import java.util.concurrent.Executors

class LocalCoachModule(private val context: ReactApplicationContext) : ReactContextBaseJavaModule(context) {
  private val executor = Executors.newSingleThreadExecutor()
  private val runtime = LiteRtCoachRuntime(context)
  private val client = OkHttpClient()
  private val manifestSource = ModelManifestSource {
    context.resources.openRawResource(R.raw.local_coach_default_manifest).use { input ->
      input.readBytes().toString(Charsets.UTF_8)
    }
  }

  override fun getName(): String = "LocalCoach"

  @ReactMethod
  fun getState(promise: Promise) {
    val capability = DeviceCapabilityChecker.inspect(context)
    val state = LocalCoachState.from(capability, ModelStore.findActiveModel(context.filesDir) != null)
    promise.resolve(stateMap(state.name, state.reasons))
  }

  @ReactMethod
  fun downloadModel(promise: Promise) {
    if (!isWifiConnected()) {
      promise.reject("NETWORK", "Wi-Fi 연결 후 로컬 AI 모델을 다운로드할 수 있습니다.")
      return
    }
    executor.execute {
      try {
        val manifest = fetchManifest()
        check(ModelManifestVerifier(context).verify(manifest)) { "Model manifest signature is invalid." }
        val store = ModelStore(context.filesDir, manifest.modelId, manifest.version)
        ResumableModelDownloader(client).download(manifest, store) { emitDownloadProgress(it) }
        promise.resolve(null)
      } catch (error: Throwable) {
        promise.reject(DownloadFailure.codeFor(error.message), error.message, error)
      }
    }
  }

  @ReactMethod
  fun generate(prompt: String, promise: Promise) {
    executor.execute {
      try {
        val model = ModelStore.findActiveModel(context.filesDir)
          ?: error("로컬 AI 모델이 설치되어 있지 않습니다.")
        val result = runtime.generate(model, prompt) { token -> emitToken(token) }
        promise.resolve(result)
      } catch (error: Throwable) {
        promise.reject("GENERATION_FAILED", error.message, error)
      }
    }
  }

  @ReactMethod
  fun deleteModel(promise: Promise) {
    executor.execute {
      try {
        runtime.close()
        java.io.File(context.filesDir, "local-coach").deleteRecursively()
        promise.resolve(null)
      } catch (error: Throwable) {
        promise.reject("MODEL_DELETE_FAILED", error.message, error)
      }
    }
  }

  @ReactMethod fun addListener(@Suppress("UNUSED_PARAMETER") eventName: String) = Unit
  @ReactMethod fun removeListeners(@Suppress("UNUSED_PARAMETER") count: Int) = Unit

  private fun fetchManifest(): ModelManifest {
    check(BuildConfig.LOCAL_COACH_MANIFEST_URL.startsWith("https://")) { "Local coach manifest URL must use HTTPS." }
    val request = Request.Builder().url(BuildConfig.LOCAL_COACH_MANIFEST_URL).build()
    client.newCall(request).execute().use { response ->
      return ModelManifest.parse(manifestSource.resolve(response.code, response.body?.string().orEmpty()))
    }
  }

  private fun isWifiConnected(): Boolean {
    val connectivity = context.getSystemService(Context.CONNECTIVITY_SERVICE) as ConnectivityManager
    val network = connectivity.activeNetwork ?: return false
    return connectivity.getNetworkCapabilities(network)?.hasTransport(NetworkCapabilities.TRANSPORT_WIFI) == true
  }

  private fun stateMap(name: String, reasons: List<String>): WritableMap = Arguments.createMap().apply {
    putString("state", name)
    if (name == "MISSING") {
      putString("modelName", "Qwen2.5 1.5B Instruct")
      putDouble("bytesTotal", 1_597_931_520.0)
      putString("noticeUrl", "https://huggingface.co/litert-community/Qwen2.5-1.5B-Instruct")
    }
    if (reasons.isNotEmpty()) {
      putArray("reasons", Arguments.fromList(reasons))
    }
  }

  private fun emitDownloadProgress(progress: DownloadProgress) {
    val event = Arguments.createMap().apply {
      putString("state", "DOWNLOADING")
      putDouble("bytesDownloaded", progress.bytesDownloaded.toDouble())
      putDouble("bytesTotal", progress.bytesTotal.toDouble())
      putDouble("bytesPerSecond", progress.bytesPerSecond.toDouble())
    }
    context.getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)
      .emit("LocalCoachDownloadProgress", event)
  }

  private fun emitToken(token: String) {
    val event = Arguments.createMap().apply { putString("token", token) }
    context.getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)
      .emit("LocalCoachToken", event)
  }
}

package com.healthdog.app.localcoach

import okhttp3.OkHttpClient
import okhttp3.Request
import java.io.FileOutputStream
import java.util.concurrent.TimeUnit

data class DownloadProgress(
  val bytesDownloaded: Long,
  val bytesTotal: Long,
  val bytesPerSecond: Long,
)

class ResumableModelDownloader(
  private val client: OkHttpClient = OkHttpClient.Builder().callTimeout(30, TimeUnit.MINUTES).build(),
) {
  fun download(manifest: ModelManifest, store: ModelStore, onProgress: (DownloadProgress) -> Unit) {
    require(manifest.downloadUrl.startsWith("https://")) { "Model download URL must use HTTPS." }
    val existingBytes = store.partModelFile.takeIf { it.exists() }?.length() ?: 0L
    val request = Request.Builder().url(manifest.downloadUrl)
      .apply { if (existingBytes > 0) header("Range", "bytes=$existingBytes-") }
      .build()

    client.newCall(request).execute().use { response ->
      if (!response.isSuccessful) error("Model download failed: HTTP ${response.code}")
      val append = existingBytes > 0 && response.code == 206
      if (!append && store.partModelFile.exists()) store.clearPart()
      val initialBytes = if (append) existingBytes else 0L
      val body = response.body ?: error("Model download has no response body.")
      var downloaded = initialBytes
      var measuredBytes = downloaded
      var measuredAt = System.nanoTime()
      FileOutputStream(store.partModelFile, append).use { output ->
        body.byteStream().use { input ->
          val buffer = ByteArray(DEFAULT_BUFFER_SIZE)
          while (true) {
            val read = input.read(buffer)
            if (read <= 0) break
            output.write(buffer, 0, read)
            downloaded += read
            if (downloaded - measuredBytes >= 1024 * 1024) {
              val now = System.nanoTime()
              val seconds = (now - measuredAt) / 1_000_000_000.0
              val speed = if (seconds > 0) ((downloaded - measuredBytes) / seconds).toLong() else 0L
              onProgress(DownloadProgress(downloaded, manifest.bytesTotal, speed))
              measuredBytes = downloaded
              measuredAt = now
            }
          }
        }
      }
      onProgress(DownloadProgress(downloaded, manifest.bytesTotal, 0))
      check(downloaded == manifest.bytesTotal) { "Model download size does not match manifest." }
      check(store.promoteVerifiedPart(manifest.sha256)) { "Model checksum does not match manifest." }
    }
  }
}

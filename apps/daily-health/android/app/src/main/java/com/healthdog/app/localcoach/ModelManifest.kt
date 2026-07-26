package com.healthdog.app.localcoach

import org.json.JSONObject
import java.nio.charset.StandardCharsets
import java.util.Base64

data class ModelManifest(
  val modelId: String,
  val version: String,
  val downloadUrl: String,
  val bytesTotal: Long,
  val sha256: String,
  val noticeUrl: String,
  val signature: ByteArray,
) {
  fun signedBytes(): ByteArray = listOf(modelId, version, downloadUrl, bytesTotal.toString(), sha256, noticeUrl)
    .joinToString("|")
    .toByteArray(StandardCharsets.UTF_8)

  companion object {
    fun parse(value: String): ModelManifest {
      val json = JSONObject(value)
      return ModelManifest(
        modelId = json.getString("modelId"),
        version = json.getString("version"),
        downloadUrl = json.getString("downloadUrl"),
        bytesTotal = json.getLong("bytesTotal"),
        sha256 = json.getString("sha256").lowercase(),
        noticeUrl = json.getString("noticeUrl"),
        signature = Base64.getDecoder().decode(json.getString("signature")),
      )
    }
  }
}

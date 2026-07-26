package com.healthdog.app.localcoach

import java.io.File
import java.security.MessageDigest

class ModelStore(
  filesDirectory: File,
  modelId: String,
  version: String,
) {
  private val directory = File(filesDirectory, "local-coach/$modelId/$version").apply { mkdirs() }
  val partModelFile = File(directory, "model.litertlm.part")
  val activeModelFile = File(directory, "model.litertlm")

  fun promoteVerifiedPart(expectedSha256: String): Boolean {
    if (!partModelFile.exists() || sha256(partModelFile) != expectedSha256.lowercase()) return false
    if (activeModelFile.exists() && !activeModelFile.delete()) return false
    return partModelFile.renameTo(activeModelFile)
  }

  fun recordInterruptedDownload() {
    directory.mkdirs()
  }

  fun clearPart() {
    partModelFile.delete()
  }

  fun deleteAll() {
    directory.deleteRecursively()
  }

  private fun sha256(file: File): String = file.inputStream().use { input ->
    val digest = MessageDigest.getInstance("SHA-256")
    val buffer = ByteArray(DEFAULT_BUFFER_SIZE)
    while (true) {
      val read = input.read(buffer)
      if (read <= 0) break
      digest.update(buffer, 0, read)
    }
    digest.digest().joinToString("") { "%02x".format(it) }
  }

  companion object {
    fun findActiveModel(filesDirectory: File): File? = File(filesDirectory, "local-coach")
      .walkTopDown()
      .firstOrNull { it.isFile && it.name == "model.litertlm" }
  }
}

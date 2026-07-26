package com.healthdog.app.localcoach

object DownloadFailure {
  fun codeFor(message: String?): String = when {
    message?.contains("checksum", ignoreCase = true) == true -> "CHECKSUM"
    message?.contains("manifest", ignoreCase = true) == true -> "MANIFEST"
    else -> "NETWORK"
  }
}

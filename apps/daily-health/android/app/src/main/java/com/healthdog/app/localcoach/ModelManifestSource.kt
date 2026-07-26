package com.healthdog.app.localcoach

/** Chooses the signed local fallback only when the configured remote manifest is absent. */
class ModelManifestSource(private val fallback: () -> String) {
  fun resolve(status: Int, remoteBody: String): String = when {
    status in 200..299 -> remoteBody
    status == 404 -> fallback()
    else -> error("Model manifest request failed: HTTP $status")
  }
}

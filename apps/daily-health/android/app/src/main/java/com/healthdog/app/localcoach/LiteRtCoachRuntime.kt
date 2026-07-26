package com.healthdog.app.localcoach

import android.content.Context
import com.google.ai.edge.litertlm.Backend
import com.google.ai.edge.litertlm.Engine
import com.google.ai.edge.litertlm.EngineConfig
import java.io.File

class LiteRtCoachRuntime(private val context: Context) : AutoCloseable {
  private var engine: Engine? = null
  private var modelPath: String? = null

  @Synchronized
  fun generate(modelFile: File, prompt: String, onToken: (String) -> Unit): String {
    val activeEngine = engineFor(modelFile)
    val conversation = activeEngine.createConversation()
    return try {
      val response = conversation.sendMessage(prompt).toString()
      onToken(response)
      response
    } finally {
      conversation.close()
    }
  }

  @Synchronized
  private fun engineFor(modelFile: File): Engine {
    if (engine != null && modelPath == modelFile.absolutePath) return requireNotNull(engine)
    close()
    return Engine(
      EngineConfig(
        modelPath = modelFile.absolutePath,
        backend = Backend.CPU(),
        cacheDir = context.codeCacheDir.absolutePath,
      ),
    ).also {
      it.initialize()
      engine = it
      modelPath = modelFile.absolutePath
    }
  }

  @Synchronized
  override fun close() {
    engine?.close()
    engine = null
    modelPath = null
  }
}

package com.healthdog.app.localcoach

import org.junit.After
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import java.io.File
import java.nio.file.Files
import java.security.MessageDigest

class ModelStoreTest {
  private lateinit var root: File
  private lateinit var store: ModelStore

  @Before fun setUp() {
    root = Files.createTempDirectory("local-coach-store").toFile()
    store = ModelStore(root, "gemma-3n-e2b", "1")
  }

  @After fun tearDown() {
    root.deleteRecursively()
  }

  @Test fun promotesOnlyVerifiedPartFile() {
    store.partModelFile.writeText("model")

    assertTrue(store.promoteVerifiedPart(sha256("model")))
    assertTrue(store.activeModelFile.exists())
    assertFalse(store.partModelFile.exists())
  }

  @Test fun keepsPartFileWhenDownloadIsInterrupted() {
    store.partModelFile.writeText("partial")

    store.recordInterruptedDownload()

    assertTrue(store.partModelFile.exists())
  }

  private fun sha256(value: String): String = MessageDigest.getInstance("SHA-256")
    .digest(value.toByteArray())
    .joinToString("") { "%02x".format(it) }
}

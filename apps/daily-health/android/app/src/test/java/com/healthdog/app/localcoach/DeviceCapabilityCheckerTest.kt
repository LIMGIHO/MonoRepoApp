package com.healthdog.app.localcoach

import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class DeviceCapabilityCheckerTest {
  @Test
  fun rejectsStorageBelowSixGiB() {
    assertFalse(DeviceCapabilityChecker.isStorageSupported(5L * GIB))
    assertTrue(DeviceCapabilityChecker.isStorageSupported(6L * GIB))
  }

  private companion object {
    const val GIB = 1024L * 1024L * 1024L
  }
}

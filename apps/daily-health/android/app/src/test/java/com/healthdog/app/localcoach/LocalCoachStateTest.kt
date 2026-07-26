package com.healthdog.app.localcoach

import org.junit.Assert.assertEquals
import org.junit.Test

class LocalCoachStateTest {
  @Test fun reportsMissingModelWhenCapabilityPassesButFileDoesNotExist() {
    val state = LocalCoachState.from(
      capability = DeviceCapability(true, true, true, true),
      hasVerifiedModel = false,
    )

    assertEquals("MISSING", state.name)
  }

  @Test fun reportsBlockedReasonsBeforeCheckingModelFile() {
    val state = LocalCoachState.from(
      capability = DeviceCapability(true, true, false, false),
      hasVerifiedModel = true,
    )

    assertEquals("BLOCKED", state.name)
    assertEquals(listOf("RAM", "STORAGE"), state.reasons)
  }
}

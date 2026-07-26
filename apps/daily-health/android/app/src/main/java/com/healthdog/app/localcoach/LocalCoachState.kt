package com.healthdog.app.localcoach

data class LocalCoachState(
  val name: String,
  val reasons: List<String> = emptyList(),
) {
  companion object {
    fun from(capability: DeviceCapability, hasVerifiedModel: Boolean): LocalCoachState {
      val reasons = buildList {
        if (!capability.abiSupported) add("ABI")
        if (!capability.androidSupported) add("ANDROID_VERSION")
        if (!capability.ramSupported) add("RAM")
        if (!capability.storageSupported) add("STORAGE")
      }
      if (reasons.isNotEmpty()) return LocalCoachState("BLOCKED", reasons)
      return LocalCoachState(if (hasVerifiedModel) "READY" else "MISSING")
    }
  }
}

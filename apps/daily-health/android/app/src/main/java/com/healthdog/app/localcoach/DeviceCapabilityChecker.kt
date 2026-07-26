package com.healthdog.app.localcoach

import android.app.ActivityManager
import android.content.Context
import android.os.Build
import android.os.StatFs

data class DeviceCapability(
  val abiSupported: Boolean,
  val androidSupported: Boolean,
  val ramSupported: Boolean,
  val storageSupported: Boolean,
)

object DeviceCapabilityChecker {
  const val MIN_ANDROID_API = 26
  const val MIN_TOTAL_RAM_BYTES = 8L * 1024L * 1024L * 1024L
  const val MIN_AVAILABLE_STORAGE_BYTES = 6L * 1024L * 1024L * 1024L

  fun inspect(context: Context): DeviceCapability {
    val memoryInfo = ActivityManager.MemoryInfo()
    val activityManager = context.getSystemService(ActivityManager::class.java)
    activityManager.getMemoryInfo(memoryInfo)
    val storage = StatFs(context.filesDir.absolutePath)
    return DeviceCapability(
      abiSupported = Build.SUPPORTED_ABIS.any { it == "arm64-v8a" },
      androidSupported = Build.VERSION.SDK_INT >= MIN_ANDROID_API,
      ramSupported = isRamSupported(memoryInfo.totalMem),
      storageSupported = isStorageSupported(storage.availableBytes),
    )
  }

  fun isRamSupported(totalRamBytes: Long): Boolean = totalRamBytes >= MIN_TOTAL_RAM_BYTES

  fun isStorageSupported(availableBytes: Long): Boolean = availableBytes >= MIN_AVAILABLE_STORAGE_BYTES
}

package com.healthdog.app.localcoach

import org.junit.Assert.assertEquals
import org.junit.Test

class ModelManifestSourceTest {
  @Test
  fun `원격 매니페스트가 없으면 앱에 포함된 기본 매니페스트를 사용한다`() {
    val source = ModelManifestSource { "bundled" }

    assertEquals("bundled", source.resolve(404, ""))
  }

  @Test
  fun `원격 매니페스트가 있으면 기본값 대신 원격 값을 사용한다`() {
    val source = ModelManifestSource { "bundled" }

    assertEquals("remote", source.resolve(200, "remote"))
  }
}

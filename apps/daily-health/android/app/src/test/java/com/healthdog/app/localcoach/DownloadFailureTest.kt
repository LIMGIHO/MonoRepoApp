package com.healthdog.app.localcoach

import org.junit.Assert.assertEquals
import org.junit.Test

class DownloadFailureTest {
  @Test
  fun `HTTP 매니페스트 오류는 MANIFEST 상태로 변환한다`() {
    assertEquals("MANIFEST", DownloadFailure.codeFor("Model manifest request failed: HTTP 404"))
  }

  @Test
  fun `체크섬 오류는 CHECKSUM 상태로 변환한다`() {
    assertEquals("CHECKSUM", DownloadFailure.codeFor("Model checksum does not match manifest."))
  }
}

package com.giholim.commentfilter

import org.junit.Assert.assertEquals
import org.junit.Test

class PlaybackCursorTest {
  @Test
  fun `마지막 다음은 완료를 반환한다`() {
    assertEquals(PlaybackCursorResult.Completed, PlaybackCursor(2, 2).next())
  }

  @Test
  fun `첫 항목 이전은 첫 항목을 유지한다`() {
    assertEquals(PlaybackCursorResult.At(0), PlaybackCursor(0, 3).previous())
  }
}

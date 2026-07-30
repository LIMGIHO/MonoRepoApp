package com.giholim.commentfilter

import org.junit.Assert.assertEquals
import org.junit.Test

class QueueReorderTest {
  @Test
  fun `재생 중인 글이 새 순서에서 옮겨진 위치를 찾는다`() {
    assertEquals(
      QueueReorderResult.Reordered(1),
      resolveQueueReorder("a", listOf("b", "a", "c")),
    )
  }

  @Test
  fun `재생 중인 글이 목록에서 빠지면 중단으로 판단한다`() {
    assertEquals(
      QueueReorderResult.CurrentRemoved,
      resolveQueueReorder("a", listOf("b", "c")),
    )
  }

  @Test
  fun `빈 목록은 중단으로 판단한다`() {
    assertEquals(QueueReorderResult.CurrentRemoved, resolveQueueReorder("a", emptyList()))
  }
}

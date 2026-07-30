package com.giholim.commentfilter

sealed interface QueueReorderResult {
  /** The article being read is still in the list, now sitting at [index]. */
  data class Reordered(val index: Int) : QueueReorderResult

  /** The article being read is gone from the list, so there is nothing to keep reading. */
  data object CurrentRemoved : QueueReorderResult
}

/**
 * The reading list lives in JavaScript, so the service can only be told the new order of ids.
 * Positions must never be trusted across a reorder — only the id of the article being read.
 */
fun resolveQueueReorder(currentId: String?, orderedIds: List<String>): QueueReorderResult {
  val index = orderedIds.indexOf(currentId)
  return if (index < 0) QueueReorderResult.CurrentRemoved else QueueReorderResult.Reordered(index)
}

package com.giholim.commentfilter

sealed interface PlaybackCursorResult {
  data class At(val index: Int) : PlaybackCursorResult
  data object Completed : PlaybackCursorResult
}

/** The small, platform-independent part of moving through the reading queue. */
class PlaybackCursor(
  private val index: Int,
  private val size: Int,
) {
  fun next(): PlaybackCursorResult =
    if (index + 1 >= size) PlaybackCursorResult.Completed else PlaybackCursorResult.At(index + 1)

  fun previous(): PlaybackCursorResult =
    if (size <= 0 || index <= 0) PlaybackCursorResult.At(0) else PlaybackCursorResult.At(index - 1)
}

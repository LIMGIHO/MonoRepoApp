package expo.modules.pipandroid

import android.content.Context
import android.graphics.Color
import android.graphics.Typeface
import android.view.Gravity
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.TextView
import android.util.TypedValue
import android.text.TextUtils
import kotlin.math.max

class PipOverlayView(context: Context) : FrameLayout(context) {
  private val nextValueBaseSizeSp = 18f
  private val nextValueMinSizeSp = 12f

  private val nextLabelView = TextView(context).apply {
    text = "다음 세트"
    setTextColor(Color.parseColor("#9CA3AF"))
    textSize = 14f
    typeface = Typeface.DEFAULT_BOLD
  }

  private val nextValueView = TextView(context).apply {
    text = "없음"
    setTextColor(Color.WHITE)
    textSize = nextValueBaseSizeSp
    typeface = Typeface.DEFAULT_BOLD
    maxLines = 2
    ellipsize = TextUtils.TruncateAt.END
  }

  private val timerLabelView = TextView(context).apply {
    text = "남은 시간"
    setTextColor(Color.parseColor("#6B7280"))
    textSize = 12f
    typeface = Typeface.DEFAULT_BOLD
  }

  private val timerView = TextView(context).apply {
    text = "00:00"
    setTextColor(Color.parseColor("#60A5FA"))
    textSize = 34f
    typeface = Typeface.MONOSPACE
    maxLines = 1
    includeFontPadding = false
  }

  init {
    setBackgroundColor(Color.BLACK)
    val padding = dp(12)
    setPadding(padding, padding, padding, padding)

    val topRow = LinearLayout(context).apply {
      orientation = LinearLayout.VERTICAL
      gravity = Gravity.START
    }
    topRow.addView(nextLabelView)
    topRow.addView(nextValueView)

    val centerRow = LinearLayout(context).apply {
      orientation = LinearLayout.VERTICAL
      gravity = Gravity.CENTER_HORIZONTAL
    }
    centerRow.addView(timerLabelView)
    centerRow.addView(timerView)

    val container = LinearLayout(context).apply {
      orientation = LinearLayout.VERTICAL
      gravity = Gravity.CENTER_HORIZONTAL
      layoutParams = LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.MATCH_PARENT)
    }

    container.addView(topRow)
    container.addView(
      LinearLayout(context).apply {
        layoutParams = LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, 0, 1f)
      }
    )
    container.addView(centerRow)

    addView(container)
  }

  fun updateNextSet(label: String?, hasPendingSets: Boolean) {
    if (hasPendingSets && !label.isNullOrBlank()) {
      nextValueView.text = label
      nextValueView.setTextColor(Color.WHITE)
      updateNextValueTextSize(label)
    } else {
      nextValueView.text = "세션 완료 가능"
      nextValueView.setTextColor(Color.parseColor("#10B981"))
      nextValueView.setTextSize(TypedValue.COMPLEX_UNIT_SP, nextValueBaseSizeSp)
    }
  }

  fun updateRemainingSeconds(remainingSeconds: Long?) {
    if (remainingSeconds == null) {
      timerView.text = "00:00"
      timerView.setTextColor(Color.parseColor("#9CA3AF"))
      return
    }
    val safeSeconds = max(0, remainingSeconds)
    timerView.text = formatElapsed(safeSeconds)
    timerView.setTextColor(Color.parseColor("#60A5FA"))
  }

  private fun formatElapsed(seconds: Long): String {
    val hours = seconds / 3600
    val minutes = (seconds % 3600) / 60
    val secs = seconds % 60
    return if (hours > 0) {
      String.format("%d:%02d:%02d", hours, minutes, secs)
    } else {
      String.format("%02d:%02d", minutes, secs)
    }
  }

  private fun dp(value: Int): Int {
    return (value * resources.displayMetrics.density).toInt()
  }

  private fun updateNextValueTextSize(label: String) {
    val length = label.length
    val sizeSp = when {
      length <= 14 -> nextValueBaseSizeSp
      length <= 20 -> 16f
      length <= 28 -> 14f
      else -> nextValueMinSizeSp
    }
    nextValueView.setTextSize(TypedValue.COMPLEX_UNIT_SP, sizeSp)
  }
}

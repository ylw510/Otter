package io.github.ylw510.otter

import android.content.Context
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.text.TextUtils
import android.view.ContextThemeWrapper
import android.view.Gravity
import android.view.View
import android.view.ViewGroup.LayoutParams.MATCH_PARENT
import android.view.ViewGroup.LayoutParams.WRAP_CONTENT
import android.widget.Button
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import kotlin.math.roundToInt

/** A small, non-focusable Android window keeps X's text selection intact. */
internal class SelectionCard(
    owner: Context,
    private val query: Query,
    move: () -> Unit,
    close: () -> Unit,
    private val generate: () -> Unit
) {
    private val context = ContextThemeWrapper(owner, R.style.AppTheme)
    private val accent = Color.rgb(83, 65, 201)
    private val ink = Color.rgb(32, 32, 55)
    private val muted = Color.rgb(91, 90, 113)
    private val pale = Color.rgb(237, 234, 255)
    private fun dp(value: Int) = (value * context.resources.displayMetrics.density).roundToInt()
    private fun rounded(fill: Int, radius: Int) = GradientDrawable().apply {
        setColor(fill)
        cornerRadius = dp(radius).toFloat()
    }
    private fun column() = LinearLayout(context).apply { orientation = LinearLayout.VERTICAL }
    private fun row() = LinearLayout(context).apply {
        orientation = LinearLayout.HORIZONTAL
        gravity = Gravity.CENTER_VERTICAL or Gravity.END
    }
    private fun label(value: String, size: Float, tint: Int = ink, bold: Boolean = false) =
        TextView(context).apply {
            text = value
            textSize = size
            setTextColor(tint)
            if (bold) setTypeface(typeface, Typeface.BOLD)
            setLineSpacing(dp(2).toFloat(), 1f)
            setPadding(0, dp(3), 0, dp(3))
        }

    private fun button(title: String, primary: Boolean = false, action: () -> Unit) =
        Button(context).apply {
            text = title
            textSize = 14f
            isAllCaps = false
            minWidth = 0
            minimumWidth = 0
            minHeight = dp(42)
            minimumHeight = dp(42)
            setPadding(dp(12), 0, dp(12), 0)
            setTextColor(if (primary) Color.WHITE else accent)
            background = rounded(if (primary) accent else Color.TRANSPARENT, 14)
            setOnClickListener { action() }
        }

    val view = column()
    private val body = column()
    private val scroller = object : ScrollView(context) {
        override fun onMeasure(widthMeasureSpec: Int, heightMeasureSpec: Int) {
            val max = (resources.displayMetrics.heightPixels * 0.40f).roundToInt()
            val available = if (MeasureSpec.getMode(heightMeasureSpec) == MeasureSpec.UNSPECIFIED)
                max else minOf(max, MeasureSpec.getSize(heightMeasureSpec))
            super.onMeasure(widthMeasureSpec, MeasureSpec.makeMeasureSpec(available, MeasureSpec.AT_MOST))
        }
    }
    private val note = label("", 13f, accent).apply { visibility = View.GONE }

    init {
        view.background = rounded(Color.WHITE, 20).apply { setStroke(dp(1), pale) }
        view.elevation = dp(8).toFloat()
        view.setPadding(dp(16), dp(8), dp(16), dp(12))
        view.addView(row().apply {
            addView(ImageView(context).apply { setImageResource(R.drawable.otter) }, dp(28), dp(28))
            addView(label(if (query.lookup) "  语境查词" else "  英文改写", 16f, ink, true),
                LinearLayout.LayoutParams(0, WRAP_CONTENT, 1f))
            addView(button("换边", action = move))
            addView(button("关闭", action = close))
        }, MATCH_PARENT, WRAP_CONTENT)
        view.addView(label(query.text, 18f, accent, true).apply {
            maxLines = 2
            ellipsize = TextUtils.TruncateAt.END
        })
        scroller.addView(body, MATCH_PARENT, WRAP_CONTENT)
        view.addView(scroller, MATCH_PARENT, WRAP_CONTENT)
        view.addView(note)
    }

    private fun reset() {
        body.removeAllViews()
        note.visibility = View.GONE
        scroller.scrollTo(0, 0)
        if (query.lookup) {
            val contextLine = query.sentence.ifBlank { "没有更多上下文，将按所选内容解释" }
            body.addView(label(contextLine, 13f, muted).apply {
                maxLines = 3
                ellipsize = TextUtils.TruncateAt.END
            })
        }
    }

    fun message(value: String) {
        note.text = value
        note.visibility = View.VISIBLE
    }

    fun prompt(description: String, loading: Boolean = false) {
        reset()
        body.addView(label(description, 14f, muted))
        if (!loading) body.addView(button(if (query.lookup) "翻译" else "改写", true, generate),
            MATCH_PARENT, WRAP_CONTENT)
    }

    fun results(answers: List<String>, copy: (String) -> Unit, replace: (String) -> Unit, save: () -> Unit) {
        reset()
        answers.forEachIndexed { index, answer ->
            if (!query.lookup) body.addView(label(styles.values.elementAt(index), 13f, accent, true))
            body.addView(label(answer, 16f))
            body.addView(row().apply {
                addView(button("复制") { copy(answer) })
                if (query.lookup) addView(button("收藏", true, save))
                else addView(button("替换", true) { replace(answer) })
            }, MATCH_PARENT, WRAP_CONTENT)
        }
        body.addView(button("重新生成", action = generate), MATCH_PARENT, WRAP_CONTENT)
    }
}

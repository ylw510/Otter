package io.github.ylw510.otter

import android.os.Build
import android.os.Bundle
import android.text.InputType
import android.view.accessibility.AccessibilityNodeInfo
import java.text.BreakIterator
import java.util.Locale

internal const val X_PACKAGE = "com.twitter.android"

internal fun passwordType(type: Int): Boolean {
    val variation = type and InputType.TYPE_MASK_VARIATION
    return when (type and InputType.TYPE_MASK_CLASS) {
        InputType.TYPE_CLASS_NUMBER -> variation == InputType.TYPE_NUMBER_VARIATION_PASSWORD
        InputType.TYPE_CLASS_TEXT -> variation == InputType.TYPE_TEXT_VARIATION_PASSWORD ||
            variation == InputType.TYPE_TEXT_VARIATION_VISIBLE_PASSWORD ||
            variation == InputType.TYPE_TEXT_VARIATION_WEB_PASSWORD
        else -> false
    }
}

internal fun AccessibilityNodeInfo.safeSource() =
    packageName?.toString() == X_PACKAGE && isVisibleToUser && !isPassword &&
        !isShowingHintText && !passwordType(inputType) &&
        (Build.VERSION.SDK_INT < 34 || !isAccessibilityDataSensitive)

@ConsistentCopyVisibility
internal data class XSelection private constructor(
    val source: String,
    val start: Int,
    val end: Int,
    val editable: Boolean
) {
    val selected get() = source.substring(start, end)
    val query: Query get() = if (editable) Query(false, selected) else Query(true, selected, sentence())

    // Keep the two UTF-16 offsets used by Android. Only the trimmed selection is replaced.
    fun replaceWith(answer: String): String = source.replaceRange(start, end, answer)

    private fun sentence(): String {
        var from = maxOf(start - 240, source.lastIndexOf('\n', start) + 1)
        if (source[from].isLowSurrogate()) from++
        val newline = source.indexOf('\n', end)
        var until = minOf(end + 240, if (newline == -1) source.length else newline)
        if (source[until - 1].isHighSurrogate()) until--
        val part = source.substring(from, until)
        val boundary = BreakIterator.getSentenceInstance(Locale.US).apply { setText(part) }
        val left = boundary.preceding(start - from + 1).coerceAtLeast(0)
        val right = boundary.following(end - from - 1).let { if (it < 0) part.length else it }
        return part.substring(left, right).trim().takeUnless { it == selected }.orEmpty()
    }

    companion object {
        fun from(source: String, anchor: Int, extent: Int, editable: Boolean): XSelection? {
            var start = minOf(anchor, extent)
            var end = maxOf(anchor, extent)
            if (start < 0 || end > source.length || start == end) return null
            if (source[start].isLowSurrogate() || source[end - 1].isHighSurrogate()) return null
            while (start < end && source[start].isWhitespace()) start++
            while (end > start && source[end - 1].isWhitespace()) end--
            if (end - start !in 1..5000) return null
            return XSelection(source, start, end, editable)
        }
    }
}

internal fun AccessibilityNodeInfo.selection(
    eventStart: Int = -1, eventEnd: Int = -1
): XSelection? {
    if (!safeSource()) return null
    val source = text?.toString() ?: return null
    val editable = isEditable || actionList.any { it.id == AccessibilityNodeInfo.ACTION_SET_TEXT } ||
        className?.toString()?.endsWith("EditText") == true || inputType != InputType.TYPE_NULL
    val hasRange = textSelectionStart >= 0 && textSelectionEnd >= 0
    return XSelection.from(source, if (hasRange) textSelectionStart else eventStart,
        if (hasRange) textSelectionEnd else eventEnd, editable)
}

// Re-read the original node, never whichever input happens to have focus later.
internal fun AccessibilityNodeInfo.applyChoice(original: XSelection, answer: String): Boolean {
    if (!original.editable || !refresh() || !isFocused || !isEnabled || selection() != original) return false
    if (actionList.none { it.id == AccessibilityNodeInfo.ACTION_SET_TEXT }) return false
    val updated = original.replaceWith(answer)
    if (maxTextLength > 0 && updated.length > maxTextLength) return false
    val args = Bundle().apply {
        putCharSequence(AccessibilityNodeInfo.ACTION_ARGUMENT_SET_TEXT_CHARSEQUENCE, updated)
    }
    if (!performAction(AccessibilityNodeInfo.ACTION_SET_TEXT, args)) return false
    val cursor = original.start + answer.length
    performAction(AccessibilityNodeInfo.ACTION_SET_SELECTION, Bundle().apply {
        putInt(AccessibilityNodeInfo.ACTION_ARGUMENT_SELECTION_START_INT, cursor)
        putInt(AccessibilityNodeInfo.ACTION_ARGUMENT_SELECTION_END_INT, cursor)
    })
    return true
}

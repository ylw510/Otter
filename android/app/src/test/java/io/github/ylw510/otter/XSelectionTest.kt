package io.github.ylw510.otter

import android.text.InputType
import android.view.accessibility.AccessibilityNodeInfo
import org.junit.Assert.*
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config as SdkConfig

@RunWith(RobolectricTestRunner::class)
@SdkConfig(sdk = [35])
class XSelectionTest {
    @Test fun repeatedWordUsesTheSelectedOccurrence() {
        val post = "Everything changed. They paid for everything. I was so embarrassed."
        val start = post.indexOf("everything")
        val range = XSelection.from(post, start + 10, start, false)!!
        assertEquals(Query(true, "everything", "They paid for everything."), range.query)
    }

    @Test fun limitsContextToCurrentLineAndHandlesWordOnly() {
        val post = "Unrelated user\nThey go all out to make guests feel welcome.\nNext post"
        val start = post.indexOf("out")
        assertEquals("They go all out to make guests feel welcome.",
            XSelection.from(post, start, start + 3, false)!!.query.sentence)
        assertEquals("", XSelection.from("out", 0, 3, false)!!.query.sentence)
        val long = "a".repeat(1200)
        assertEquals(484, XSelection.from(long, 500, 504, false)!!.query.sentence.length)
    }

    @Test fun filtersEmptyBrokenAndOversizeSelections() {
        assertNull(XSelection.from("abc", -1, 3, false))
        assertNull(XSelection.from("abc", 1, 4, false))
        assertNull(XSelection.from("abc", 2, 2, false))
        assertNull(XSelection.from("  ", 0, 2, false))
        assertNull(XSelection.from("🐾", 1, 2, false))
        assertNull(XSelection.from("a".repeat(5001), 0, 5001, false))
    }

    private fun input() = AccessibilityNodeInfo().apply {
        packageName = X_PACKAGE
        isVisibleToUser = true
        isFocused = true
        isEnabled = true
        isEditable = true
        text = "🐾 我很好奇 …"
        setTextSelection(2, 8)
        addAction(AccessibilityNodeInfo.AccessibilityAction.ACTION_SET_TEXT)
        shadowOf(this).setRefreshReturnValue(true)
        shadowOf(this).setOnPerformActionListener { _, _ -> true }
    }

    @Test fun privateOrNonXNodesAreIgnored() {
        assertNull(input().apply { packageName = "org.example" }.selection())
        assertNull(input().apply { isPassword = true }.selection())
        assertNull(input().apply { isVisibleToUser = false }.selection())
        assertNull(input().apply { isAccessibilityDataSensitive = true }.selection())
        assertNull(input().apply { inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_WEB_PASSWORD }.selection())
        assertNull(input().apply { inputType = InputType.TYPE_CLASS_NUMBER or InputType.TYPE_NUMBER_VARIATION_PASSWORD }.selection())
    }

    @Test fun rewritesOnlySelectionAndPreservesSurroundingWhitespace() {
        val node = input()
        val selected = node.selection()!!
        assertEquals(Query(false, "我很好奇"), selected.query)
        assertTrue(node.applyChoice(selected, "Just curious"))
        val actions = shadowOf(node).performedActionsWithArgs
        assertEquals(listOf(AccessibilityNodeInfo.ACTION_SET_TEXT, AccessibilityNodeInfo.ACTION_SET_SELECTION),
            actions.map { it.first })
        assertEquals("🐾 Just curious …", actions[0].second.getCharSequence(
            AccessibilityNodeInfo.ACTION_ARGUMENT_SET_TEXT_CHARSEQUENCE))
    }

    @Test fun staleDraftOrChangedSelectionCannotBeWritten() {
        val original = input().selection()!!
        val nodes = listOf(
            input().apply { text = "🐾 更新后的草稿 …" },
            input().apply { setTextSelection(3, 6) },
            input().apply { isFocused = false },
            input().apply { isPassword = true },
            input().apply { maxTextLength = 10 },
            input().apply { shadowOf(this).setRefreshReturnValue(false) }
        )
        for (node in nodes) {
            assertFalse(node.applyChoice(original, "Just curious"))
            assertTrue(shadowOf(node).performedActions.isEmpty())
        }
    }
}

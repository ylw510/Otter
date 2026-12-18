package io.github.ylw510.otter

import android.accessibilityservice.AccessibilityService
import android.os.Looper
import android.view.View
import android.view.ViewGroup
import android.view.WindowManager
import android.view.accessibility.AccessibilityEvent
import android.view.accessibility.AccessibilityNodeInfo
import android.view.inspector.WindowInspector
import android.widget.TextView
import org.junit.Assert.*
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.Robolectric
import org.robolectric.RobolectricTestRunner
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config as SdkConfig
import org.robolectric.annotation.Implementation
import org.robolectric.annotation.Implements
import org.robolectric.shadow.api.Shadow
import java.time.Duration

@Implements(AccessibilityService::class)
class XWindow : org.robolectric.shadows.ShadowAccessibilityService() {
    var owner = X_PACKAGE

    @Implementation
    fun getRootInActiveWindow() = AccessibilityNodeInfo().apply { packageName = owner }
}

@RunWith(RobolectricTestRunner::class)
@SdkConfig(sdk = [35], shadows = [XWindow::class])
class XServiceTest {
    private fun withService(block: (XSelectionService) -> Unit) {
        val controller = Robolectric.buildService(XSelectionService::class.java).create()
        try {
            block(controller.get())
        } finally {
            controller.destroy()
        }
    }

    private val main get() = shadowOf(Looper.getMainLooper())
    private fun overlay() = WindowInspector.getGlobalWindowViews().firstOrNull {
        (it.layoutParams as? WindowManager.LayoutParams)?.type ==
            WindowManager.LayoutParams.TYPE_ACCESSIBILITY_OVERLAY
    }

    private fun View.allText(): List<TextView> = when (this) {
        is TextView -> listOf(this)
        is ViewGroup -> (0 until childCount).flatMap { getChildAt(it).allText() }
        else -> emptyList()
    }

    private fun event(editable: Boolean = false): AccessibilityEvent {
        val node = AccessibilityNodeInfo().apply {
            packageName = X_PACKAGE
            isVisibleToUser = true
            isEditable = editable
            text = "They go all out."
            setTextSelection(12, 15)
            shadowOf(this).setRefreshReturnValue(true)
        }
        return AccessibilityEvent().apply {
            eventType = AccessibilityEvent.TYPE_VIEW_TEXT_SELECTION_CHANGED
            packageName = X_PACKAGE
            fromIndex = 12
            toIndex = 15
            shadowOf(this).setSourceNode(node)
        }
    }

    @Test fun selectionSettlesBeforeShowingCardAndLeavingXClosesIt() {
        withService { service ->
            service.onAccessibilityEvent(event())
            main.idleFor(Duration.ofMillis(150))
            assertNull(overlay())
            main.idleFor(Duration.ofMillis(350))
            val card = requireNotNull(overlay())
            val labels = card.allText().map { it.text.toString() }
            assertTrue(labels.containsAll(listOf("out", "They go all out.", "翻译")))
            assertTrue((card.layoutParams as WindowManager.LayoutParams).flags and
                WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE != 0)
            Shadow.extract<XWindow>(service).owner = "org.example"
            main.idleFor(Duration.ofSeconds(1))
            assertNull(overlay())
        }
    }

    @Test fun autoLookupDoesNotSendDraftAndCollapsedRangeClosesCard() {
        withService { service ->
            service.xOptions().edit().putBoolean(AUTO_LOOKUP, true).apply()
            service.onAccessibilityEvent(event(editable = true))
            main.idleFor(Duration.ofMillis(500))
            val labels = requireNotNull(overlay()).allText().map { it.text.toString() }
            assertTrue("改写" in labels)
            assertFalse("They go all out." in labels)
            service.onAccessibilityEvent(event(true).apply { toIndex = fromIndex })
            assertNull(overlay())
        }
    }

    @Test fun lookupStartsAutomaticallyOnlyWhenEnabled() {
        withService { service ->
            service.xOptions().edit().putBoolean(AUTO_LOOKUP, true).apply()
            service.onAccessibilityEvent(event())
            main.idleFor(Duration.ofMillis(500))
            val labels = requireNotNull(overlay()).allText().map { it.text.toString() }
            assertTrue(labels.any { it == "正在解释…" || it.contains("API Key") })
            service.onInterrupt()
            assertNull(overlay())
        }
    }

    @Test fun choosingAStyleDoesNotApplyOtherAnswers() {
        val query = Query(false, "我很好奇")
        val panel = SelectionCard(org.robolectric.RuntimeEnvironment.getApplication(), query, {}, {}, {})
        var chosen = ""
        val answers = listOf("Just curious", "I'm curious", "May I ask", "Curious")
        panel.results(answers, { fail() }, { chosen = it }, { fail() })
        val buttons = panel.view.allText().filter { it.text == "替换" }
        assertEquals(4, buttons.size)
        assertEquals("", chosen)
        buttons[1].performClick()
        assertEquals(answers[1], chosen)
    }
}

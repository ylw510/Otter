package io.github.ylw510.otter

import android.app.Activity
import android.content.ClipboardManager
import android.content.Intent
import androidx.compose.ui.test.*
import androidx.compose.ui.test.junit4.createEmptyComposeRule
import androidx.lifecycle.ViewModelProvider
import org.junit.Assert.*
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.Robolectric
import org.robolectric.RobolectricTestRunner
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config as SdkConfig
import org.robolectric.annotation.GraphicsMode

@RunWith(RobolectricTestRunner::class)
@SdkConfig(sdk = [35], qualifiers = "zh-rCN-w390dp-h844dp-xhdpi")
@GraphicsMode(GraphicsMode.Mode.NATIVE)
class SelectionTest {
    @get:Rule val ui = createEmptyComposeRule()

    private fun select(text: String, readOnly: Boolean) = Robolectric.buildActivity(
        ProcessTextActivity::class.java, Intent(Intent.ACTION_PROCESS_TEXT)
            .setType("text/plain").putExtra(Intent.EXTRA_PROCESS_TEXT, text)
            .putExtra(Intent.EXTRA_PROCESS_TEXT_READONLY, readOnly)
    ).setup()

    @Test fun contextualSelectionAndClipboardFallback() {
        val sentence = "They go all out to make guests feel welcome."
        select(sentence, true).use { controller ->
            val activity = controller.get()
            val vm = ViewModelProvider(activity)[Assistant::class.java]
            ui.onNodeWithText("点原句中的单词查义").assertExists()
            ui.onNodeWithText(sentence).performFirstLinkClick { it.item is androidx.compose.ui.text.LinkAnnotation.Clickable &&
                (it.item as androidx.compose.ui.text.LinkAnnotation.Clickable).tag == "out" }
            ui.waitForIdle()
            assertEquals(Query(true, "out", sentence), vm.draft.query())
            assertFalse(vm.busy)
            activity.replace("unexpected")
            assertFalse(activity.isFinishing)
            activity.copyText("竭尽全力")
            assertEquals("竭尽全力", activity.getSystemService(ClipboardManager::class.java)
                .primaryClip!!.getItemAt(0).text.toString())
            assertTrue(activity.isFinishing)
            assertEquals(Activity.RESULT_CANCELED, shadowOf(activity).resultCode)
        }
    }

    @Test fun editableSelectionReturnsOnlyChosenText() {
        select("你好", false).use { controller ->
            val activity = controller.get()
            ui.onNodeWithText("你好").assertExists()
            assertEquals(Query(false, "你好"), ViewModelProvider(activity)[Assistant::class.java].draft.query())
            activity.replace("Hi!")
            assertEquals(Activity.RESULT_OK, shadowOf(activity).resultCode)
            val data = shadowOf(activity).resultIntent
            assertEquals("Hi!", data.getStringExtra(Intent.EXTRA_PROCESS_TEXT))
            assertEquals(1, data.extras!!.size())
        }
    }

    @Test fun singleWordCanAddSentence() {
        select("bank", true).use {
            ui.onNodeWithText("补充原句（选填）").performTextInput("They sat on the river bank.")
            ui.waitForIdle()
            val vm = ViewModelProvider(it.get())[Assistant::class.java]
            assertEquals(Query(true, "bank", "They sat on the river bank."), vm.draft.query())
        }
    }

    @Test fun launcherNavigatesToSettingsAndBook() {
        Robolectric.buildActivity(MainActivity::class.java).setup().use {
            ui.waitForIdle()
            ui.onNodeWithContentDescription("设置").performClick()
            ui.onNodeWithText("模型直连").assertExists()
            ui.onNodeWithText("返回助手").performClick()
            ui.onNodeWithContentDescription("生词本").performClick()
            ui.onNodeWithText("搜索收藏").assertExists()
        }
    }
}

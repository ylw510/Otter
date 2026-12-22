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

    @Test fun launcherOpensOnlyTheBundledLibrary() {
        val app = org.robolectric.RuntimeEnvironment.getApplication()
        val intent = app.packageManager.getLaunchIntentForPackage(app.packageName)!!
        assertEquals(MainActivity::class.java.name, intent.component?.className)
        intent.putExtra(Intent.EXTRA_TEXT, "untrusted launch extras")
        Robolectric.buildActivity(MainActivity::class.java, intent).setup().use {
            val frame = it.get().findViewById<android.view.ViewGroup>(android.R.id.content)
                .getChildAt(0) as android.view.ViewGroup
            val web = frame.getChildAt(0) as android.webkit.WebView
            assertEquals(LEARNING_PAGE, shadowOf(web).lastLoadedUrl)
            assertNull(shadowOf(it.get()).nextStartedActivity)
            ui.onNodeWithText("英文改写").assertDoesNotExist()
            ui.onNodeWithText("语境查词").assertDoesNotExist()
        }
    }

    @Test fun privateSettingsAndArticleScreensAreNotExternalEntryPoints() {
        val app = org.robolectric.RuntimeEnvironment.getApplication()
        for (screen in listOf(ModelSettingsActivity::class.java, OverlaySettingsActivity::class.java,
            ArticleActivity::class.java)) {
            val info = app.packageManager.getActivityInfo(android.content.ComponentName(app, screen), 0)
            assertFalse(info.exported)
        }
    }

    @Test fun dropdownSelectsPresetAndSupportsManualEntry() {
        Robolectric.buildActivity(ModelSettingsActivity::class.java).setup().use {
            ui.onNodeWithText("模型直连").assertExists()
            ui.onNodeWithText("deepseek-flash").performClick()
            ui.onNodeWithText("deepseek-v4-pro").performClick()
            ui.onNodeWithText("deepseek-v4-pro").assertExists()
            ui.onNodeWithText("OpenAI").performClick()
            ui.onNodeWithText("gpt-4.1-mini").performClick()
            ui.onNodeWithText("手动输入模型 ID").performClick()
            ui.onNodeWithText("模型 ID").assertExists()
            ui.onNodeWithText("刷新列表").assertExists()
            ui.onNodeWithText("‹ 返回").performClick()
            assertTrue(it.get().isFinishing)
            assertNull(shadowOf(it.get()).nextStartedActivity)
        }
    }

    @Test fun sharedTextOpensLookupWithoutSendingOrReplacing() {
        for (action in listOf(Intent.ACTION_SEND, Intent.ACTION_TRANSLATE)) {
            val request = Intent(action).setType("text/plain").putExtra(Intent.EXTRA_TEXT, "everything")
                .putExtra(Intent.EXTRA_PROCESS_TEXT_READONLY, false)
            Robolectric.buildActivity(ProcessTextActivity::class.java, request).setup().use {
                val vm = ViewModelProvider(it.get())[Assistant::class.java]
                assertEquals(Query(true, "everything"), vm.draft.query())
                assertFalse(vm.busy)
                it.get().replace("ignored")
                assertFalse(it.get().isFinishing)
            }
        }
    }

    @Test fun sharingOnlyPostUrlPromptsForText() {
        val request = Intent(Intent.ACTION_SEND).setType("text/plain")
            .putExtra(Intent.EXTRA_TEXT, "https://x.com/example/status/12345")
        Robolectric.buildActivity(ProcessTextActivity::class.java, request).setup().use {
            val vm = ViewModelProvider(it.get())[Assistant::class.java]
            assertTrue(vm.draft.text.isEmpty())
            assertTrue(vm.error.contains("链接"))
        }
    }

    @Test fun clipboardSheetReadsOnceAndNeverAutoSubmits() {
        val app = org.robolectric.RuntimeEnvironment.getApplication()
        val clipboard = app.getSystemService(ClipboardManager::class.java)
        clipboard.setPrimaryClip(android.content.ClipData.newPlainText("selection", "They paid for everything."))
        Robolectric.buildActivity(ClipboardActivity::class.java).setup().use {
            val vm = ViewModelProvider(it.get())[Assistant::class.java]
            it.get().onWindowFocusChanged(true)
            assertEquals(Draft("They paid for everything.", lookup = true), vm.draft)
            it.get().onWindowFocusChanged(false)
            clipboard.setPrimaryClip(android.content.ClipData.newPlainText("other", "Changed"))
            it.get().onWindowFocusChanged(true)
            assertEquals("They paid for everything.", vm.draft.text)
            assertFalse(vm.busy)
        }
    }

    @Test fun systemCanResolveTextHandlers() {
        val app = org.robolectric.RuntimeEnvironment.getApplication()
        for (action in listOf(Intent.ACTION_PROCESS_TEXT, Intent.ACTION_SEND, Intent.ACTION_TRANSLATE)) {
            val intent = Intent(action).setType("text/plain").setPackage(app.packageName)
            val handler = app.packageManager.resolveActivity(intent, android.content.pm.PackageManager.MATCH_DEFAULT_ONLY)
            assertEquals(ProcessTextActivity::class.java.name, handler?.activityInfo?.name)
            assertTrue(handler!!.activityInfo.exported)
        }
    }

    @Test fun overlaySettingsRequireOptIn() {
        Robolectric.buildActivity(OverlaySettingsActivity::class.java).setup().use {
            val prefs = it.get().xOptions()
            assertFalse(prefs.getBoolean(AUTO_LOOKUP, false))
            ui.onNodeWithText("配置模型").performClick()
            assertEquals(ModelSettingsActivity::class.java.name, shadowOf(it.get()).nextStartedActivity.component?.className)
            ui.onNodeWithText("打开系统无障碍设置").assertExists()
            ui.onNode(isToggleable()).assertIsOff().performClick()
            ui.waitForIdle()
            assertTrue(prefs.getBoolean(AUTO_LOOKUP, false))
            ui.onNode(isToggleable()).performClick()
            ui.waitForIdle()
            assertFalse(prefs.getBoolean(AUTO_LOOKUP, false))
        }
    }
}

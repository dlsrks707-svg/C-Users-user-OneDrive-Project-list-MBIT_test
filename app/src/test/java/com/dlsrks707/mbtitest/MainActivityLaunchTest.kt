package com.dlsrks707.mbtitest

import android.os.Build
import android.view.View
import android.webkit.WebSettings
import android.webkit.WebView
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.Robolectric
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

/**
 * 액티비티가 기기 없이도 예외 없이 생성/표시/종료되는지 확인합니다.
 * "아이콘을 누르면 바로 꺼짐" 유형의 문제는 대부분 onCreate 예외이므로,
 * 실제 매니페스트의 테마·리소스를 그대로 적용한 상태로 생명주기를 끝까지 돌려 봅니다.
 */
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [34])
class MainActivityLaunchTest {

    @Test
    fun activityStartsAndFinishesWithoutCrash() {
        val controller = Robolectric.buildActivity(MainActivity::class.java).setup()
        val activity = controller.get()
        assertNotNull("activity 가 생성되어야 합니다", activity)

        val content = activity.findViewById<View>(android.R.id.content)
        assertNotNull("루트 뷰가 붙어야 합니다", content)

        // WebView 가 실제로 화면에 붙었는지 (실패 시 안내 화면이 대신 붙습니다)
        val webView = findWebView(content)
        assertNotNull("WebView 또는 안내 화면이 있어야 합니다", if (webView == null) content else webView)
        assertNotNull("WebView 가 붙어야 합니다", webView)

        controller.pause().resume().stop().destroy()
    }

    @Test
    @Config(sdk = [24])
    fun activityStartsOnAndroid7() {
        val controller = Robolectric.buildActivity(MainActivity::class.java).setup()
        val activity = controller.get()
        assertNotNull(activity)
        val webView = findWebView(activity.findViewById<View>(android.R.id.content))
        assertNotNull("API 24 에서도 WebView 가 붙어야 합니다", webView)
        controller.pause().resume().stop().destroy()
    }

    @Test
    fun backPressDoesNotCrashWhenWebViewIsPresent() {
        val controller = Robolectric.buildActivity(MainActivity::class.java).setup()
        val activity = controller.get()
        activity.onBackPressed()
        controller.pause().resume().stop().destroy()
    }

    @Test
    fun apiLevelIsSupported() {
        assertTrue(Build.VERSION.SDK_INT >= 24)
    }

    /** APK 버전이 1.0.0 인지 (사용자가 설치한 버전을 확인할 수 있는 값) */
    @Test
    fun versionNameIsOneZeroZero() {
        val controller = Robolectric.buildActivity(MainActivity::class.java).setup()
        val activity = controller.get()
        val info = activity.packageManager.getPackageInfo(activity.packageName, 0)
        assertEquals("1.0.0", info.versionName)
        assertEquals(1, info.versionCode)
        controller.pause().resume().stop().destroy()
    }

    /**
     * 업데이트 후 WebView 가 예전 assets 을 캐시에서 보여주지 않도록
     * LOAD_NO_CACHE 로 설정되어 있는지 확인합니다.
     */
    @Test
    fun webViewDoesNotUseCache() {
        val controller = Robolectric.buildActivity(MainActivity::class.java).setup()
        val activity = controller.get()
        val webView = findWebView(activity.findViewById<View>(android.R.id.content))
        assertNotNull("WebView 가 있어야 합니다", webView)
        webView?.let {
            assertEquals(
                "cacheMode 은 LOAD_NO_CACHE 여야 합니다",
                WebSettings.LOAD_NO_CACHE,
                it.settings.cacheMode
            )
            assertTrue("localStorage 를 써야 하므로 domStorage 가 켜져 있어야 합니다", it.settings.domStorageEnabled)
            assertTrue("자바스크립트가 켜져 있어야 합니다", it.settings.javaScriptEnabled)
        }
        controller.pause().resume().stop().destroy()
    }

    /** 앱이 요구하는 권한이 없는지(인터넷 권한 없는 오프라인 앱) */
    @Test
    fun appRequestsNoDangerousPermissions() {
        val controller = Robolectric.buildActivity(MainActivity::class.java).setup()
        val activity = controller.get()
        val requested = activity.packageManager
            .getPackageInfo(activity.packageName, android.content.pm.PackageManager.GET_PERMISSIONS)
            .requestedPermissions
        assertTrue(
            "권한이 없어야 합니다: ${requested?.joinToString()}",
            requested == null || requested.isEmpty()
        )
        controller.pause().resume().stop().destroy()
    }

    private fun findWebView(root: View?): WebView? {
        if (root == null) return null
        if (root is WebView) return root
        if (root is android.view.ViewGroup) {
            for (i in 0 until root.childCount) {
                val found = findWebView(root.getChildAt(i))
                if (found != null) return found
            }
        }
        return null
    }
}

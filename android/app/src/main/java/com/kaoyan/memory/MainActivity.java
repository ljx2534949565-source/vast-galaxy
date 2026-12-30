package com.kaoyan.memory;

import android.content.pm.ActivityInfo;
import android.content.res.Configuration;
import android.os.Build;
import android.os.Bundle;
import android.view.Display;
import android.view.View;
import android.view.WindowManager;
import android.webkit.WebView;
import android.widget.Toast;
import androidx.activity.OnBackPressedCallback;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.WebViewListener;

public class MainActivity extends BridgeActivity {
    private static final long EXIT_CONFIRM_WINDOW_MS = 2000L;
    private long lastHomeBackAt = 0L;

    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(OfflineTTSPlugin.class);
        registerPlugin(SystemBarsPlugin.class);
        registerPlugin(StudyFeedbackPlugin.class);
        registerPlugin(LocalModelPlugin.class);
        registerPlugin(ClipboardPlugin.class);
        registerPlugin(BackNavPlugin.class);
        registerPlugin(MusicScannerPlugin.class);
        registerPlugin(MusicPlayerPlugin.class);
        registerPlugin(CloudStreamPlugin.class);
        super.onCreate(savedInstanceState);
        installBackPressDispatcher();
        applyOrientationPolicy();
        applyHighRefreshRate();
        // 首屏加载完把系统明暗推给网页：启动阶段 matchMedia 在部分机型上还不可靠
        if (getBridge() != null) {
            getBridge().addWebViewListener(new WebViewListener() {
                @Override
                public void onPageLoaded(WebView webView) {
                    pushNativeTheme(webView);
                    applyOverscrollPolicy(webView);
                }
            });
        }
    }

    /**
     * 使用 AndroidX OnBackPressedDispatcher 替代已废弃的 onBackPressed 覆写：
     * 1. 永远优先检查前端拦截栈（弹窗 / 抽屉 / 全屏弹层 / AI 二级对话）；
     * 2. 其次检查子页 WebView 历史栈回退；
     * 3. 首页根视图且前端栈为空时，2 秒内连按两次确认退出，防止误触直接退回桌面。
     */
    private void installBackPressDispatcher() {
        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                BackNavPlugin backNav = getBackNavPlugin();
                if (backNav != null && backNav.hasActiveInterceptor()) {
                    backNav.notifyNativeBack();
                    return;
                }
                WebView webView = getBridge() != null ? getBridge().getWebView() : null;
                if (webView != null && webView.canGoBack() && !isHome(webView.getUrl())) {
                    webView.goBack();
                    return;
                }
                long now = System.currentTimeMillis();
                if (now - lastHomeBackAt > EXIT_CONFIRM_WINDOW_MS) {
                    lastHomeBackAt = now;
                    Toast.makeText(MainActivity.this, "再按一次返回退出应用", Toast.LENGTH_SHORT).show();
                    return;
                }
                setEnabled(false);
                getOnBackPressedDispatcher().onBackPressed();
                setEnabled(true);
            }
        });
    }

    /**
     * 主动向窗口请求与当前物理分辨率一致的最高刷新率显示模式。
     * 部分机型/ROM 在 WebView 启动时默认停在 60Hz，显式指定 preferredDisplayModeId
     * 与 preferredRefreshRate 可在 90/120/144Hz 屏幕上稳定进入高刷模式。
     */
    @SuppressWarnings("deprecation")
    private void applyHighRefreshRate() {
        try {
            Display display = null;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                display = getDisplay();
            }
            if (display == null && getWindowManager() != null) {
                display = getWindowManager().getDefaultDisplay();
            }
            if (display == null) return;

            Display.Mode current = display.getMode();
            Display.Mode[] modes = display.getSupportedModes();
            if (current == null || modes == null || modes.length == 0) return;

            int targetW = current.getPhysicalWidth();
            int targetH = current.getPhysicalHeight();
            Display.Mode best = current;
            for (Display.Mode mode : modes) {
                if (mode == null) continue;
                if (mode.getPhysicalWidth() == targetW
                        && mode.getPhysicalHeight() == targetH
                        && mode.getRefreshRate() > best.getRefreshRate()) {
                    best = mode;
                }
            }

            if (getWindow() == null) return;
            WindowManager.LayoutParams lp = getWindow().getAttributes();
            if (lp == null) return;
            lp.preferredDisplayModeId = best.getModeId();
            lp.preferredRefreshRate = best.getRefreshRate();
            getWindow().setAttributes(lp);
        } catch (Throwable ignored) {
            // 任何机型差异都不应影响启动稳定性
        }
    }

    /**
     * 屏幕方向的策略：
     *
     * 平板（sw600dp 以上）跟着系统自动旋转走——横着拿就上双栏仪表盘，竖着拿就单列长页。
     * 手机上仍然固定竖屏：单手操作时横屏只会把选项压扁，没必要。
     *
     * 清单里写的是 fullUser，因为清单没法按设备分流；真正的分流放在这里。
     */
    private void applyOrientationPolicy() {
        Configuration config = getResources().getConfiguration();
        boolean isTablet = config.smallestScreenWidthDp >= 600;
        setRequestedOrientation(isTablet
                ? ActivityInfo.SCREEN_ORIENTATION_FULL_USER
                : ActivityInfo.SCREEN_ORIENTATION_PORTRAIT);
    }

    /**
     * 关掉 WebView 自带的过度滚动拉伸。
     *
     * 安卓 12 起，滚到顶/底继续拖会整块视口一起拉伸——贴死的壁纸会被拉变形。
     * 关掉之后由网页层（useContentBounce）只对内容做橡皮筋，壁纸原地不动。
     */
    private void applyOverscrollPolicy(WebView webView) {
        if (webView == null) return;
        webView.setOverScrollMode(View.OVER_SCROLL_NEVER);
    }

    /**
     * 系统切到深色 / 浅色时，把 uiMode 直接告诉网页。
     * WebView 的 prefers-color-scheme 在部分机型上不会跟着配置变化刷新，
     * 这个标记是兜底，JS 收到事件后会重新套用主题。
     */
    @Override
    public void onConfigurationChanged(Configuration newConfig) {
        super.onConfigurationChanged(newConfig);
        WebView webView = getBridge() != null ? getBridge().getWebView() : null;
        if (webView == null) return;
        pushNativeTheme(webView, newConfig);
    }

    private void pushNativeTheme(WebView webView) {
        pushNativeTheme(webView, getResources().getConfiguration());
    }

    private void pushNativeTheme(WebView webView, Configuration config) {
        boolean dark = (config.uiMode & Configuration.UI_MODE_NIGHT_MASK) == Configuration.UI_MODE_NIGHT_YES;
        webView.evaluateJavascript(
                "window.__nativeDark=" + dark + ";window.dispatchEvent(new Event('native-theme-change'));",
                null);
    }

    private BackNavPlugin getBackNavPlugin() {
        if (getBridge() == null) return null;
        com.getcapacitor.PluginHandle handle = getBridge().getPlugin("BackNav");
        if (handle == null || !(handle.getInstance() instanceof BackNavPlugin)) return null;
        return (BackNavPlugin) handle.getInstance();
    }

    private boolean isHome(String url) {
        if (url == null) return true;
        int hash = url.indexOf('#');
        String route = hash >= 0 ? url.substring(hash) : "";
        return route.isEmpty() || route.startsWith("#/pages/index/index");
    }
}

package com.kaoyan.memory;

import android.graphics.Color;
import android.os.Build;
import android.view.View;
import android.view.Window;
import android.view.WindowManager;
import android.webkit.WebView;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * 让 WebView 真正铺满屏幕（含状态栏与导航栏区域），并把安全区高度交给前端做内边距。
 */
@CapacitorPlugin(name = "SystemBars")
public class SystemBarsPlugin extends Plugin {

    /** 上一次报给网页的键盘高度（CSS px），避免同一高度反复 evaluateJavascript */
    private int lastKeyboardPx = -1;

    @Override
    public void load() {
        final Window window = getActivity().getWindow();
        getActivity().runOnUiThread(() -> {
            WindowCompat.setDecorFitsSystemWindows(window, false);
            window.addFlags(WindowManager.LayoutParams.FLAG_DRAWS_SYSTEM_BAR_BACKGROUNDS);
            window.clearFlags(WindowManager.LayoutParams.FLAG_TRANSLUCENT_STATUS);
            window.clearFlags(WindowManager.LayoutParams.FLAG_TRANSLUCENT_NAVIGATION);
            window.setStatusBarColor(Color.TRANSPARENT);
            window.setNavigationBarColor(Color.TRANSPARENT);
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                window.setStatusBarContrastEnforced(false);
                window.setNavigationBarContrastEnforced(false);
                window.setNavigationBarDividerColor(Color.TRANSPARENT);
            }
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                WindowManager.LayoutParams params = window.getAttributes();
                params.layoutInDisplayCutoutMode =
                        WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
                window.setAttributes(params);
            }
            installKeyboardWatcher(window.getDecorView());
        });
    }

    /**
     * 边到边模式（setDecorFitsSystemWindows(false) + adjustNothing）下的软键盘高度单一真源：
     * WebView 铺满至屏幕物理底边，因此统一上报从屏幕物理底边到软键盘顶边的完整 CSS 像素高度
     * （直接使用 ime.bottom，不再减去 nav.bottom，避免手势条/三键栏机型底边错位或悬空）。
     * 键盘不可见时严格上报 0；仅当 imeVisible 为真且 ime.bottom <= 0 时按屏幕高度 36% 兜底。
     */
    private void installKeyboardWatcher(View decor) {
        ViewCompat.setOnApplyWindowInsetsListener(decor, (v, insets) -> {
            boolean imeVisible = insets.isVisible(WindowInsetsCompat.Type.ime());
            int imeBottomPx = 0;
            if (imeVisible) {
                Insets ime = insets.getInsets(WindowInsetsCompat.Type.ime());
                imeBottomPx = Math.max(0, ime.bottom);
                // 少数机型会报「键盘可见但 ime.bottom 为 0」，用 36% 屏幕高度兜底。
                if (imeBottomPx <= 0) {
                    imeBottomPx = Math.round(decor.getHeight() * 0.36f);
                }
            }
            float density = getActivity().getResources().getDisplayMetrics().density;
            int cssPx = density > 0 ? Math.round(imeBottomPx / density) : imeBottomPx;
            pushKeyboard(cssPx);
            // 不消费 insets：WebView 自己还要拿它们算安全区
            return insets;
        });
        ViewCompat.requestApplyInsets(decor);
    }

    private void pushKeyboard(int cssPx) {
        if (cssPx == lastKeyboardPx) return;
        WebView webView = getBridge() != null ? getBridge().getWebView() : null;
        if (webView == null) return;   // 还没就绪就别吞掉这次更新，下次 inset 会再派发
        lastKeyboardPx = cssPx;
        // 派发单一真源原生键盘事件，前端 useKeyboard 在原生环境下直接信任该值
        final String script =
                "window.dispatchEvent(new CustomEvent('nativekeyboard',{detail:{height:" + cssPx + "}}));";
        webView.post(() -> webView.evaluateJavascript(script, null));
    }

    @PluginMethod
    public void getInsets(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            JSObject result = new JSObject();
            float density = getActivity().getResources().getDisplayMetrics().density;
            if (density <= 0) density = 1f;
            Window window = getActivity().getWindow();
            View decor = window.getDecorView();
            WindowInsetsCompat insets = ViewCompat.getRootWindowInsets(decor);
            int top = 0;
            int bottom = 0;
            if (insets != null) {
                Insets bars = insets.getInsets(WindowInsetsCompat.Type.systemBars());
                Insets cutout = insets.getInsets(WindowInsetsCompat.Type.displayCutout());
                top = Math.max(bars.top, cutout.top);
                bottom = Math.max(bars.bottom, cutout.bottom);
            }
            if (top == 0) {
                int id = getContext().getResources().getIdentifier("status_bar_height", "dimen", "android");
                if (id > 0) top = getContext().getResources().getDimensionPixelSize(id);
            }
            result.put("top", Math.round(top / density));
            result.put("bottom", Math.round(bottom / density));
            call.resolve(result);
        });
    }

    @PluginMethod
    public void setLightBackground(PluginCall call) {
        boolean light = Boolean.TRUE.equals(call.getBoolean("light", false));
        getActivity().runOnUiThread(() -> {
            Window window = getActivity().getWindow();
            View decor = window.getDecorView();
            WindowInsetsControllerCompat controller = WindowCompat.getInsetsController(window, decor);
            // light=true 表示浅色底，需要深色图标
            controller.setAppearanceLightStatusBars(light);
            controller.setAppearanceLightNavigationBars(light);
            call.resolve();
        });
    }
}

package com.kaoyan.memory;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * 把「安卓系统返回键」接进网页内部的四级拦截栈与二级界面。
 *
 * 背景：应用内的弹窗、抽屉、AI 二级对话等都是 Vue 状态切换而非路由，
 * WebView.canGoBack() 认不出来。前端通过 setStackDepth 同步当前拦截栈深度
 * （并兼容旧版 setChat 标记），MainActivity 在 OnBackPressedCallback 中优先
 * 查询 hasActiveInterceptor()，有活跃拦截项时派发 nativeBack 由网页逐层消化。
 *
 * 用 volatile 是因为返回键回调在 Activity 主线程、插件方法在桥线程，跨线程可见。
 */
@CapacitorPlugin(name = "BackNav")
public class BackNavPlugin extends Plugin {

    private volatile int overlayDepth = 0;
    private volatile boolean chatActive = false;

    /** 网页同步当前返回键拦截栈深度（夹紧 >= 0） */
    @PluginMethod
    public void setStackDepth(PluginCall call) {
        Integer raw = call.getInt("depth", 0);
        overlayDepth = raw != null ? Math.max(0, raw) : 0;
        call.resolve();
    }

    /** 兼容旧版：网页进入/离开二级对话页时更新标记 */
    @PluginMethod
    public void setChat(PluginCall call) {
        chatActive = Boolean.TRUE.equals(call.getBoolean("active", false));
        call.resolve();
    }

    /** 原生返回键回调查询：前端是否存在活跃的返回拦截项 */
    public boolean hasActiveInterceptor() {
        return overlayDepth > 0 || chatActive;
    }

    /** 兼容旧版查询：当前是否停在二级对话页 */
    public boolean isChatActive() {
        return chatActive;
    }

    /** 通知网页：用户按了系统返回键（网页监听 nativeBack 事件） */
    public void notifyNativeBack() {
        JSObject ev = new JSObject();
        ev.put("source", "systemBack");
        notifyListeners("nativeBack", ev);
    }
}

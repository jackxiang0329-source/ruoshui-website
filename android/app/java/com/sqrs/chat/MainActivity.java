package com.sqrs.chat;

import android.Manifest;
import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.ClipData;
import android.content.Intent;
import android.content.UriPermission;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.os.Process;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.webkit.CookieManager;
import android.webkit.PermissionRequest;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.webkit.RenderProcessGoneDetail;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.TextView;
import android.widget.Toast;
import java.io.ByteArrayInputStream;
import java.util.ArrayList;
import java.util.List;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;

public final class MainActivity extends Activity {
    static final Uri ORIGIN = Uri.parse("https://sqrs.pages.dev");
    private static final String HOME = ORIGIN + "/chat/";
    private static final int PICK_FILE = 1;
    private static final int MEDIA_PERMISSION = 2;
    static final int SAVE_FILE = 3;
    private final Set<Uri> attachmentUris = ConcurrentHashMap.newKeySet();

    private FrameLayout root;
    private WebView web;
    private WebView popup;
    private LinearLayout popupLayout;
    private LinearLayout errorPanel;
    private ValueCallback<Uri[]> fileResult;
    private PermissionRequest mediaRequest;
    private Downloads downloads;

    static boolean isSite(Uri uri) {
        return uri != null && "https".equals(uri.getScheme())
            && "sqrs.pages.dev".equals(uri.getEncodedAuthority());
    }

    static boolean isChat(Uri uri) {
        if (!isSite(uri)) return false;
        String path = uri.getPath();
        return path != null && (path.equals("/chat") || path.startsWith("/chat/")
            || path.equals("/chat-browser") || path.startsWith("/chat-browser/"));
    }

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        for (UriPermission permission : getContentResolver().getPersistedUriPermissions()) {
            if (permission.isReadPermission()) attachmentUris.add(permission.getUri());
        }
        root = new FrameLayout(this);
        root.setBackgroundColor(Color.WHITE);
        setContentView(root);
        try {
            downloads = new Downloads(this);
            web = createWebView();
            root.addView(web, new FrameLayout.LayoutParams(-1, -1));
            if (state == null || web.restoreState(state) == null) {
                web.loadUrl(HOME);
            }
        } catch (RuntimeException unavailable) {
            showError("无法启动网页组件。请更新 Android System WebView 或 Chrome 后重试。");
        }
    }

    private WebView createWebView() {
        WebView view = new WebView(this);
        WebSettings settings = view.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setUserAgentString(settings.getUserAgentString() + " SQRSAndroid/1.0.4");
        settings.setDomStorageEnabled(true);
        settings.setSupportMultipleWindows(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(true);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        CookieManager.getInstance().setAcceptCookie(true);
        CookieManager.getInstance().setAcceptThirdPartyCookies(view, false);
        view.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView from, WebResourceRequest request) {
                Uri uri = request.getUrl();
                if ("content".equals(uri.getScheme())
                    && (request.isForMainFrame() || !attachmentUris.contains(uri))) {
                    return new WebResourceResponse("text/plain", "UTF-8", new ByteArrayInputStream(new byte[0]));
                }
                return super.shouldInterceptRequest(from, request);
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView from, WebResourceRequest request) {
                if (!request.isForMainFrame()) return false;
                Uri destination = request.getUrl();
                String path = destination.getPath();
                if (from == popup && isChat(destination) && path != null
                    && path.matches("/chat/local-export/[0-9a-f-]{36}/open")) {
                    closePopup();
                    downloads.begin(web, destination.toString(), null, "application/pdf");
                    return true;
                }
                if (isChat(destination) || (isSite(destination) && path != null
                    && path.startsWith("/file-transfer/"))) return false;
                if ("https".equals(destination.getScheme()) || "http".equals(destination.getScheme())) {
                    openBrowser(destination);
                }
                if (from == popup) closePopup();
                return true;
            }

            @Override
            public void onPageStarted(WebView view, String url, android.graphics.Bitmap icon) {
                if (view == web) hideError();
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                CookieManager.getInstance().flush();
            }

            @Override
            public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
                if (view == web && request.isForMainFrame()) {
                    showError("暂时无法打开对话。请检查网络后重试。");
                }
            }

            @Override
            public void onReceivedHttpError(WebView view, WebResourceRequest request, WebResourceResponse error) {
                if (view == web && request.isForMainFrame() && error.getStatusCode() >= 500) {
                    showError("对话站点暂时不可用，请稍后重试。");
                }
            }

            @Override
            public boolean onRenderProcessGone(WebView view, RenderProcessGoneDetail detail) {
                if (view == popup) {
                    closePopup();
                } else if (view == web) {
                    root.removeView(web);
                    web.destroy();
                    web = null;
                    showError("网页组件已停止，请重试。");
                }
                return true;
            }
        });
        view.setDownloadListener((url, agent, disposition, mime, length) ->
            downloads.begin(view, url, disposition, mime));
        view.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback, FileChooserParams params) {
                if (!isChat(Uri.parse(view.getUrl() == null ? "" : view.getUrl()))) {
                    callback.onReceiveValue(null);
                    return true;
                }
                finishFileChoice(null);
                fileResult = callback;
                Intent picker = new Intent(Intent.ACTION_OPEN_DOCUMENT)
                    .addCategory(Intent.CATEGORY_OPENABLE)
                    .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                List<String> types = new ArrayList<>();
                for (String group : params.getAcceptTypes()) {
                    for (String candidate : group.split(",")) {
                        String type = candidate.trim();
                        if (type.contains("/")) types.add(type);
                    }
                }
                picker.setType(types.size() == 1 ? types.get(0) : "*/*");
                if (types.size() > 1) {
                    picker.putExtra(Intent.EXTRA_MIME_TYPES, types.toArray(new String[0]));
                }
                picker.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, params.getMode() == FileChooserParams.MODE_OPEN_MULTIPLE);
                try {
                    startActivityForResult(picker, PICK_FILE);
                } catch (ActivityNotFoundException error) {
                    finishFileChoice(null);
                    notice("此设备没有可用的系统文件选择器。");
                }
                return true;
            }

            @Override
            public void onPermissionRequest(PermissionRequest request) {
                if (!isSite(request.getOrigin()) || !isChat(Uri.parse(view.getUrl() == null ? "" : view.getUrl()))
                    || mediaRequest != null) {
                    request.deny();
                    return;
                }
                List<String> needed = new ArrayList<>();
                for (String resource : request.getResources()) {
                    String permission = permissionFor(resource);
                    if (permission != null && checkSelfPermission(permission) != PackageManager.PERMISSION_GRANTED) {
                        needed.add(permission);
                    }
                }
                if (needed.isEmpty()) {
                    grantMedia(request);
                } else {
                    mediaRequest = request;
                    requestPermissions(needed.toArray(new String[0]), MEDIA_PERMISSION);
                }
            }

            @Override
            public void onPermissionRequestCanceled(PermissionRequest request) {
                if (mediaRequest == request) mediaRequest = null;
            }

            @Override
            public boolean onCreateWindow(WebView view, boolean dialog, boolean gesture, android.os.Message message) {
                if (!gesture || view != web || popup != null) return false;
                createPopup();
                WebView.WebViewTransport transport = (WebView.WebViewTransport) message.obj;
                transport.setWebView(popup);
                message.sendToTarget();
                return true;
            }

            @Override
            public void onCloseWindow(WebView view) {
                if (view == popup) closePopup();
            }
        });
        return view;
    }

    private void createPopup() {
        popup = createWebView();
        popupLayout = new LinearLayout(this);
        popupLayout.setOrientation(LinearLayout.VERTICAL);
        popupLayout.setBackgroundColor(Color.WHITE);
        Button back = new Button(this);
        back.setText("返回对话");
        back.setOnClickListener(button -> closePopup());
        popupLayout.addView(back, new LinearLayout.LayoutParams(-1, -2));
        popupLayout.addView(popup, new LinearLayout.LayoutParams(-1, 0, 1));
        root.addView(popupLayout, new FrameLayout.LayoutParams(-1, -1));
    }

    private void closePopup() {
        if (popup == null) return;
        root.removeView(popupLayout);
        popupLayout.removeView(popup);
        WebView closed = popup;
        popup = null;
        popupLayout = null;
        root.post(closed::destroy);
    }

    private void openBrowser(Uri destination) {
        try {
            startActivity(new Intent(Intent.ACTION_VIEW, destination).addCategory(Intent.CATEGORY_BROWSABLE));
        } catch (ActivityNotFoundException error) {
            notice("此设备没有可用的浏览器。");
        }
    }

    private static String permissionFor(String resource) {
        if (PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(resource)) return Manifest.permission.CAMERA;
        if (PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(resource)) return Manifest.permission.RECORD_AUDIO;
        return null;
    }

    private void grantMedia(PermissionRequest request) {
        List<String> granted = new ArrayList<>();
        for (String resource : request.getResources()) {
            String permission = permissionFor(resource);
            if (permission != null && checkSelfPermission(permission) == PackageManager.PERMISSION_GRANTED) {
                granted.add(resource);
            }
        }
        if (granted.isEmpty()) {
            request.deny();
        } else {
            request.grant(granted.toArray(new String[0]));
        }
    }

    @Override
    public void onRequestPermissionsResult(int code, String[] permissions, int[] results) {
        super.onRequestPermissionsResult(code, permissions, results);
        if (code != MEDIA_PERMISSION || mediaRequest == null) return;
        PermissionRequest request = mediaRequest;
        mediaRequest = null;
        grantMedia(request);
    }

    private void collectDocument(List<Uri> documents, Uri uri, int flags) {
        if (uri != null && "content".equals(uri.getScheme())
            && checkUriPermission(uri, Process.myPid(), Process.myUid(),
                Intent.FLAG_GRANT_READ_URI_PERMISSION) == PackageManager.PERMISSION_GRANTED
            && !documents.contains(uri)) {
            attachmentUris.add(uri);
            if ((flags & Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION) != 0) {
                try {
                    getContentResolver().takePersistableUriPermission(uri, Intent.FLAG_GRANT_READ_URI_PERMISSION);
                } catch (SecurityException unavailable) {
                    // Temporary user-selected read access still works for this draft.
                }
            }
            documents.add(uri);
        }
    }

    private void finishFileChoice(Uri[] files) {
        ValueCallback<Uri[]> callback = fileResult;
        fileResult = null;
        if (callback != null) callback.onReceiveValue(files);
    }

    @Override
    protected void onActivityResult(int code, int result, Intent data) {
        super.onActivityResult(code, result, data);
        if (code == SAVE_FILE && downloads != null) {
            downloads.destination(result == RESULT_OK && data != null ? data.getData() : null);
        } else if (code == PICK_FILE) {
            List<Uri> verified = new ArrayList<>();
            if (result == RESULT_OK && data != null) {
                final int flags = data.getFlags();
                collectDocument(verified, data.getData(), flags);
                ClipData items = data.getClipData();
                if (items != null) {
                    for (int index = 0; index < items.getItemCount(); index++) {
                        collectDocument(verified, items.getItemAt(index).getUri(), flags);
                    }
                }
            }
            if (result == RESULT_OK && verified.isEmpty()) {
                notice("无法读取所选文件。请在系统文件中重新选择本机原件。");
            }
            finishFileChoice(verified.isEmpty() ? null : verified.toArray(new Uri[0]));
        }
    }

    void notice(String message) {
        Toast.makeText(this, message, Toast.LENGTH_LONG).show();
    }

    private void showError(String message) {
        hideError();
        errorPanel = new LinearLayout(this);
        errorPanel.setOrientation(LinearLayout.VERTICAL);
        errorPanel.setGravity(Gravity.CENTER);
        errorPanel.setBackgroundColor(Color.WHITE);
        errorPanel.setPadding(32, 32, 32, 32);
        TextView label = new TextView(this);
        label.setGravity(Gravity.CENTER);
        label.setText(message);
        label.setTextSize(16);
        errorPanel.addView(label);
        Button retry = new Button(this);
        retry.setText("重试");
        retry.setOnClickListener(button -> {
            if (web == null) {
                recreate();
            } else {
                hideError();
                web.loadUrl(HOME);
            }
        });
        errorPanel.addView(retry);
        root.addView(errorPanel, new FrameLayout.LayoutParams(-1, -1));
    }

    private void hideError() {
        if (errorPanel == null) return;
        root.removeView(errorPanel);
        errorPanel = null;
    }

    @Override
    protected void onSaveInstanceState(Bundle state) {
        super.onSaveInstanceState(state);
        if (web != null) web.saveState(state);
    }

    @Override
    public void onBackPressed() {
        if (popup != null) {
            closePopup();
        } else if (web != null && web.canGoBack()) {
            web.goBack();
        } else {
            super.onBackPressed();
        }
    }

    @Override
    protected void onDestroy() {
        finishFileChoice(null);
        if (downloads != null) downloads.close();
        closePopup();
        if (web != null) {
            ViewGroup parent = (ViewGroup) web.getParent();
            if (parent != null) parent.removeView(web);
            web.destroy();
        }
        super.onDestroy();
    }
}

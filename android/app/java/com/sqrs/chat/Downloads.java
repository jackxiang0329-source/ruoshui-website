package com.sqrs.chat;

import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.net.Uri;
import android.os.Handler;
import android.os.Looper;
import android.util.Base64;
import android.webkit.URLUtil;
import android.webkit.WebMessage;
import android.webkit.WebMessagePort;
import android.webkit.WebView;
import java.io.BufferedOutputStream;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.util.UUID;
import org.json.JSONObject;

final class Downloads {
    private static final long IDLE_TIMEOUT_MS = 30_000;
    private final MainActivity activity;
    private final Handler handler = new Handler(Looper.getMainLooper());
    private final Runnable timeout = () -> fail("下载超时，请重试。");
    private final String script;
    private File temporary;
    private OutputStream output;
    private WebMessagePort channel;
    private String filename;
    private String type;
    private boolean awaitingDestination;

    Downloads(MainActivity activity) {
        this.activity = activity;
        try (InputStream input = activity.getAssets().open("transfer.js")) {
            ByteArrayOutputStream buffer = new ByteArrayOutputStream();
            copy(input, buffer);
            script = new String(buffer.toByteArray(), StandardCharsets.UTF_8).trim();
        } catch (IOException invalidApk) {
            throw new IllegalStateException(invalidApk);
        }
        File[] stale = activity.getCacheDir().listFiles((dir, name) -> name.startsWith("sqrs-export-"));
        if (stale != null) {
            long cutoff = System.currentTimeMillis() - 3_600_000;
            for (File file : stale) {
                if (file.lastModified() < cutoff) file.delete();
            }
        }
    }

    void begin(WebView view, String url, String disposition, String mime) {
        if (temporary != null) {
            activity.notice("请先完成当前下载。");
            return;
        }
        Uri source = Uri.parse(view.getUrl() == null ? "" : view.getUrl());
        Uri destination = Uri.parse(url);
        if ("blob".equals(destination.getScheme())) {
            destination = Uri.parse(destination.getSchemeSpecificPart());
        }
        if (!MainActivity.isSite(source) || !MainActivity.isSite(destination)) {
            return;
        }
        if ("/chat/api/tools/pdf-download".equals(destination.getPath())
            || "/chat-browser/api/tools/pdf-download".equals(destination.getPath())) {
            activity.notice("请选择「下载 PDF」或「本机下载 PDF」保存本次生成的文件。");
            return;
        }
        type = mime != null && mime.contains("/") ? mime.split(";")[0] : "application/octet-stream";
        filename = URLUtil.guessFileName(url, disposition, type);
        filename = filename.replaceAll("[/\\\\\\p{Cntrl}]", "_");
        if (filename.isEmpty() || filename.equals(".") || filename.equals("..")) filename = "下载文件";
        if (disposition == null && "application/pdf".equals(type)) filename = "三千弱水-题解.pdf";

        try {
            temporary = File.createTempFile("sqrs-export-", ".tmp", activity.getCacheDir());
            output = new BufferedOutputStream(new FileOutputStream(temporary));
            WebMessagePort[] endpoints = view.createWebMessageChannel();
            WebMessagePort local = endpoints[0];
            channel = local;
            local.setWebMessageCallback(new WebMessagePort.WebMessageCallback() {
                @Override
                public void onMessage(WebMessagePort port, WebMessage message) {
                    if (channel == port) receive(port, message.getData());
                }
            });
            String nonce = UUID.randomUUID().toString();
            resetTimer();
            view.evaluateJavascript(script + "(" + JSONObject.quote(url) + "," + JSONObject.quote(nonce) + ")",
                ready -> {
                    if (channel != local) return;
                    try {
                        if (!"true".equals(ready)) throw new IllegalStateException();
                        view.postWebMessage(new WebMessage(nonce, new WebMessagePort[] { endpoints[1] }),
                            MainActivity.ORIGIN);
                    } catch (RuntimeException unavailable) {
                        fail("无法读取下载文件，请重试。");
                    }
                });
        } catch (IOException | RuntimeException unavailable) {
            fail("无法准备下载文件，请重试。");
        }
    }

    private void receive(WebMessagePort port, String message) {
        if (message == null) {
            fail("下载中断，请重试。");
            return;
        }
        if (message.equals("done")) {
            pickDestination();
            return;
        }
        if (!message.startsWith("data:") || message.length() > 44_000) {
            fail("下载中断，请重试。");
            return;
        }
        try {
            output.write(Base64.decode(message.substring(5), Base64.DEFAULT));
            resetTimer();
            port.postMessage(new WebMessage("next"));
        } catch (IOException | RuntimeException unavailable) {
            fail("无法读取下载文件，请重试。");
        }
    }

    private void pickDestination() {
        try {
            output.close();
            output = null;
            closeChannel();
            Intent picker = new Intent(Intent.ACTION_CREATE_DOCUMENT)
                .addCategory(Intent.CATEGORY_OPENABLE)
                .setType(type)
                .putExtra(Intent.EXTRA_TITLE, filename);
            awaitingDestination = true;
            activity.startActivityForResult(picker, MainActivity.SAVE_FILE);
        } catch (IOException | ActivityNotFoundException unavailable) {
            fail("无法打开系统保存位置。");
        }
    }

    void destination(Uri destination) {
        if (!awaitingDestination) return;
        if (destination == null || !"content".equals(destination.getScheme())) {
            close();
            return;
        }
        File source = temporary;
        temporary = null;
        awaitingDestination = false;
        new Thread(() -> {
            boolean success = false;
            try (InputStream input = new FileInputStream(source);
                 OutputStream saved = activity.getContentResolver().openOutputStream(destination, "w")) {
                if (saved == null) throw new IOException("Missing document stream");
                copy(input, saved);
                saved.flush();
                success = true;
            } catch (IOException | RuntimeException unavailable) {
                success = false;
            } finally {
                source.delete();
            }
            String result = success ? "文件已保存。" : "文件保存失败，请重试。";
            handler.post(() -> activity.notice(result));
        }, "sqrs-save-file").start();
    }

    private void resetTimer() {
        handler.removeCallbacks(timeout);
        handler.postDelayed(timeout, IDLE_TIMEOUT_MS);
    }

    private void closeChannel() {
        handler.removeCallbacks(timeout);
        if (channel != null) {
            channel.close();
            channel = null;
        }
    }

    private void fail(String reason) {
        close();
        activity.notice(reason);
    }

    void close() {
        closeChannel();
        if (output != null) {
            try {
                output.close();
            } catch (IOException ignored) {
            }
            output = null;
        }
        if (temporary != null) {
            temporary.delete();
            temporary = null;
        }
        awaitingDestination = false;
    }

    private static void copy(InputStream source, OutputStream target) throws IOException {
        byte[] bytes = new byte[64 * 1024];
        for (int count; (count = source.read(bytes)) != -1;) {
            target.write(bytes, 0, count);
        }
    }
}

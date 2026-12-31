package com.lifegame.app.updater;

import android.content.ActivityNotFoundException;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.content.pm.Signature;
import android.content.pm.SigningInfo;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;

import androidx.core.content.FileProvider;
import androidx.activity.result.ActivityResult;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.io.BufferedInputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.Locale;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

@CapacitorPlugin(name = "LifeGameUpdater")
public class LifeGameUpdaterPlugin extends Plugin {

    private final ExecutorService downloadExecutor = Executors.newSingleThreadExecutor();
    private volatile boolean downloadCancelled = false;
    private volatile HttpURLConnection activeConnection = null;
    private volatile File downloadedFile = null;

    @Override
    public void load() {
        super.load();
        downloadedFile = findExistingApk();
    }

    private static boolean isAllowedHost(String host) {
        if (host == null) return false;
        String h = host.toLowerCase(Locale.US);
        return h.equals("github.com") || h.endsWith(".github.com") || h.endsWith(".githubusercontent.com");
    }

    private static void assertAllowedUrl(String urlString) throws Exception {
        if (urlString == null || urlString.trim().isEmpty()) {
            throw new IllegalArgumentException("下载地址为空");
        }
        URL url = new URL(urlString);
        if (!"https".equalsIgnoreCase(url.getProtocol())) {
            throw new IllegalArgumentException("只允许 HTTPS 下载地址");
        }
        int port = url.getPort();
        if (port != -1 && port != 443) {
            throw new IllegalArgumentException("不允许非标准 HTTPS 端口");
        }
        if (!isAllowedHost(url.getHost())) {
            throw new IllegalArgumentException("下载域名不在白名单内: " + url.getHost());
        }
    }

    private static String sha256Hex(byte[] bytes) {
        try {
            MessageDigest md = MessageDigest.getInstance("SHA-256");
            byte[] digest = md.digest(bytes);
            StringBuilder sb = new StringBuilder(digest.length * 2);
            for (byte b : digest) {
                sb.append(String.format(Locale.US, "%02x", b));
            }
            return sb.toString();
        } catch (NoSuchAlgorithmException e) {
            return "";
        }
    }

    private boolean canRequestInstalls() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return true;
        return getContext().getPackageManager().canRequestPackageInstalls();
    }

    private String currentSignatureSha256() {
        try {
            PackageManager pm = getContext().getPackageManager();
            PackageInfo info;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                info = pm.getPackageInfo(getContext().getPackageName(), PackageManager.GET_SIGNING_CERTIFICATES);
                SigningInfo signingInfo = info.signingInfo;
                if (signingInfo == null) return "";
                Signature[] signatures = signingInfo.getApkContentsSigners();
                if (signatures == null || signatures.length == 0) return "";
                return sha256Hex(signatures[0].toByteArray());
            } else {
                info = pm.getPackageInfo(getContext().getPackageName(), PackageManager.GET_SIGNATURES);
                Signature[] signatures = info.signatures;
                if (signatures == null || signatures.length == 0) return "";
                return sha256Hex(signatures[0].toByteArray());
            }
        } catch (Exception e) {
            return "";
        }
    }

    @PluginMethod
    public void getInfo(PluginCall call) {
        try {
            PackageInfo info = getContext().getPackageManager().getPackageInfo(getContext().getPackageName(), 0);
            long versionCode;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                versionCode = info.getLongVersionCode();
            } else {
                versionCode = info.versionCode;
            }
            JSObject result = new JSObject();
            result.put("versionCode", (int) versionCode);
            result.put("versionName", info.versionName != null ? info.versionName : "1.0.0");
            result.put("packageName", getContext().getPackageName());
            result.put("signatureSha256", currentSignatureSha256());
            result.put("canRequestPackageInstalls", canRequestInstalls());
            result.put("downloadedReady", downloadedFile != null && downloadedFile.exists() && downloadedFile.length() > 0);
            call.resolve(result);
        } catch (Exception e) {
            call.reject("读取版本信息失败: " + e.getMessage(), e);
        }
    }

    private static String hashFile(File file) throws IOException {
        try {
            MessageDigest md = MessageDigest.getInstance("SHA-256");
            try (InputStream in = new BufferedInputStream(new FileInputStream(file))) {
                byte[] buf = new byte[65536];
                int n;
                while ((n = in.read(buf)) != -1) {
                    md.update(buf, 0, n);
                }
            }
            byte[] digest = md.digest();
            StringBuilder sb = new StringBuilder(digest.length * 2);
            for (byte b : digest) sb.append(String.format(Locale.US, "%02x", b));
            return sb.toString();
        } catch (NoSuchAlgorithmException e) {
            throw new IOException("SHA-256 不可用", e);
        }
    }

    @PluginMethod
    public void openInstallPermissionSettings(PluginCall call) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) {
            JSObject result = new JSObject();
            result.put("allowed", true);
            call.resolve(result);
            return;
        }
        Intent intent = new Intent(
            Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
            Uri.parse("package:" + getContext().getPackageName())
        );
        startActivityForResult(call, intent, "handleInstallPermissionResult");
    }

    @ActivityCallback
    private void handleInstallPermissionResult(PluginCall call, ActivityResult result) {
        JSObject payload = new JSObject();
        payload.put("allowed", canRequestInstalls());
        call.resolve(payload);
    }

    private File updatesDir() {
        Context ctx = getContext();
        File base = ctx.getExternalCacheDir();
        if (base == null) base = ctx.getCacheDir();
        File dir = new File(base, "updates");
        if (!dir.exists()) dir.mkdirs();
        return dir;
    }

    private File findExistingApk() {
        try {
            File dir = updatesDir();
            File f = new File(dir, "lifegame-update.apk");
            return f.exists() ? f : null;
        } catch (Exception e) {
            return null;
        }
    }

    @PluginMethod
    public void downloadApk(PluginCall call) {
        final String urlString = call.getString("url");
        final String expectedSha256 = call.getString("expectedSha256");
        final Long expectedSizeObj = call.getLong("expectedSize");
        final long expectedSize = expectedSizeObj != null ? expectedSizeObj : 0L;

        if (expectedSha256 == null || !expectedSha256.matches("(?i)[0-9a-f]{64}")) {
            call.reject("缺少有效的 SHA-256 校验值", "INVALID_HASH");
            return;
        }
        try {
            assertAllowedUrl(urlString);
        } catch (Exception e) {
            call.reject(e.getMessage(), "URL_NOT_ALLOWED");
            return;
        }

        downloadCancelled = false;
        call.setKeepAlive(true);
        downloadExecutor.execute(() -> {
            try {
                File dir = updatesDir();
                File partFile = new File(dir, "lifegame-update.apk.part");
                File targetFile = new File(dir, "lifegame-update.apk");

                HttpURLConnection connection = null;
                String currentUrl = urlString;
                long existingBytes = partFile.exists() ? partFile.length() : 0L;
                int redirectCount = 0;
                while (true) {
                    assertAllowedUrl(currentUrl);
                    URL url = new URL(currentUrl);
                    connection = (HttpURLConnection) url.openConnection();
                    connection.setConnectTimeout(20000);
                    connection.setReadTimeout(30000);
                    connection.setInstanceFollowRedirects(false);
                    connection.setRequestProperty("Accept", "application/vnd.android.package-archive, application/octet-stream;q=0.9, */*;q=0.8");
                    connection.setRequestProperty("User-Agent", "LifeGame-Android-Updater");
                    if (existingBytes > 0) {
                        connection.setRequestProperty("Range", "bytes=" + existingBytes + "-");
                    }
                    activeConnection = connection;
                    int code = connection.getResponseCode();
                    if (code >= 300 && code < 400) {
                        String location = connection.getHeaderField("Location");
                        connection.disconnect();
                        if (location == null) throw new IOException("下载重定向缺少 Location");
                        currentUrl = new URL(url, location).toString();
                        if (++redirectCount > 10) throw new IOException("下载重定向次数过多");
                        continue;
                    }
                    if (existingBytes > 0 && code == 200) {
                        existingBytes = 0L;
                    } else if (code != 200 && code != 206) {
                        throw new IOException("下载失败，HTTP 状态码 " + code);
                    }
                    break;
                }

                long contentLength = connection.getContentLengthLong();
                long totalBytes = contentLength > 0 ? existingBytes + contentLength : expectedSize;
                long downloaded = existingBytes;
                long lastNotify = 0L;

                try (InputStream raw = new BufferedInputStream(connection.getInputStream());
                     FileOutputStream out = new FileOutputStream(partFile, existingBytes > 0)) {
                    byte[] buffer = new byte[65536];
                    int read;
                    while ((read = raw.read(buffer)) != -1) {
                        if (downloadCancelled) {
                            out.flush();
                            JSObject cancelledData = new JSObject();
                            cancelledData.put("cancelled", true);
                            call.resolve(cancelledData);
                            return;
                        }
                        out.write(buffer, 0, read);
                        downloaded += read;
                        long now = System.currentTimeMillis();
                        if (now - lastNotify >= 250 || (totalBytes > 0 && downloaded >= totalBytes)) {
                            JSObject progress = new JSObject();
                            progress.put("downloadedBytes", downloaded);
                            progress.put("totalBytes", totalBytes);
                            progress.put("percent", totalBytes > 0 ? Math.min(100, (downloaded * 100.0) / totalBytes) : 0);
                            notifyListeners("downloadProgress", progress);
                            lastNotify = now;
                        }
                    }
                    out.flush();
                } finally {
                    connection.disconnect();
                    activeConnection = null;
                }

                String actualHash = hashFile(partFile);
                if (!actualHash.equalsIgnoreCase(expectedSha256)) {
                    partFile.delete();
                    call.reject("安装包 SHA-256 校验失败，文件已删除", "SHA256_MISMATCH");
                    return;
                }
                if (expectedSize > 0 && partFile.length() != expectedSize) {
                    partFile.delete();
                    call.reject("安装包大小与更新清单不一致，文件已删除", "SIZE_MISMATCH");
                    return;
                }

                if (targetFile.exists() && !targetFile.delete()) {
                    // continue, rename may still overwrite or fallback below
                }
                if (!partFile.renameTo(targetFile)) {
                    throw new IOException("无法保存安装包文件");
                }
                downloadedFile = targetFile;

                JSObject result = new JSObject();
                result.put("cancelled", false);
                result.put("sha256", actualHash.toLowerCase(Locale.US));
                result.put("size", targetFile.length());
                call.resolve(result);
            } catch (Exception e) {
                if (downloadCancelled) {
                    JSObject cancelledData = new JSObject();
                    cancelledData.put("cancelled", true);
                    call.resolve(cancelledData);
                } else {
                    call.reject("下载更新包失败: " + e.getMessage(), "DOWNLOAD_FAILED", e);
                }
            } finally {
                activeConnection = null;
            }
        });
    }

    @PluginMethod
    public void cancelDownload(PluginCall call) {
        downloadCancelled = true;
        HttpURLConnection conn = activeConnection;
        if (conn != null) {
            try {
                conn.disconnect();
            } catch (Exception ignored) {
            }
        }
        call.resolve();
    }

    private Signature[] getArchiveSignatures(String apkPath) {
        try {
            PackageManager pm = getContext().getPackageManager();
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                PackageInfo info = pm.getPackageArchiveInfo(apkPath, PackageManager.GET_SIGNING_CERTIFICATES);
                if (info != null && info.signingInfo != null) {
                    return info.signingInfo.getApkContentsSigners();
                }
                return null;
            } else {
                PackageInfo info = pm.getPackageArchiveInfo(apkPath, PackageManager.GET_SIGNATURES);
                return info != null ? info.signatures : null;
            }
        } catch (Exception e) {
            return null;
        }
    }

    @PluginMethod
    public void installApk(PluginCall call) {
        if (!canRequestInstalls()) {
            call.reject("尚未开启“允许安装未知应用”权限", "INSTALL_PERMISSION_REQUIRED");
            return;
        }
        File file = downloadedFile != null && downloadedFile.exists() ? downloadedFile : findExistingApk();
        if (file == null || !file.exists()) {
            call.reject("安装包不存在，请重新下载", "APK_NOT_FOUND");
            return;
        }
        try {
            PackageManager pm = getContext().getPackageManager();
            PackageInfo archive = pm.getPackageArchiveInfo(file.getAbsolutePath(), 0);
            if (archive == null || !getContext().getPackageName().equals(archive.packageName)) {
                file.delete();
                call.reject("安装包包名与当前应用不一致，已阻止安装", "PACKAGE_MISMATCH");
                return;
            }
            Signature[] apkSigs = getArchiveSignatures(file.getAbsolutePath());
            String expectedSig = currentSignatureSha256();
            if (apkSigs == null || apkSigs.length == 0 || expectedSig.isEmpty()
                || !sha256Hex(apkSigs[0].toByteArray()).equalsIgnoreCase(expectedSig)) {
                call.reject("安装包签名与当前应用不一致，请确认来源", "SIGNATURE_MISMATCH");
                return;
            }
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                long currentCode = pm.getPackageInfo(getContext().getPackageName(), 0).getLongVersionCode();
                if (archive.getLongVersionCode() < currentCode) {
                    call.reject("安装包版本低于当前版本，无法覆盖安装", "VERSION_NOT_INCREASED");
                    return;
                }
            }

            Uri apkUri = FileProvider.getUriForFile(
                getContext(),
                getContext().getPackageName() + ".fileprovider",
                file
            );
            Intent intent = new Intent(Intent.ACTION_VIEW);
            intent.setDataAndType(apkUri, "application/vnd.android.package-archive");
            intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(intent);
            JSObject result = new JSObject();
            result.put("launched", true);
            call.resolve(result);
        } catch (ActivityNotFoundException e) {
            call.reject("未找到系统安装器，请检查系统设置", "INSTALLER_NOT_FOUND", e);
        } catch (Exception e) {
            call.reject("调起安装器失败: " + e.getMessage(), "INSTALL_FAILED", e);
        }
    }

    @Override
    protected void handleOnDestroy() {
        downloadCancelled = true;
        downloadExecutor.shutdownNow();
        super.handleOnDestroy();
    }
}

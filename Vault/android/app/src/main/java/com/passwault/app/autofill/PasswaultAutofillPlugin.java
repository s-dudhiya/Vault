package com.passwault.app.autofill;

import android.content.Intent;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import android.view.autofill.AutofillManager;

import androidx.activity.result.ActivityResult;
import androidx.core.content.FileProvider;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;

import org.json.JSONArray;

import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

@CapacitorPlugin(name = "PasswaultAutofill")
public class PasswaultAutofillPlugin extends Plugin {

    private final ExecutorService downloadExecutor = Executors.newSingleThreadExecutor();
    private String pendingUpdateUrl;

    @PluginMethod
    public void getBiometricStatus(PluginCall call) {
        JSObject result = new JSObject();
        result.put("available", BiometricVaultHelper.isAvailable(getContext()));
        result.put("enrolled", BiometricVaultHelper.isEnrolled(getContext()));
        call.resolve(result);
    }

    @PluginMethod
    public void enrollBiometricUnlock(PluginCall call) {
        String masterPassword = call.getString("masterPassword", "");
        if (masterPassword == null || masterPassword.isEmpty()) {
            call.reject("Master password is required.");
            return;
        }
        if (getActivity() == null) {
            call.reject("Activity unavailable.");
            return;
        }
        BiometricVaultHelper.enroll(getActivity(), masterPassword, new BiometricVaultHelper.BiometricCallback() {
            @Override
            public void onSuccess(String ignored) {
                JSObject result = new JSObject();
                result.put("available", true);
                result.put("enrolled", true);
                call.resolve(result);
            }

            @Override
            public void onError(String message) {
                call.reject(message);
            }
        });
    }

    @PluginMethod
    public void authenticateBiometricUnlock(PluginCall call) {
        if (getActivity() == null) {
            call.reject("Activity unavailable.");
            return;
        }
        BiometricVaultHelper.authenticateAndUnlock(getActivity(), new BiometricVaultHelper.BiometricCallback() {
            @Override
            public void onSuccess(String masterPassword) {
                JSObject result = new JSObject();
                result.put("masterPassword", masterPassword);
                call.resolve(result);
            }

            @Override
            public void onError(String message) {
                call.reject(message);
            }
        });
    }

    @PluginMethod
    public void disableBiometricUnlock(PluginCall call) {
        BiometricVaultHelper.clear(getContext());
        JSObject result = new JSObject();
        result.put("available", BiometricVaultHelper.isAvailable(getContext()));
        result.put("enrolled", false);
        call.resolve(result);
    }

    @PluginMethod
    public void getAppVersion(PluginCall call) {
        try {
            PackageManager pm = getContext().getPackageManager();
            PackageInfo info = pm.getPackageInfo(getContext().getPackageName(), 0);
            long code = Build.VERSION.SDK_INT >= Build.VERSION_CODES.P
                ? info.getLongVersionCode()
                : info.versionCode;
            JSObject result = new JSObject();
            result.put("versionName", info.versionName != null ? info.versionName : "1.0.0");
            result.put("versionCode", code);
            call.resolve(result);
        } catch (Exception e) {
            call.reject("Unable to read app version.");
        }
    }

    @PluginMethod
    public void downloadAndInstallUpdate(PluginCall call) {
        String apkUrl = call.getString("url", "");
        if (apkUrl == null || !apkUrl.startsWith("https://")) {
            call.reject("Invalid update URL.");
            return;
        }

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
            && !getContext().getPackageManager().canRequestPackageInstalls()) {
            if (getActivity() == null) {
                call.reject("Activity unavailable.");
                return;
            }
            pendingUpdateUrl = apkUrl;
            Intent intent = new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES);
            intent.setData(Uri.parse("package:" + getContext().getPackageName()));
            startActivityForResult(call, intent, "handleInstallPermissionResult");
            return;
        }

        startApkDownloadAndInstall(call, apkUrl);
    }

    @ActivityCallback
    private void handleInstallPermissionResult(PluginCall call, ActivityResult result) {
        if (call == null) return;
        String url = pendingUpdateUrl;
        pendingUpdateUrl = null;

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
            && !getContext().getPackageManager().canRequestPackageInstalls()) {
            call.reject("Please allow 'Install unknown apps' for Passwault to install this update.");
            return;
        }

        if (url == null || url.isEmpty()) {
            call.reject("Missing update URL.");
            return;
        }

        startApkDownloadAndInstall(call, url);
    }

    private void startApkDownloadAndInstall(PluginCall call, String apkUrl) {
        downloadExecutor.execute(() -> {
            HttpURLConnection connection = null;
            try {
                URL currentUrl = new URL(apkUrl);
                int redirects = 0;
                while (redirects < 5) {
                    connection = (HttpURLConnection) currentUrl.openConnection();
                    connection.setInstanceFollowRedirects(false);
                    connection.setConnectTimeout(15000);
                    connection.setReadTimeout(60000);
                    connection.setRequestProperty("User-Agent", "Passwault-Android");
                    int status = connection.getResponseCode();
                    if (status == HttpURLConnection.HTTP_MOVED_TEMP
                        || status == HttpURLConnection.HTTP_MOVED_PERM
                        || status == 307
                        || status == 308) {
                        String next = connection.getHeaderField("Location");
                        connection.disconnect();
                        if (next == null || next.isEmpty()) {
                            throw new IllegalStateException("Empty redirect location.");
                        }
                        currentUrl = new URL(next);
                        redirects++;
                    } else {
                        break;
                    }
                }

                if (connection == null || connection.getResponseCode() >= 400) {
                    throw new IllegalStateException("Failed to download update APK.");
                }

                long totalBytes = connection.getContentLengthLong();
                File apkFile = new File(getContext().getCacheDir(), "passwault-update.apk");
                if (apkFile.exists()) {
                    //noinspection ResultOfMethodCallIgnored
                    apkFile.delete();
                }

                try (InputStream in = connection.getInputStream();
                     FileOutputStream out = new FileOutputStream(apkFile)) {
                    byte[] buffer = new byte[16384];
                    long downloaded = 0;
                    int lastPercent = -1;
                    int read;
                    while ((read = in.read(buffer)) != -1) {
                        out.write(buffer, 0, read);
                        downloaded += read;
                        if (totalBytes > 0) {
                            int percent = (int) Math.min(100, (downloaded * 100L) / totalBytes);
                            if (percent != lastPercent) {
                                lastPercent = percent;
                                JSObject progress = new JSObject();
                                progress.put("progress", percent);
                                notifyListeners("updateProgress", progress);
                            }
                        }
                    }
                    out.flush();
                }

                Uri apkUri = FileProvider.getUriForFile(
                    getContext(),
                    getContext().getPackageName() + ".fileprovider",
                    apkFile
                );

                Intent installIntent = new Intent(Intent.ACTION_VIEW);
                installIntent.setDataAndType(apkUri, "application/vnd.android.package-archive");
                installIntent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                installIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                getContext().startActivity(installIntent);

                call.resolve();
            } catch (Exception e) {
                call.reject(e.getMessage() != null ? e.getMessage() : "Update download failed.");
            } finally {
                if (connection != null) {
                    connection.disconnect();
                }
            }
        });
    }

    @PluginMethod
    public void getStatus(PluginCall call) {
        call.resolve(buildStatusResult());
    }

    @PluginMethod
    public void requestEnableAutofill(PluginCall call) {
        AutofillManager manager = getContext().getSystemService(AutofillManager.class);
        if (manager == null || !manager.isAutofillSupported()) {
            call.reject("Android Autofill is not supported on this device.");
            return;
        }

        if (getActivity() == null) {
            call.reject("Activity unavailable to open Autofill settings.");
            return;
        }

        Intent intent = new Intent(Settings.ACTION_REQUEST_SET_AUTOFILL_SERVICE);
        intent.setData(Uri.parse("package:" + getContext().getPackageName()));
        startActivityForResult(call, intent, "handleAutofillResult");
    }

    @ActivityCallback
    private void handleAutofillResult(PluginCall call, ActivityResult result) {
        if (call == null) return;
        call.resolve(buildStatusResult());
    }

    private JSObject buildStatusResult() {
        AutofillManager manager = getContext().getSystemService(AutofillManager.class);
        boolean supported = manager != null && manager.isAutofillSupported();
        boolean enabled = manager != null && manager.hasEnabledAutofillServices();

        JSObject result = new JSObject();
        result.put("supported", supported);
        result.put("enabled", enabled);
        return result;
    }

    @PluginMethod
    public void syncVault(PluginCall call) {
        JSArray credentials = call.getArray("credentials", new JSArray());
        AutofillVaultStore.syncCredentials(getContext(), credentials);
        call.resolve();
    }

    @PluginMethod
    public void clearVault(PluginCall call) {
        AutofillVaultStore.clearCredentials(getContext());
        call.resolve();
    }

    @PluginMethod
    public void consumePendingSaves(PluginCall call) {
        JSONArray pending = AutofillVaultStore.consumePendingSaves(getContext());
        JSObject result = new JSObject();
        try {
            result.put("items", new JSArray(pending.toString()));
        } catch (Exception e) {
            result.put("items", new JSArray());
        }
        call.resolve(result);
    }
}

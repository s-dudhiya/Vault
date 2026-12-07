package com.passwault.app.autofill;

import android.content.Intent;
import android.net.Uri;
import android.provider.Settings;
import android.view.autofill.AutofillManager;

import androidx.activity.result.ActivityResult;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;

import org.json.JSONArray;

@CapacitorPlugin(name = "PasswaultAutofill")
public class PasswaultAutofillPlugin extends Plugin {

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

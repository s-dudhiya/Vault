package com.passwault.app.autofill;

import android.content.Intent;
import android.net.Uri;
import android.provider.Settings;
import android.view.autofill.AutofillManager;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import org.json.JSONArray;

@CapacitorPlugin(name = "PasswaultAutofill")
public class PasswaultAutofillPlugin extends Plugin {

    @PluginMethod
    public void getStatus(PluginCall call) {
        AutofillManager manager = getContext().getSystemService(AutofillManager.class);
        boolean supported = manager != null && manager.isAutofillSupported();
        boolean enabled = manager != null && manager.hasEnabledAutofillServices();

        JSObject result = new JSObject();
        result.put("supported", supported);
        result.put("enabled", enabled);
        call.resolve(result);
    }

    @PluginMethod
    public void requestEnableAutofill(PluginCall call) {
        AutofillManager manager = getContext().getSystemService(AutofillManager.class);
        if (manager == null || !manager.isAutofillSupported()) {
            call.reject("Android Autofill is not supported on this device.");
            return;
        }

        Intent intent = new Intent(Settings.ACTION_REQUEST_SET_AUTOFILL_SERVICE);
        intent.setData(Uri.parse("package:" + getContext().getPackageName()));
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        getContext().startActivity(intent);
        call.resolve();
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
            result.put("items", JSArray.from(pending.toString()));
        } catch (Exception e) {
            result.put("items", new JSArray());
        }
        call.resolve(result);
    }
}

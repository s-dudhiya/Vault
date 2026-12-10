package com.passwault.app.autofill;

import android.app.assist.AssistStructure;
import android.os.CancellationSignal;
import android.service.autofill.AutofillService;
import android.service.autofill.Dataset;
import android.service.autofill.FillCallback;
import android.service.autofill.FillContext;
import android.service.autofill.FillRequest;
import android.service.autofill.FillResponse;
import android.service.autofill.SaveCallback;
import android.service.autofill.SaveInfo;
import android.service.autofill.SaveRequest;
import android.text.InputType;
import android.util.Pair;
import android.view.View;
import android.view.ViewStructure;
import android.view.autofill.AutofillId;
import android.view.autofill.AutofillValue;
import android.widget.RemoteViews;

import com.passwault.app.R;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

/**
 * Android system AutofillService that detects username/email and password fields
 * across browsers and native apps, fills matching credentials, and captures new logins.
 */
public class PasswaultAutofillService extends AutofillService {

    private static final class ParsedFields {
        AutofillId usernameId;
        AutofillId lastTextInputId;
        AutofillId passwordId;
        String usernameValue;
        String lastTextValue;
        String passwordValue;
        String webDomain;
        String packageName;
    }

    @Override
    public void onFillRequest(
        FillRequest request,
        CancellationSignal cancellationSignal,
        FillCallback callback
    ) {
        List<FillContext> contexts = request.getFillContexts();
        if (contexts == null || contexts.isEmpty()) {
            callback.onSuccess(null);
            return;
        }

        AssistStructure structure = contexts.get(contexts.size() - 1).getStructure();
        ParsedFields parsed = parseStructure(structure);

        if (parsed.usernameId == null && parsed.passwordId == null) {
            callback.onSuccess(null);
            return;
        }

        List<AutofillVaultStore.CachedCredential> allCreds = AutofillVaultStore.getCredentials(this);
        List<AutofillVaultStore.CachedCredential> matched = filterMatchingCredentials(
            allCreds,
            parsed.webDomain,
            parsed.packageName
        );

        FillResponse.Builder responseBuilder = new FillResponse.Builder();
        boolean hasDatasets = false;

        for (AutofillVaultStore.CachedCredential cred : matched) {
            Dataset.Builder datasetBuilder = new Dataset.Builder();
            RemoteViews presentation = buildPresentation(cred.platformName, cred.username);
            boolean hasField = false;

            if (parsed.usernameId != null && !cred.username.isEmpty()) {
                datasetBuilder.setValue(
                    parsed.usernameId,
                    AutofillValue.forText(cred.username),
                    presentation
                );
                hasField = true;
            }
            if (parsed.passwordId != null && !cred.password.isEmpty()) {
                datasetBuilder.setValue(
                    parsed.passwordId,
                    AutofillValue.forText(cred.password),
                    presentation
                );
                hasField = true;
            }

            if (hasField) {
                responseBuilder.addDataset(datasetBuilder.build());
                hasDatasets = true;
            }
        }

        if (parsed.passwordId != null) {
            int saveType = SaveInfo.SAVE_DATA_TYPE_PASSWORD;
            if (parsed.usernameId != null) {
                saveType |= SaveInfo.SAVE_DATA_TYPE_USERNAME;
            }
            SaveInfo.Builder saveBuilder = new SaveInfo.Builder(
                saveType,
                new AutofillId[] { parsed.passwordId }
            ).setFlags(SaveInfo.FLAG_SAVE_ON_ALL_VIEWS_INVISIBLE);

            if (parsed.usernameId != null) {
                saveBuilder.setOptionalIds(new AutofillId[] { parsed.usernameId });
            }

            responseBuilder.setSaveInfo(saveBuilder.build());
        }

        if (!hasDatasets && parsed.passwordId == null) {
            callback.onSuccess(null);
            return;
        }

        callback.onSuccess(responseBuilder.build());
    }

    @Override
    public void onSaveRequest(SaveRequest request, SaveCallback callback) {
        List<FillContext> contexts = request.getFillContexts();
        if (contexts == null || contexts.isEmpty()) {
            callback.onSuccess();
            return;
        }

        String bestDomain = null;
        String bestPackage = null;
        String bestUsername = null;
        String bestPassword = null;

        for (FillContext context : contexts) {
            ParsedFields parsed = parseStructure(context.getStructure());
            if (parsed.webDomain != null && !parsed.webDomain.isEmpty()) {
                bestDomain = parsed.webDomain;
            }
            if (parsed.packageName != null && !parsed.packageName.isEmpty()) {
                bestPackage = parsed.packageName;
            }
            if (parsed.usernameValue != null && !parsed.usernameValue.isEmpty()) {
                bestUsername = parsed.usernameValue;
            }
            if (parsed.passwordValue != null && !parsed.passwordValue.isEmpty()) {
                bestPassword = parsed.passwordValue;
            }
        }

        if (bestPassword != null && !bestPassword.isEmpty()) {
            String domain = bestDomain != null && !bestDomain.isEmpty()
                ? bestDomain
                : bestPackage;
            String platform = derivePlatformName(domain);
            String websiteUrl = bestDomain != null && !bestDomain.isEmpty()
                ? "https://" + bestDomain
                : "";
            String username = bestUsername != null ? bestUsername : "";

            AutofillVaultStore.addPendingSave(
                this,
                platform,
                username,
                bestPassword,
                websiteUrl
            );
        }

        callback.onSuccess();
    }

    private RemoteViews buildPresentation(String platformName, String username) {
        RemoteViews views = new RemoteViews(getPackageName(), R.layout.autofill_item);
        views.setTextViewText(R.id.autofill_platform, platformName);
        views.setTextViewText(R.id.autofill_username, username);
        return views;
    }

    private List<AutofillVaultStore.CachedCredential> filterMatchingCredentials(
        List<AutofillVaultStore.CachedCredential> all,
        String webDomain,
        String packageName
    ) {
        if (all.isEmpty()) return all;

        List<AutofillVaultStore.CachedCredential> exact = new ArrayList<>();
        String domainLower = webDomain != null ? webDomain.toLowerCase(Locale.US) : "";
        String pkgLower = packageName != null ? packageName.toLowerCase(Locale.US) : "";

        for (AutofillVaultStore.CachedCredential cred : all) {
            String urlLower = cred.websiteUrl.toLowerCase(Locale.US);
            String platformLower = cred.platformName.toLowerCase(Locale.US);
            if (!domainLower.isEmpty() && (urlLower.contains(domainLower) || domainLower.contains(platformLower))) {
                exact.add(cred);
            } else if (!pkgLower.isEmpty() && !platformLower.isEmpty() && pkgLower.contains(platformLower)) {
                exact.add(cred);
            }
        }

        return exact.isEmpty() ? all : exact;
    }

    private String derivePlatformName(String raw) {
        if (raw == null || raw.isEmpty()) return "Saved Login";
        String cleaned = raw.replaceFirst("^www\\.", "");
        String[] parts = cleaned.split("\\.");
        if (parts.length >= 2) {
            String core = parts[parts.length - 2];
            if (!core.isEmpty()) {
                return Character.toUpperCase(core.charAt(0)) + core.substring(1);
            }
        }
        return cleaned;
    }

    private ParsedFields parseStructure(AssistStructure structure) {
        ParsedFields parsed = new ParsedFields();
        if (structure.getActivityComponent() != null) {
            parsed.packageName = structure.getActivityComponent().getPackageName();
        }
        int windowCount = structure.getWindowNodeCount();
        for (int i = 0; i < windowCount; i++) {
            AssistStructure.WindowNode windowNode = structure.getWindowNodeAt(i);
            traverseNode(windowNode.getRootViewNode(), parsed);
        }
        if (parsed.usernameId == null && parsed.passwordId != null && parsed.lastTextInputId != null) {
            parsed.usernameId = parsed.lastTextInputId;
            parsed.usernameValue = parsed.lastTextValue;
        }
        return parsed;
    }

    private void traverseNode(AssistStructure.ViewNode node, ParsedFields parsed) {
        if (node == null) return;

        if ((parsed.webDomain == null || parsed.webDomain.isEmpty())
            && node.getWebDomain() != null
            && !node.getWebDomain().isEmpty()) {
            parsed.webDomain = node.getWebDomain();
        }

        AutofillId autofillId = node.getAutofillId();
        boolean isHtmlInput = node.getHtmlInfo() != null
            && "input".equalsIgnoreCase(node.getHtmlInfo().getTag());
        if (autofillId != null && (node.getAutofillType() == View.AUTOFILL_TYPE_TEXT || isHtmlInput)) {
            String textVal = node.getAutofillValue() != null && node.getAutofillValue().isText()
                ? node.getAutofillValue().getTextValue().toString()
                : null;

            if (isPasswordNode(node)) {
                parsed.passwordId = autofillId;
                parsed.passwordValue = textVal;
            } else if (isUsernameNode(node)) {
                parsed.usernameId = autofillId;
                parsed.usernameValue = textVal;
            } else if (parsed.passwordId == null && isEditableTextField(node)) {
                parsed.lastTextInputId = autofillId;
                parsed.lastTextValue = textVal;
            }
        }

        int childCount = node.getChildCount();
        for (int i = 0; i < childCount; i++) {
            traverseNode(node.getChildAt(i), parsed);
        }
    }

    private boolean isPasswordNode(AssistStructure.ViewNode node) {
        String[] hints = node.getAutofillHints();
        if (hints != null) {
            for (String hint : hints) {
                if (View.AUTOFILL_HINT_PASSWORD.equalsIgnoreCase(hint)) {
                    return true;
                }
            }
        }
        ViewStructure.HtmlInfo htmlInfo = node.getHtmlInfo();
        if (htmlInfo != null && htmlInfo.getAttributes() != null) {
            for (Pair<String, String> attr : htmlInfo.getAttributes()) {
                String key = attr.first != null ? attr.first.toLowerCase(Locale.US) : "";
                String val = attr.second != null ? attr.second.toLowerCase(Locale.US) : "";
                if ("type".equals(key) && "password".equals(val)) {
                    return true;
                }
                if ("autocomplete".equals(key)
                    && (val.contains("current-password") || val.contains("new-password"))) {
                    return true;
                }
            }
        }
        int inputType = node.getInputType();
        int variation = inputType & InputType.TYPE_MASK_VARIATION;
        if ((inputType & InputType.TYPE_MASK_CLASS) == InputType.TYPE_CLASS_TEXT) {
            if (variation == InputType.TYPE_TEXT_VARIATION_PASSWORD
                || variation == InputType.TYPE_TEXT_VARIATION_WEB_PASSWORD
                || variation == InputType.TYPE_TEXT_VARIATION_VISIBLE_PASSWORD) {
                return true;
            }
        }
        String idEntry = node.getIdEntry() != null ? node.getIdEntry().toLowerCase(Locale.US) : "";
        String hint = node.getHint() != null ? node.getHint().toLowerCase(Locale.US) : "";
        return idEntry.contains("password") || hint.contains("password");
    }

    private boolean isUsernameNode(AssistStructure.ViewNode node) {
        String[] hints = node.getAutofillHints();
        if (hints != null) {
            for (String hint : hints) {
                if (View.AUTOFILL_HINT_USERNAME.equalsIgnoreCase(hint)
                    || View.AUTOFILL_HINT_EMAIL_ADDRESS.equalsIgnoreCase(hint)) {
                    return true;
                }
            }
        }
        ViewStructure.HtmlInfo htmlInfo = node.getHtmlInfo();
        if (htmlInfo != null && htmlInfo.getAttributes() != null) {
            for (Pair<String, String> attr : htmlInfo.getAttributes()) {
                String key = attr.first != null ? attr.first.toLowerCase(Locale.US) : "";
                String val = attr.second != null ? attr.second.toLowerCase(Locale.US) : "";
                if ("type".equals(key) && "email".equals(val)) {
                    return true;
                }
                if ("autocomplete".equals(key)
                    && (val.contains("username") || val.contains("email"))) {
                    return true;
                }
                if (("name".equals(key) || "id".equals(key) || "placeholder".equals(key) || "aria-label".equals(key))
                    && (val.contains("email") || val.contains("user") || val.contains("login") || val.contains("account"))) {
                    return true;
                }
            }
        }
        int inputType = node.getInputType();
        int variation = inputType & InputType.TYPE_MASK_VARIATION;
        if ((inputType & InputType.TYPE_MASK_CLASS) == InputType.TYPE_CLASS_TEXT) {
            if (variation == InputType.TYPE_TEXT_VARIATION_EMAIL_ADDRESS
                || variation == InputType.TYPE_TEXT_VARIATION_WEB_EMAIL_ADDRESS) {
                return true;
            }
        }
        String idEntry = node.getIdEntry() != null ? node.getIdEntry().toLowerCase(Locale.US) : "";
        String hint = node.getHint() != null ? node.getHint().toLowerCase(Locale.US) : "";
        String desc = node.getContentDescription() != null ? node.getContentDescription().toString().toLowerCase(Locale.US) : "";
        return idEntry.contains("email")
            || idEntry.contains("user")
            || idEntry.contains("login")
            || hint.contains("email")
            || hint.contains("username")
            || desc.contains("email")
            || desc.contains("username");
    }

    private boolean isEditableTextField(AssistStructure.ViewNode node) {
        if (node.getInputType() != InputType.TYPE_NULL) {
            return true;
        }
        ViewStructure.HtmlInfo htmlInfo = node.getHtmlInfo();
        if (htmlInfo != null && "input".equalsIgnoreCase(htmlInfo.getTag())) {
            for (Pair<String, String> attr : htmlInfo.getAttributes()) {
                if ("type".equalsIgnoreCase(attr.first)) {
                    String t = attr.second != null ? attr.second.toLowerCase(Locale.US) : "text";
                    return "text".equals(t) || "email".equals(t) || "tel".equals(t);
                }
            }
            return true;
        }
        return false;
    }
}

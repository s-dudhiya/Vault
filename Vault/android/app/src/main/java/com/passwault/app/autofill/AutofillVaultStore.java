package com.passwault.app.autofill;

import android.content.Context;
import android.content.SharedPreferences;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.nio.charset.StandardCharsets;
import java.security.KeyStore;
import java.util.ArrayList;
import java.util.List;

import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;

/**
 * Stores unlocked autofill credentials and pending captured logins in
 * SharedPreferences encrypted by an Android Keystore AES-256-GCM key.
 */
public final class AutofillVaultStore {

    private static final String PREFS_NAME = "passwault_autofill_prefs";
    private static final String KEY_CREDENTIALS_ENC = "credentials_enc";
    private static final String KEY_PENDING_SAVES_ENC = "pending_saves_enc";
    private static final String KEYSTORE_PROVIDER = "AndroidKeyStore";
    private static final String KEY_ALIAS = "passwault_autofill_cache_key";
    private static final String TRANSFORMATION = "AES/GCM/NoPadding";
    private static final int GCM_TAG_BITS = 128;

    private AutofillVaultStore() {}

    public static final class CachedCredential {
        public final String id;
        public final String platformName;
        public final String username;
        public final String password;
        public final String websiteUrl;

        public CachedCredential(
            String id,
            String platformName,
            String username,
            String password,
            String websiteUrl
        ) {
            this.id = id;
            this.platformName = platformName;
            this.username = username;
            this.password = password;
            this.websiteUrl = websiteUrl;
        }
    }

    private static SecretKey getOrCreateKey() throws Exception {
        KeyStore keyStore = KeyStore.getInstance(KEYSTORE_PROVIDER);
        keyStore.load(null);

        if (keyStore.containsAlias(KEY_ALIAS)) {
            return ((KeyStore.SecretKeyEntry) keyStore.getEntry(KEY_ALIAS, null)).getSecretKey();
        }

        KeyGenerator keyGenerator = KeyGenerator.getInstance(
            KeyProperties.KEY_ALGORITHM_AES,
            KEYSTORE_PROVIDER
        );
        KeyGenParameterSpec spec = new KeyGenParameterSpec.Builder(
            KEY_ALIAS,
            KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT
        )
            .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
            .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
            .setKeySize(256)
            .build();

        keyGenerator.init(spec);
        return keyGenerator.generateKey();
    }

    private static String encryptString(String plaintext) throws Exception {
        SecretKey key = getOrCreateKey();
        Cipher cipher = Cipher.getInstance(TRANSFORMATION);
        cipher.init(Cipher.ENCRYPT_MODE, key);
        byte[] iv = cipher.getIV();
        byte[] encrypted = cipher.doFinal(plaintext.getBytes(StandardCharsets.UTF_8));
        return Base64.encodeToString(iv, Base64.NO_WRAP)
            + ":"
            + Base64.encodeToString(encrypted, Base64.NO_WRAP);
    }

    private static String decryptString(String payload) throws Exception {
        if (payload == null || !payload.contains(":")) {
            return "[]";
        }
        String[] parts = payload.split(":", 2);
        byte[] iv = Base64.decode(parts[0], Base64.NO_WRAP);
        byte[] ciphertext = Base64.decode(parts[1], Base64.NO_WRAP);

        SecretKey key = getOrCreateKey();
        Cipher cipher = Cipher.getInstance(TRANSFORMATION);
        cipher.init(Cipher.DECRYPT_MODE, key, new GCMParameterSpec(GCM_TAG_BITS, iv));
        byte[] decrypted = cipher.doFinal(ciphertext);
        return new String(decrypted, StandardCharsets.UTF_8);
    }

    public static synchronized void syncCredentials(Context context, JSONArray credentials) {
        try {
            String encrypted = encryptString(credentials.toString());
            SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
            prefs.edit().putString(KEY_CREDENTIALS_ENC, encrypted).apply();
        } catch (Exception ignored) {
            // Do not crash if keystore is unavailable
        }
    }

    public static synchronized void clearCredentials(Context context) {
        SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        prefs.edit().remove(KEY_CREDENTIALS_ENC).apply();
    }

    public static synchronized List<CachedCredential> getCredentials(Context context) {
        List<CachedCredential> list = new ArrayList<>();
        try {
            SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
            String payload = prefs.getString(KEY_CREDENTIALS_ENC, null);
            if (payload == null) {
                return list;
            }
            JSONArray array = new JSONArray(decryptString(payload));
            for (int i = 0; i < array.length(); i++) {
                JSONObject obj = array.getJSONObject(i);
                list.add(new CachedCredential(
                    obj.optString("id", ""),
                    obj.optString("platform_name", ""),
                    obj.optString("username", ""),
                    obj.optString("password", ""),
                    obj.optString("website_url", "")
                ));
            }
        } catch (Exception ignored) {
            return new ArrayList<>();
        }
        return list;
    }

    public static synchronized void addPendingSave(
        Context context,
        String platformName,
        String username,
        String password,
        String websiteUrl
    ) {
        try {
            JSONArray existing = getPendingSaves(context);
            JSONObject item = new JSONObject();
            item.put("platform_name", platformName);
            item.put("username", username);
            item.put("password", password);
            item.put("website_url", websiteUrl);
            existing.put(item);

            String encrypted = encryptString(existing.toString());
            SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
            prefs.edit().putString(KEY_PENDING_SAVES_ENC, encrypted).apply();
        } catch (Exception ignored) {
            // Ignore storage failure
        }
    }

    public static synchronized JSONArray getPendingSaves(Context context) {
        try {
            SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
            String payload = prefs.getString(KEY_PENDING_SAVES_ENC, null);
            if (payload == null) {
                return new JSONArray();
            }
            return new JSONArray(decryptString(payload));
        } catch (Exception ignored) {
            return new JSONArray();
        }
    }

    public static synchronized JSONArray consumePendingSaves(Context context) {
        JSONArray saves = getPendingSaves(context);
        SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        prefs.edit().remove(KEY_PENDING_SAVES_ENC).apply();
        return saves;
    }
}

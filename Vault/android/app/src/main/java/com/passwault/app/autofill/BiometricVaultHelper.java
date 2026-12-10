package com.passwault.app.autofill;

import android.content.Context;
import android.content.SharedPreferences;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;

import androidx.annotation.NonNull;
import androidx.biometric.BiometricManager;
import androidx.biometric.BiometricPrompt;
import androidx.core.content.ContextCompat;
import androidx.fragment.app.FragmentActivity;

import java.nio.charset.StandardCharsets;
import java.security.KeyStore;

import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;

/**
 * Handles Android BiometricPrompt authentication and Android Keystore
 * AES-256-GCM protection for optional fingerprint vault unlocking.
 */
public final class BiometricVaultHelper {

    private static final String PREFS_NAME = "passwault_biometric_prefs";
    private static final String KEY_ENC_MASTER = "enc_master_password";
    private static final String KEYSTORE_PROVIDER = "AndroidKeyStore";
    private static final String KEY_ALIAS = "passwault_biometric_master_key";
    private static final String TRANSFORMATION = "AES/GCM/NoPadding";
    private static final int GCM_TAG_BITS = 128;

    private BiometricVaultHelper() {}

    public interface BiometricCallback {
        void onSuccess(String masterPassword);
        void onError(String message);
    }

    public static boolean isAvailable(Context context) {
        BiometricManager manager = BiometricManager.from(context);
        int status = manager.canAuthenticate(
            BiometricManager.Authenticators.BIOMETRIC_STRONG
                | BiometricManager.Authenticators.BIOMETRIC_WEAK
        );
        return status == BiometricManager.BIOMETRIC_SUCCESS;
    }

    public static boolean isEnrolled(Context context) {
        SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        String val = prefs.getString(KEY_ENC_MASTER, null);
        return val != null && val.contains(":");
    }

    public static void clear(Context context) {
        SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        prefs.edit().remove(KEY_ENC_MASTER).apply();
        try {
            KeyStore ks = KeyStore.getInstance(KEYSTORE_PROVIDER);
            ks.load(null);
            if (ks.containsAlias(KEY_ALIAS)) {
                ks.deleteEntry(KEY_ALIAS);
            }
        } catch (Exception ignored) {
            // Ignore cleanup errors
        }
    }

    public static void enroll(
        FragmentActivity activity,
        String masterPassword,
        BiometricCallback callback
    ) {
        if (!isAvailable(activity)) {
            callback.onError("Biometric authentication is not available on this device.");
            return;
        }

        showPrompt(
            activity,
            "Enable Fingerprint Unlock",
            "Verify your fingerprint to unlock your Passwault vault faster.",
            new BiometricPrompt.AuthenticationCallback() {
                @Override
                public void onAuthenticationSucceeded(@NonNull BiometricPrompt.AuthenticationResult result) {
                    try {
                        String encrypted = encryptMasterPassword(masterPassword);
                        SharedPreferences prefs = activity.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
                        prefs.edit().putString(KEY_ENC_MASTER, encrypted).apply();
                        callback.onSuccess(masterPassword);
                    } catch (Exception e) {
                        callback.onError("Failed to store biometric key.");
                    }
                }

                @Override
                public void onAuthenticationError(int errorCode, @NonNull CharSequence errString) {
                    callback.onError(errString.toString());
                }
            }
        );
    }

    public static void authenticateAndUnlock(
        FragmentActivity activity,
        BiometricCallback callback
    ) {
        if (!isAvailable(activity) || !isEnrolled(activity)) {
            callback.onError("Fingerprint unlock is not enabled.");
            return;
        }

        showPrompt(
            activity,
            "Unlock Passwault Vault",
            "Confirm your fingerprint to decrypt your credentials.",
            new BiometricPrompt.AuthenticationCallback() {
                @Override
                public void onAuthenticationSucceeded(@NonNull BiometricPrompt.AuthenticationResult result) {
                    try {
                        SharedPreferences prefs = activity.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
                        String payload = prefs.getString(KEY_ENC_MASTER, null);
                        if (payload == null) {
                            callback.onError("No enrolled fingerprint credential found.");
                            return;
                        }
                        String masterPassword = decryptMasterPassword(payload);
                        callback.onSuccess(masterPassword);
                    } catch (Exception e) {
                        callback.onError("Biometric key could not be decrypted. Unlock with your Master Password.");
                    }
                }

                @Override
                public void onAuthenticationError(int errorCode, @NonNull CharSequence errString) {
                    callback.onError(errString.toString());
                }
            }
        );
    }

    private static void showPrompt(
        FragmentActivity activity,
        String title,
        String subtitle,
        BiometricPrompt.AuthenticationCallback authCallback
    ) {
        activity.runOnUiThread(() -> {
            BiometricPrompt prompt = new BiometricPrompt(
                activity,
                ContextCompat.getMainExecutor(activity),
                authCallback
            );
            BiometricPrompt.PromptInfo promptInfo = new BiometricPrompt.PromptInfo.Builder()
                .setTitle(title)
                .setSubtitle(subtitle)
                .setAllowedAuthenticators(
                    BiometricManager.Authenticators.BIOMETRIC_STRONG
                        | BiometricManager.Authenticators.BIOMETRIC_WEAK
                )
                .setNegativeButtonText("Use Master Password")
                .build();
            prompt.authenticate(promptInfo);
        });
    }

    private static SecretKey getOrCreateKey() throws Exception {
        KeyStore ks = KeyStore.getInstance(KEYSTORE_PROVIDER);
        ks.load(null);
        if (ks.containsAlias(KEY_ALIAS)) {
            return ((KeyStore.SecretKeyEntry) ks.getEntry(KEY_ALIAS, null)).getSecretKey();
        }
        KeyGenerator generator = KeyGenerator.getInstance(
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
        generator.init(spec);
        return generator.generateKey();
    }

    private static String encryptMasterPassword(String masterPassword) throws Exception {
        SecretKey key = getOrCreateKey();
        Cipher cipher = Cipher.getInstance(TRANSFORMATION);
        cipher.init(Cipher.ENCRYPT_MODE, key);
        byte[] iv = cipher.getIV();
        byte[] encrypted = cipher.doFinal(masterPassword.getBytes(StandardCharsets.UTF_8));
        return Base64.encodeToString(iv, Base64.NO_WRAP)
            + ":"
            + Base64.encodeToString(encrypted, Base64.NO_WRAP);
    }

    private static String decryptMasterPassword(String payload) throws Exception {
        String[] parts = payload.split(":", 2);
        byte[] iv = Base64.decode(parts[0], Base64.NO_WRAP);
        byte[] ciphertext = Base64.decode(parts[1], Base64.NO_WRAP);
        SecretKey key = getOrCreateKey();
        Cipher cipher = Cipher.getInstance(TRANSFORMATION);
        cipher.init(Cipher.DECRYPT_MODE, key, new GCMParameterSpec(GCM_TAG_BITS, iv));
        byte[] decrypted = cipher.doFinal(ciphertext);
        return new String(decrypted, StandardCharsets.UTF_8);
    }
}

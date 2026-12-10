import { Capacitor, PluginListenerHandle, registerPlugin } from '@capacitor/core';
import { DecryptedCredential } from '../types';

export interface AutofillStatus {
  supported: boolean;
  enabled: boolean;
}

export interface PendingAutofillSave {
  platform_name: string;
  username: string;
  password: string;
  website_url: string;
}

export interface AppVersionInfo {
  versionName: string;
  versionCode: number;
}

export interface BiometricStatus {
  available: boolean;
  enrolled: boolean;
}

interface PasswaultAutofillPluginInterface {
  getBiometricStatus(): Promise<BiometricStatus>;
  enrollBiometricUnlock(options: { masterPassword: string }): Promise<BiometricStatus>;
  authenticateBiometricUnlock(): Promise<{ masterPassword: string }>;
  disableBiometricUnlock(): Promise<BiometricStatus>;
  getAppVersion(): Promise<AppVersionInfo>;
  downloadAndInstallUpdate(options: { url: string }): Promise<void>;
  addListener(
    eventName: 'updateProgress',
    listenerFunc: (data: { progress: number }) => void
  ): Promise<PluginListenerHandle>;
  getStatus(): Promise<AutofillStatus>;
  requestEnableAutofill(): Promise<AutofillStatus>;
  syncVault(options: {
    credentials: Array<{
      id: string;
      platform_name: string;
      username: string;
      password: string;
      website_url: string;
    }>;
  }): Promise<void>;
  clearVault(): Promise<void>;
  consumePendingSaves(): Promise<{ items: PendingAutofillSave[] }>;
}

const PasswaultAutofill = registerPlugin<PasswaultAutofillPluginInterface>(
  'PasswaultAutofill'
);

export function isNativeAndroid(): boolean {
  return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
}

export async function getBiometricStatus(): Promise<BiometricStatus> {
  if (!isNativeAndroid()) {
    return { available: false, enrolled: false };
  }
  return PasswaultAutofill.getBiometricStatus();
}

export async function enrollBiometricUnlock(
  masterPassword: string
): Promise<BiometricStatus> {
  if (!isNativeAndroid()) {
    return { available: false, enrolled: false };
  }
  return PasswaultAutofill.enrollBiometricUnlock({ masterPassword });
}

export async function authenticateBiometricUnlock(): Promise<string> {
  if (!isNativeAndroid()) {
    throw new Error('Biometric unlock is only available on Android.');
  }
  const result = await PasswaultAutofill.authenticateBiometricUnlock();
  if (!result?.masterPassword) {
    throw new Error('Biometric authentication failed.');
  }
  return result.masterPassword;
}

export async function disableBiometricUnlock(): Promise<BiometricStatus> {
  if (!isNativeAndroid()) {
    return { available: false, enrolled: false };
  }
  return PasswaultAutofill.disableBiometricUnlock();
}

export async function getInstalledAppVersion(): Promise<AppVersionInfo> {
  if (!isNativeAndroid()) {
    return { versionName: '1.0.0', versionCode: 1 };
  }
  return PasswaultAutofill.getAppVersion();
}

export async function downloadAndInstallApkUpdate(
  url: string,
  onProgress?: (percent: number) => void
): Promise<void> {
  if (!isNativeAndroid()) return;
  let handle: PluginListenerHandle | undefined;
  if (onProgress) {
    handle = await PasswaultAutofill.addListener('updateProgress', (data) => {
      if (typeof data?.progress === 'number') {
        onProgress(data.progress);
      }
    });
  }
  try {
    await PasswaultAutofill.downloadAndInstallUpdate({ url });
  } finally {
    await handle?.remove();
  }
}

export async function getAndroidAutofillStatus(): Promise<AutofillStatus> {
  if (!isNativeAndroid()) {
    return { supported: false, enabled: false };
  }
  return PasswaultAutofill.getStatus();
}

export async function requestEnableAndroidAutofill(): Promise<AutofillStatus> {
  if (!isNativeAndroid()) return { supported: false, enabled: false };
  return (await PasswaultAutofill.requestEnableAutofill()) ?? getAndroidAutofillStatus();
}

export async function syncCredentialsToAndroidAutofill(
  credentials: DecryptedCredential[]
): Promise<void> {
  if (!isNativeAndroid()) return;
  await PasswaultAutofill.syncVault({
    credentials: credentials.map((c) => ({
      id: c.id,
      platform_name: c.platform_name,
      username: c.username,
      password: c.password,
      website_url: c.website_url,
    })),
  });
}

export async function clearAndroidAutofillCache(): Promise<void> {
  if (!isNativeAndroid()) return;
  await PasswaultAutofill.clearVault();
}

export async function consumePendingAndroidAutofillSaves(): Promise<
  PendingAutofillSave[]
> {
  if (!isNativeAndroid()) return [];
  const res = await PasswaultAutofill.consumePendingSaves();
  return Array.isArray(res?.items) ? res.items : [];
}

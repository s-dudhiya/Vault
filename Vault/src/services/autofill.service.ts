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

interface PasswaultAutofillPluginInterface {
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

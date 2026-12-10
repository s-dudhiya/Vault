import {
  getInstalledAppVersion,
  isNativeAndroid,
} from './autofill.service';

const GITHUB_LATEST_RELEASE_URL =
  'https://api.github.com/repos/s-dudhiya/Vault/releases/latest';

export interface AvailableApkUpdate {
  currentVersion: string;
  latestVersion: string;
  apkUrl: string;
  releaseName: string;
}

export function normalizeVersion(raw: string): string {
  return raw.trim().replace(/^v/i, '');
}

export function compareSemver(a: string, b: string): number {
  const partsA = normalizeVersion(a)
    .split('.')
    .map((n) => Number.parseInt(n, 10) || 0);
  const partsB = normalizeVersion(b)
    .split('.')
    .map((n) => Number.parseInt(n, 10) || 0);
  const len = Math.max(partsA.length, partsB.length);

  for (let i = 0; i < len; i++) {
    const numA = partsA[i] ?? 0;
    const numB = partsB[i] ?? 0;
    if (numA > numB) return 1;
    if (numA < numB) return -1;
  }
  return 0;
}

interface GitHubAsset {
  name?: string;
  browser_download_url?: string;
}

interface GitHubReleaseResponse {
  tag_name?: string;
  name?: string;
  draft?: boolean;
  prerelease?: boolean;
  assets?: GitHubAsset[];
}

export async function checkForMandatoryApkUpdate(): Promise<AvailableApkUpdate | null> {
  if (!isNativeAndroid()) return null;

  const installed = await getInstalledAppVersion();
  const response = await fetch(GITHUB_LATEST_RELEASE_URL, {
    headers: {
      Accept: 'application/vnd.github+json',
    },
    cache: 'no-store',
  });

  if (!response.ok) {
    return null;
  }

  const release = (await response.json()) as GitHubReleaseResponse;
  if (!release.tag_name || release.draft || release.prerelease) {
    return null;
  }

  const latestVersion = normalizeVersion(release.tag_name);
  const currentVersion = normalizeVersion(installed.versionName);

  if (compareSemver(latestVersion, currentVersion) <= 0) {
    return null;
  }

  const apkAsset = release.assets?.find(
    (asset) =>
      typeof asset.name === 'string' &&
      asset.name.toLowerCase().endsWith('.apk') &&
      typeof asset.browser_download_url === 'string'
  );

  if (!apkAsset?.browser_download_url) {
    return null;
  }

  return {
    currentVersion,
    latestVersion,
    apkUrl: apkAsset.browser_download_url,
    releaseName: release.name || `Passwault ${latestVersion}`,
  };
}

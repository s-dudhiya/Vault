import { useEffect, useState } from 'react';
import { ArrowDownToLine } from 'lucide-react';
import { Button } from './Button';
import {
  AvailableApkUpdate,
  checkForMandatoryApkUpdate,
} from '../../services/update.service';
import {
  downloadAndInstallApkUpdate,
  isNativeAndroid,
} from '../../services/autofill.service';

export function UpdateRequiredModal() {
  const [updateInfo, setUpdateInfo] = useState<AvailableApkUpdate | null>(null);
  const [downloading, setDownloading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isNativeAndroid()) return;

    let mounted = true;
    const runCheck = () => {
      checkForMandatoryApkUpdate()
        .then((info) => {
          if (mounted && info) {
            setUpdateInfo(info);
          }
        })
        .catch(() => {
          // Do not block offline usage if GitHub API is unreachable
        });
    };

    runCheck();
    const onFocus = () => runCheck();
    window.addEventListener('focus', onFocus);

    return () => {
      mounted = false;
      window.removeEventListener('focus', onFocus);
    };
  }, []);

  if (!updateInfo) return null;

  const handleUpdate = async () => {
    setError(null);
    setDownloading(true);
    setProgress(0);
    try {
      await downloadAndInstallApkUpdate(updateInfo.apkUrl, (pct) => {
        setProgress(pct);
      });
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to download update. Please try again.'
      );
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="strict-update-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-text/60 p-4"
    >
      <div className="w-full max-w-sm rounded-lg border border-border bg-surface p-5 shadow-lg">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-primary-tint text-primary">
            <ArrowDownToLine className="h-4 w-4" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <h2
              id="strict-update-title"
              className="text-sm font-semibold text-text"
            >
              Update required
            </h2>
            <p className="text-xs text-text-secondary">
              v{updateInfo.latestVersion} available (installed: v
              {updateInfo.currentVersion})
            </p>
          </div>
        </div>

        <p className="mt-3 text-xs leading-relaxed text-text-secondary">
          Install the latest version of Passwault from GitHub Releases to
          continue.
        </p>

        {downloading && (
          <div className="mt-3 space-y-1.5">
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface-subtle">
              <div
                className="h-full bg-primary transition-all duration-150"
                style={{ width: `${progress}%` }}
              />
            </div>
            <p className="text-right font-mono text-[11px] text-text-muted">
              {progress > 0 ? `${progress}%` : 'Downloading...'}
            </p>
          </div>
        )}

        {error && (
          <p role="alert" className="mt-3 text-xs font-medium text-danger">
            {error}
          </p>
        )}

        <div className="mt-4">
          <Button
            fullWidth
            size="md"
            loading={downloading}
            onClick={handleUpdate}
          >
            {downloading ? 'Downloading update...' : 'Update & Install'}
          </Button>
        </div>
      </div>
    </div>
  );
}

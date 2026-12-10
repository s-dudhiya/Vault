import { useEffect, useState } from 'react';
import { ShieldCheck, Smartphone } from 'lucide-react';
import { Modal } from '../common/Modal';
import { Button } from '../common/Button';
import {
  getAndroidAutofillStatus,
  isNativeAndroid,
  requestEnableAndroidAutofill,
} from '../../services/autofill.service';
import { useToast } from '../../contexts/ToastContext';

const DISMISSED_KEY = 'passwault_autofill_prompt_dismissed';

export function AutofillPromptModal() {
  const { showToast } = useToast();
  const [open, setOpen] = useState(false);
  const [requesting, setRequesting] = useState(false);

  useEffect(() => {
    if (!isNativeAndroid()) return;
    if (sessionStorage.getItem(DISMISSED_KEY) === '1') return;

    let mounted = true;
    getAndroidAutofillStatus()
      .then((status) => {
        if (!mounted) return;
        if (status.supported && !status.enabled) {
          setOpen(true);
        }
      })
      .catch(() => {
        // Ignore if unavailable
      });

    return () => {
      mounted = false;
    };
  }, []);

  const handleDismiss = () => {
    sessionStorage.setItem(DISMISSED_KEY, '1');
    setOpen(false);
  };

  const handleEnable = async () => {
    setRequesting(true);
    try {
      const status = await requestEnableAndroidAutofill();
      if (status.enabled) {
        setOpen(false);
        showToast({
          title: 'Passwault Autofill enabled',
          description:
            'Passwault can now detect login fields and autofill or save passwords.',
          variant: 'success',
        });
      } else {
        showToast({
          title: 'Select Passwault in Android Settings',
          description:
            'Choose Passwault as your Autofill service to enable automatic password filling.',
          variant: 'info',
        });
      }
    } catch (err) {
      showToast({
        title: 'Could not open Autofill settings',
        description: err instanceof Error ? err.message : 'Please try again.',
        variant: 'error',
      });
    } finally {
      setRequesting(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={handleDismiss}
      title="Enable Passwault Autofill"
      description="System-wide password detection for your phone's browsers and apps."
      maxWidthClass="max-w-md"
    >
      <div className="space-y-4">
        <div className="flex items-start gap-3 rounded-md border border-border bg-surface-subtle p-3.5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-primary-tint text-primary">
            <Smartphone className="h-4 w-4" aria-hidden="true" />
          </div>
          <p className="text-xs leading-relaxed text-text-secondary">
            Allow Passwault as your Android Autofill Service to automatically detect
            username and password fields on websites and apps, fill your saved
            credentials, and save new logins.
          </p>
        </div>

        <div className="flex items-center gap-2 text-xs text-text-muted">
          <ShieldCheck className="h-4 w-4 shrink-0 text-success" aria-hidden="true" />
          <span>
            Credentials are only shared with Android Autofill while your vault is
            unlocked.
          </span>
        </div>

        <p className="rounded-md border border-border bg-bg px-3 py-2 text-[11px] leading-relaxed text-text-secondary">
          Using Chrome? Also open <strong>Chrome → Settings → Autofill services</strong> and
          select <strong>Autofill using another service</strong> so Chrome uses Passwault
          instead of Google Password Manager.
        </p>

        <div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row sm:justify-end">
          <Button variant="outline" onClick={handleDismiss} disabled={requesting}>
            Not now
          </Button>
          <Button onClick={handleEnable} loading={requesting}>
            Allow Autofill
          </Button>
        </div>
      </div>
    </Modal>
  );
}

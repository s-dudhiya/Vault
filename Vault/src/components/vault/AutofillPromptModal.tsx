import { useEffect, useState } from 'react';
import { CheckCircle2, Globe, ShieldCheck, Smartphone } from 'lucide-react';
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
            'Passwault is now active for apps and browsers.',
          variant: 'success',
        });
      } else {
        showToast({
          title: 'Select Passwault in Android Settings',
          description:
            'Choose Passwault as your Autofill service to enable automatic filling.',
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
      title="Set up Passwault Autofill"
      description="Fill and save logins automatically across your phone."
      maxWidthClass="max-w-md"
    >
      <div className="space-y-4">
        <div className="divide-y divide-border rounded-lg border border-border bg-bg">
          <div className="flex items-start gap-3 p-3.5">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-primary text-surface">
              <Smartphone className="h-4 w-4" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-semibold text-text">
                1. Allow Passwault Autofill Service
              </p>
              <p className="mt-0.5 text-xs leading-relaxed text-text-secondary">
                Select Passwault in Android&apos;s system Autofill picker to detect
                login fields and offer to save new passwords.
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3 p-3.5">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-surface-subtle text-text-secondary">
              <Globe className="h-4 w-4" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-semibold text-text">
                2. Using Chrome? Switch Autofill provider
              </p>
              <p className="mt-0.5 text-xs leading-relaxed text-text-secondary">
                In Chrome, open <strong>Settings → Autofill services</strong> and
                choose <strong>Autofill using another service</strong>.
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 rounded-md bg-success-tint px-3 py-2 text-xs text-success">
          <ShieldCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>
            Credentials are only shared with Android Autofill while your vault is
            unlocked.
          </span>
        </div>

        <div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row sm:justify-end">
          <Button variant="outline" onClick={handleDismiss} disabled={requesting}>
            Later
          </Button>
          <Button onClick={handleEnable} loading={requesting}>
            <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
            Allow Autofill
          </Button>
        </div>
      </div>
    </Modal>
  );
}

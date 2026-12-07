import React, { useEffect, useState } from 'react';
import { Copy, KeyRound } from 'lucide-react';
import {
  CREDENTIAL_CATEGORIES,
  CredentialCategory,
  CredentialFormInput,
  DecryptedCredential,
} from '../../types';
import { Modal } from '../common/Modal';
import { Input } from '../common/Input';
import { Button } from '../common/Button';
import { PasswordStrengthMeter } from '../common/PasswordStrengthMeter';
import { PasswordGeneratorPanel } from './PasswordGeneratorPanel';
import { isValidOptionalUrl } from '../../utils/validation';
import { useVault } from '../../contexts/VaultContext';

interface CredentialFormModalProps {
  open: boolean;
  onClose: () => void;
  onSubmit: (input: CredentialFormInput) => Promise<void>;
  initialCredential?: DecryptedCredential | null;
}

const EMPTY_FORM: CredentialFormInput = {
  platform_name: '',
  username: '',
  password: '',
  website_url: '',
  category: 'General',
  notes: '',
};

export function CredentialFormModal({
  open,
  onClose,
  onSubmit,
  initialCredential,
}: CredentialFormModalProps) {
  const { copySensitiveText } = useVault();
  const [form, setForm] = useState<CredentialFormInput>(EMPTY_FORM);
  const [showGenerator, setShowGenerator] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isEditing = Boolean(initialCredential);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setShowGenerator(false);
    if (initialCredential) {
      setForm({
        platform_name: initialCredential.platform_name,
        username: initialCredential.username,
        password: initialCredential.password,
        website_url: initialCredential.website_url,
        category: initialCredential.category,
        notes: initialCredential.notes,
      });
    } else {
      setForm(EMPTY_FORM);
    }
  }, [open, initialCredential]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!form.platform_name.trim()) {
      setError('Platform or website name is required.');
      return;
    }
    if (!form.username.trim()) {
      setError('Username or email is required.');
      return;
    }
    if (!form.password) {
      setError('Password is required.');
      return;
    }
    if (!isValidOptionalUrl(form.website_url)) {
      setError('Enter a valid website URL (e.g., https://github.com).');
      return;
    }

    setSubmitting(true);
    try {
      await onSubmit(form);
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to save credential.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={isEditing ? 'Edit credential' : 'Add credential'}
      description="Username, password, and notes are encrypted locally with AES-256-GCM before upload."
      maxWidthClass="max-w-xl"
    >
      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        <div className="grid gap-4 sm:grid-cols-2">
          <Input
            label="Platform / Website Name"
            value={form.platform_name}
            onChange={(e) =>
              setForm((prev) => ({ ...prev, platform_name: e.target.value }))
            }
            placeholder="GitHub, Google, Chase..."
            required
          />

          <div className="space-y-1.5">
            <label
              htmlFor="credential-category"
              className="block text-sm font-medium text-text"
            >
              Category
            </label>
            <select
              id="credential-category"
              value={form.category}
              onChange={(e) =>
                setForm((prev) => ({
                  ...prev,
                  category: e.target.value as CredentialCategory,
                }))
              }
              className="min-h-[44px] sm:min-h-[40px] w-full rounded-md border border-border-strong bg-surface px-3 py-2 text-sm text-text focus:border-primary focus:outline-none"
            >
              {CREDENTIAL_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>
        </div>

        <Input
          label="Username or Email"
          value={form.username}
          onChange={(e) =>
            setForm((prev) => ({ ...prev, username: e.target.value }))
          }
          placeholder="name@example.com"
          autoComplete="off"
          required
        />

        <div className="space-y-2">
          <Input
            label="Password"
            type="password"
            monospace
            value={form.password}
            onChange={(e) =>
              setForm((prev) => ({ ...prev, password: e.target.value }))
            }
            placeholder="Enter or generate a strong password"
            autoComplete="new-password"
            required
          />

          <div className="flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setShowGenerator((prev) => !prev)}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-primary hover:underline"
            >
              <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
              {showGenerator ? 'Hide generator' : 'Generate secure password'}
            </button>

            {form.password && (
              <button
                type="button"
                onClick={() => copySensitiveText(form.password, 'Password')}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-text-secondary hover:text-text"
              >
                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                Copy password
              </button>
            )}
          </div>

          {form.password && <PasswordStrengthMeter password={form.password} />}
        </div>

        {showGenerator && (
          <PasswordGeneratorPanel
            compact
            onUsePassword={(pwd) => {
              setForm((prev) => ({ ...prev, password: pwd }));
              setShowGenerator(false);
            }}
          />
        )}

        <Input
          label="Website URL (optional)"
          type="url"
          value={form.website_url}
          onChange={(e) =>
            setForm((prev) => ({ ...prev, website_url: e.target.value }))
          }
          placeholder="https://example.com"
        />

        <div className="space-y-1.5">
          <label
            htmlFor="credential-notes"
            className="block text-sm font-medium text-text"
          >
            Notes (optional)
          </label>
          <textarea
            id="credential-notes"
            rows={3}
            value={form.notes}
            onChange={(e) =>
              setForm((prev) => ({ ...prev, notes: e.target.value }))
            }
            placeholder="Recovery codes, security questions, or account notes..."
            className="w-full rounded-md border border-border-strong bg-surface px-3 py-2 text-sm text-text placeholder:text-text-muted focus:border-primary focus:outline-none"
          />
        </div>

        {error && (
          <div
            role="alert"
            className="rounded-md border border-danger/30 bg-danger-tint px-3 py-2 text-xs font-medium text-danger"
          >
            {error}
          </div>
        )}

        <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
          <Button variant="outline" onClick={onClose} disabled={submitting}>
            Cancel
          </Button>
          <Button type="submit" loading={submitting}>
            {isEditing ? 'Save changes' : 'Save credential'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

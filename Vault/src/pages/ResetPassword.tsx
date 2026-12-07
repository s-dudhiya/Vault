import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AuthLayout } from '../components/layout/AuthLayout';
import { Input } from '../components/common/Input';
import { Button } from '../components/common/Button';
import { PasswordStrengthMeter } from '../components/common/PasswordStrengthMeter';
import { updateAccountPassword } from '../services/auth.service';
import { useToast } from '../contexts/ToastContext';

export function ResetPassword() {
  const navigate = useNavigate();
  const { showToast } = useToast();

  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (password.length < 8) {
      setError('Password must be at least 8 characters.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setSubmitting(true);
    try {
      await updateAccountPassword(password);
      showToast({
        title: 'Account password updated',
        description: 'You can now access your dashboard.',
        variant: 'success',
      });
      navigate('/dashboard', { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update password.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthLayout
      title="Set a new account password"
      subtitle="Note: This updates your login password only; your vault Master Password remains unchanged."
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <Input
          label="New account password"
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="At least 8 characters"
          autoComplete="new-password"
          required
        />

        <PasswordStrengthMeter password={password} />

        <Input
          label="Confirm new password"
          type="password"
          value={confirmPassword}
          onChange={(e) => setConfirmPassword(e.target.value)}
          placeholder="Re-enter password"
          autoComplete="new-password"
          required
        />

        {error && (
          <div
            role="alert"
            className="rounded-md border border-danger/30 bg-danger-tint px-3 py-2 text-xs font-medium text-danger"
          >
            {error}
          </div>
        )}

        <Button type="submit" fullWidth loading={submitting}>
          Update password
        </Button>
      </form>
    </AuthLayout>
  );
}

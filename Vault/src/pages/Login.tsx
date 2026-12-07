import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AuthLayout } from '../components/layout/AuthLayout';
import { Input } from '../components/common/Input';
import { Button } from '../components/common/Button';
import { Modal } from '../components/common/Modal';
import { sendPasswordResetEmail, signInWithEmail } from '../services/auth.service';
import { isValidEmail } from '../utils/validation';
import { useToast } from '../contexts/ToastContext';

export function Login() {
  const navigate = useNavigate();
  const { showToast } = useToast();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [resetOpen, setResetOpen] = useState(false);
  const [resetEmail, setResetEmail] = useState('');
  const [resetLoading, setResetLoading] = useState(false);
  const [resetError, setResetError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!isValidEmail(email)) {
      setError('Enter a valid email address.');
      return;
    }
    if (!password) {
      setError('Enter your password.');
      return;
    }

    setSubmitting(true);
    try {
      await signInWithEmail({ email, password });
      showToast({
        title: 'Signed in',
        variant: 'success',
      });
      navigate('/dashboard', { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sign in.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleResetSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setResetError(null);

    if (!isValidEmail(resetEmail)) {
      setResetError('Enter a valid email address.');
      return;
    }

    setResetLoading(true);
    try {
      await sendPasswordResetEmail(resetEmail);
      setResetOpen(false);
      setResetEmail('');
      showToast({
        title: 'Reset email sent',
        description: 'Check your inbox for a password reset link.',
        variant: 'success',
      });
    } catch (err) {
      setResetError(
        err instanceof Error ? err.message : 'Unable to send reset email.'
      );
    } finally {
      setResetLoading(false);
    }
  };

  return (
    <AuthLayout
      title="Sign in to Passwault"
      subtitle="Access your encrypted personal credential vault."
    >
      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        <Input
          label="Email address"
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="you@example.com"
          autoComplete="email"
          required
        />

        <div className="space-y-1.5">
          <Input
            label="Password"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Enter your account password"
            autoComplete="current-password"
            required
          />
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => {
                setResetEmail(email);
                setResetError(null);
                setResetOpen(true);
              }}
              className="text-xs font-medium text-primary hover:underline"
            >
              Forgot password?
            </button>
          </div>
        </div>

        {error && (
          <div
            role="alert"
            className="rounded-md border border-danger/30 bg-danger-tint px-3 py-2 text-xs font-medium text-danger"
          >
            {error}
          </div>
        )}

        <Button type="submit" fullWidth loading={submitting}>
          Sign in
        </Button>
      </form>

      <p className="mt-5 text-center text-sm text-text-secondary">
        New to Passwault?{' '}
        <Link to="/signup" className="font-medium text-primary hover:underline">
          Create an account
        </Link>
      </p>

      <Modal
        open={resetOpen}
        onClose={() => setResetOpen(false)}
        title="Reset account password"
        description="Note: Resetting your account password does not reset your vault Master Password."
        maxWidthClass="max-w-md"
      >
        <form onSubmit={handleResetSubmit} className="space-y-4">
          <Input
            label="Email address"
            type="email"
            value={resetEmail}
            onChange={(e) => setResetEmail(e.target.value)}
            placeholder="you@example.com"
            error={resetError ?? undefined}
            required
          />
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button
              variant="outline"
              onClick={() => setResetOpen(false)}
              disabled={resetLoading}
            >
              Cancel
            </Button>
            <Button type="submit" loading={resetLoading}>
              Send reset link
            </Button>
          </div>
        </form>
      </Modal>
    </AuthLayout>
  );
}

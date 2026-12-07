import React from 'react';
import { Logo } from '../common/Logo';
import { ShieldCheck } from 'lucide-react';
import { isSupabaseConfigured } from '../../services/supabase';

interface AuthLayoutProps {
  title: string;
  subtitle: string;
  children: React.ReactNode;
}

export function AuthLayout({ title, subtitle, children }: AuthLayoutProps) {
  return (
    <div className="flex min-h-dvh flex-col justify-between bg-bg px-4 pt-[calc(2rem+env(safe-area-inset-top))] pb-[calc(2rem+env(safe-area-inset-bottom))] sm:px-6">
      <div className="mx-auto w-full max-w-md space-y-6">
        <div className="flex items-center justify-between">
          <Logo />
          <span className="inline-flex items-center gap-1.5 rounded-md border border-border bg-surface px-2.5 py-1 text-xs font-medium text-text-secondary">
            <ShieldCheck className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
            AES-256-GCM
          </span>
        </div>

        {!isSupabaseConfigured && (
          <div
            role="alert"
            className="rounded-lg border border-warning/40 bg-warning-tint px-4 py-3 text-xs leading-relaxed text-text"
          >
            <p className="font-semibold text-warning">Supabase configuration required</p>
            <p className="mt-1 text-text-secondary">
              Copy <code className="font-mono">.env.example</code> to{' '}
              <code className="font-mono">.env</code> and set{' '}
              <code className="font-mono">VITE_SUPABASE_URL</code> and{' '}
              <code className="font-mono">VITE_SUPABASE_ANON_KEY</code>, then apply the
              SQL migration in <code className="font-mono">supabase/migrations/</code>.
            </p>
          </div>
        )}

        <div className="rounded-lg border border-border bg-surface p-6 sm:p-7">
          <div className="mb-6 space-y-1">
            <h1 className="text-xl font-semibold tracking-tight text-text">{title}</h1>
            <p className="text-sm text-text-secondary">{subtitle}</p>
          </div>
          {children}
        </div>
      </div>

      <footer className="mx-auto mt-8 w-full max-w-md text-center text-xs text-text-muted">
        Zero-knowledge client-side encryption. Your vault key never leaves your device in plaintext.
      </footer>
    </div>
  );
}

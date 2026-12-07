import React from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import {
  KeyRound,
  LayoutDashboard,
  Lock,
  LogOut,
  Settings,
  Shield,
} from 'lucide-react';
import { Logo } from '../common/Logo';
import { useAuth } from '../../contexts/AuthContext';
import { useVault } from '../../contexts/VaultContext';
import { useToast } from '../../contexts/ToastContext';
import { AutofillPromptModal } from '../vault/AutofillPromptModal';

interface AppShellProps {
  children: React.ReactNode;
}

const NAV_ITEMS = [
  { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/vault', label: 'My Vault', icon: Shield },
  { to: '/generator', label: 'Generator', icon: KeyRound },
  { to: '/settings', label: 'Settings', icon: Settings },
];

export function AppShell({ children }: AppShellProps) {
  const { user, profile, logout } = useAuth();
  const { isUnlocked, lockVault } = useVault();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const displayName =
    profile?.full_name?.trim() ||
    (user?.user_metadata?.full_name as string | undefined)?.trim() ||
    user?.email?.split('@')[0] ||
    'Account';

  const handleLock = () => {
    lockVault();
    showToast({
      title: 'Vault locked',
      description: 'Encryption key cleared from memory.',
      variant: 'info',
    });
  };

  const handleLogout = async () => {
    try {
      lockVault();
      await logout();
      navigate('/login', { replace: true });
    } catch (err) {
      showToast({
        title: 'Logout failed',
        description: err instanceof Error ? err.message : 'Please try again.',
        variant: 'error',
      });
    }
  };

  return (
    <div className="min-h-dvh bg-bg text-text md:flex">
      {/* Desktop Sidebar */}
      <aside className="hidden md:flex md:w-60 md:shrink-0 md:flex-col md:border-r md:border-border md:bg-surface">
        <div className="flex h-16 items-center border-b border-border px-5">
          <NavLink to="/dashboard" className="focus-visible:rounded-md">
            <Logo />
          </NavLink>
        </div>

        <nav aria-label="Primary" className="flex-1 space-y-1 p-3">
          {NAV_ITEMS.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              className={({ isActive }) =>
                `flex items-center gap-3 rounded-md px-3 py-2.5 text-sm font-medium transition-colors ${
                  isActive
                    ? 'bg-primary-tint text-primary'
                    : 'text-text-secondary hover:bg-surface-subtle hover:text-text'
                }`
              }
            >
              <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{label}</span>
            </NavLink>
          ))}
        </nav>

        <div className="space-y-2 border-t border-border p-3">
          {isUnlocked && (
            <button
              type="button"
              onClick={handleLock}
              className="flex w-full items-center gap-2.5 rounded-md border border-border px-3 py-2 text-xs font-medium text-text-secondary transition-colors hover:bg-surface-subtle hover:text-text"
            >
              <Lock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>Lock Vault</span>
            </button>
          )}

          <div className="rounded-md bg-surface-subtle px-3 py-2.5">
            <p className="truncate text-xs font-medium text-text">{displayName}</p>
            <p className="truncate text-[11px] text-text-muted">{user?.email}</p>
          </div>

          <button
            type="button"
            onClick={handleLogout}
            className="flex w-full items-center gap-2.5 rounded-md px-3 py-2 text-xs font-medium text-text-secondary transition-colors hover:bg-danger-tint hover:text-danger"
          >
            <LogOut className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>Sign out</span>
          </button>
        </div>
      </aside>

      {/* Mobile Top Header */}
      <header className="sticky top-0 z-30 flex min-h-[3.5rem] items-center justify-between border-b border-border bg-surface px-4 pt-[env(safe-area-inset-top)] md:hidden">
        <NavLink to="/dashboard">
          <Logo />
        </NavLink>
        <div className="flex items-center gap-1.5">
          {isUnlocked && (
            <button
              type="button"
              onClick={handleLock}
              aria-label="Lock vault"
              className="flex h-10 items-center gap-1.5 rounded-md border border-border px-2.5 text-xs font-medium text-text-secondary hover:bg-surface-subtle hover:text-text"
            >
              <Lock className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Lock</span>
            </button>
          )}
          <button
            type="button"
            onClick={handleLogout}
            aria-label="Sign out"
            className="flex h-10 w-10 items-center justify-center rounded-md text-text-secondary hover:bg-danger-tint hover:text-danger"
          >
            <LogOut className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="min-w-0 flex-1 pb-24 md:pb-10">
        <div className="mx-auto w-full max-w-5xl px-4 py-6 sm:px-6 md:py-8">
          {children}
        </div>
      </main>

      {/* Mobile Bottom Navigation */}
      <nav
        aria-label="Mobile navigation"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-surface pb-[env(safe-area-inset-bottom)] md:hidden"
      >
        <div className="grid grid-cols-4">
          {NAV_ITEMS.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              className={({ isActive }) =>
                `flex min-h-[56px] flex-col items-center justify-center gap-1 px-1 py-1.5 text-[11px] font-medium transition-colors ${
                  isActive ? 'text-primary' : 'text-text-muted hover:text-text'
                }`
              }
            >
              <Icon className="h-4 w-4" aria-hidden="true" />
              <span className="truncate">{label}</span>
            </NavLink>
          ))}
        </div>
      </nav>

      <AutofillPromptModal />
    </div>
  );
}

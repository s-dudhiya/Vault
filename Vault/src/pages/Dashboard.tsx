import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Copy,
  Eye,
  EyeOff,
  Plus,
  Search,
  ShieldCheck,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useVault } from '../contexts/VaultContext';
import { useToast } from '../contexts/ToastContext';
import { VaultUnlockGate } from '../components/vault/VaultUnlockGate';
import { CredentialFormModal } from '../components/vault/CredentialFormModal';
import { Button } from '../components/common/Button';
import { CredentialFormInput } from '../types';
import { formatRelativeDate } from '../utils/validation';

function DashboardContent() {
  const { user, profile } = useAuth();
  const {
    credentials,
    isLoadingCredentials,
    addCredential,
    copySensitiveText,
  } = useVault();
  const { showToast } = useToast();

  const [search, setSearch] = useState('');
  const [addOpen, setAddOpen] = useState(false);
  const [revealedIds, setRevealedIds] = useState<Record<string, boolean>>({});

  const firstName =
    profile?.full_name?.trim().split(' ')[0] ||
    (user?.user_metadata?.full_name as string | undefined)?.trim().split(' ')[0] ||
    user?.email?.split('@')[0] ||
    'there';

  const visibleCredentials = useMemo(() => {
    const query = search.trim().toLowerCase();
    const sorted = [...credentials].sort(
      (a, b) =>
        new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
    );

    if (!query) {
      return sorted.slice(0, 5);
    }

    return sorted
      .filter(
        (item) =>
          item.platform_name.toLowerCase().includes(query) ||
          item.username.toLowerCase().includes(query)
      )
      .slice(0, 8);
  }, [credentials, search]);

  const handleAdd = async (input: CredentialFormInput) => {
    await addCredential(input);
    showToast({
      title: 'Credential saved',
      description: `${input.platform_name} was encrypted and added to your vault.`,
      variant: 'success',
    });
  };

  return (
    <div className="space-y-6">
      {/* Greeting & Primary Action */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-text sm:text-2xl">
            Welcome back, {firstName}
          </h1>
          <p className="mt-0.5 text-sm text-text-secondary">
            Your vault is unlocked and protected with client-side AES-256-GCM.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Link
            to="/vault"
            className="inline-flex min-h-[44px] sm:min-h-[40px] items-center gap-2 rounded-md border border-border-strong bg-surface px-4 py-2 text-sm font-medium text-text transition-colors hover:bg-surface-subtle"
          >
            <span>Open vault</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
          <Button onClick={() => setAddOpen(true)}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            Add password
          </Button>
        </div>
      </div>

      {/* Compact Summary Strip */}
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="flex items-center justify-between rounded-lg border border-border bg-surface px-5 py-4">
          <div>
            <p className="text-xs font-medium text-text-muted">Saved credentials</p>
            <p className="mt-1 text-2xl font-semibold tracking-tight text-text">
              {isLoadingCredentials ? '—' : credentials.length}
            </p>
          </div>
          <Link
            to="/vault"
            className="text-xs font-medium text-primary hover:underline"
          >
            Manage all
          </Link>
        </div>

        <div className="flex items-center justify-between rounded-lg border border-border bg-surface px-5 py-4">
          <div>
            <p className="text-xs font-medium text-text-muted">Vault security</p>
            <p className="mt-1 text-sm font-semibold text-success">
              Zero-knowledge active
            </p>
          </div>
          <div className="flex h-9 w-9 items-center justify-center rounded-md bg-success-tint text-success">
            <ShieldCheck className="h-4 w-4" aria-hidden="true" />
          </div>
        </div>
      </div>

      {/* Quick Search & Recent Passwords */}
      <section className="space-y-3">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <h2 className="text-sm font-semibold text-text">
            {search.trim() ? 'Matching credentials' : 'Recently added'}
          </h2>
          <div className="relative w-full sm:w-72">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-text-muted"
              aria-hidden="true"
            />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Quick search..."
              aria-label="Quick search credentials"
              className="min-h-[42px] sm:min-h-[38px] w-full rounded-md border border-border-strong bg-surface pr-3 pl-9 text-sm text-text placeholder:text-text-muted focus:border-primary focus:outline-none"
            />
          </div>
        </div>

        {isLoadingCredentials ? (
          <div className="space-y-2.5">
            {[1, 2, 3].map((n) => (
              <div
                key={n}
                className="h-16 animate-pulse rounded-lg border border-border bg-surface"
              />
            ))}
          </div>
        ) : credentials.length === 0 ? (
          <div className="rounded-lg border border-border bg-surface px-6 py-10 text-center">
            <p className="text-sm font-medium text-text">
              No credentials saved yet
            </p>
            <p className="mt-1 text-xs text-text-secondary">
              Add your first login to store it securely in Passwault.
            </p>
            <div className="mt-4">
              <Button size="sm" onClick={() => setAddOpen(true)}>
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                Add password
              </Button>
            </div>
          </div>
        ) : visibleCredentials.length === 0 ? (
          <div className="rounded-lg border border-border bg-surface px-6 py-8 text-center">
            <p className="text-sm text-text-secondary">
              No credentials match &ldquo;{search}&rdquo;.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-border overflow-hidden rounded-lg border border-border bg-surface">
            {visibleCredentials.map((cred) => {
              const isRevealed = Boolean(revealedIds[cred.id]);
              return (
                <div
                  key={cred.id}
                  className="flex flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <p className="truncate text-sm font-medium text-text">
                        {cred.platform_name}
                      </p>
                      <span className="shrink-0 rounded bg-surface-subtle px-2 py-0.5 text-[11px] font-medium text-text-secondary">
                        {cred.category}
                      </span>
                    </div>
                    <p className="mt-0.5 truncate text-xs text-text-secondary">
                      {cred.username} · Added {formatRelativeDate(cred.created_at)}
                    </p>
                  </div>

                  <div className="flex items-center justify-between gap-2 sm:justify-end">
                    <span className="font-mono text-xs text-text-secondary">
                      {isRevealed ? cred.password : '••••••••••'}
                    </span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() =>
                          setRevealedIds((prev) => ({
                            ...prev,
                            [cred.id]: !prev[cred.id],
                          }))
                        }
                        aria-label={
                          isRevealed
                            ? `Hide password for ${cred.platform_name}`
                            : `Reveal password for ${cred.platform_name}`
                        }
                        className="flex h-9 w-9 items-center justify-center rounded-md text-text-muted hover:bg-surface-subtle hover:text-text"
                      >
                        {isRevealed ? (
                          <EyeOff className="h-4 w-4" aria-hidden="true" />
                        ) : (
                          <Eye className="h-4 w-4" aria-hidden="true" />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          copySensitiveText(cred.password, 'Password')
                        }
                        aria-label={`Copy password for ${cred.platform_name}`}
                        className="flex h-9 items-center gap-1.5 rounded-md border border-border px-2.5 text-xs font-medium text-text-secondary hover:bg-surface-subtle hover:text-text"
                      >
                        <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Copy</span>
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      <CredentialFormModal
        open={addOpen}
        onClose={() => setAddOpen(false)}
        onSubmit={handleAdd}
      />
    </div>
  );
}

export function Dashboard() {
  return (
    <VaultUnlockGate>
      <DashboardContent />
    </VaultUnlockGate>
  );
}

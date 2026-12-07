import { useMemo, useState } from 'react';
import {
  Copy,
  Edit2,
  ExternalLink,
  Eye,
  EyeOff,
  Plus,
  Search,
  Shield,
  Trash2,
  X,
} from 'lucide-react';
import {
  CREDENTIAL_CATEGORIES,
  CredentialFormInput,
  DecryptedCredential,
  SortOption,
} from '../types';
import { useVault } from '../contexts/VaultContext';
import { useToast } from '../contexts/ToastContext';
import { VaultUnlockGate } from '../components/vault/VaultUnlockGate';
import { CredentialFormModal } from '../components/vault/CredentialFormModal';
import { ConfirmDialog } from '../components/common/ConfirmDialog';
import { Button } from '../components/common/Button';
import { formatRelativeDate } from '../utils/validation';

function VaultContent() {
  const {
    credentials,
    isLoadingCredentials,
    addCredential,
    updateCredential,
    deleteCredential,
    copySensitiveText,
  } = useVault();
  const { showToast } = useToast();

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [sortBy, setSortBy] = useState<SortOption>('updated_desc');

  const [revealedIds, setRevealedIds] = useState<Record<string, boolean>>({});
  const [formOpen, setFormOpen] = useState(false);
  const [editingCredential, setEditingCredential] =
    useState<DecryptedCredential | null>(null);
  const [deletingCredential, setDeletingCredential] =
    useState<DecryptedCredential | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const filteredCredentials = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();

    const filtered = credentials.filter((item) => {
      const matchesCategory =
        selectedCategory === 'All' || item.category === selectedCategory;
      if (!matchesCategory) return false;
      if (!query) return true;
      return (
        item.platform_name.toLowerCase().includes(query) ||
        item.username.toLowerCase().includes(query) ||
        item.category.toLowerCase().includes(query)
      );
    });

    return [...filtered].sort((a, b) => {
      if (sortBy === 'alpha_asc') {
        return a.platform_name.localeCompare(b.platform_name);
      }
      if (sortBy === 'created_desc') {
        return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
      }
      return new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime();
    });
  }, [credentials, searchQuery, selectedCategory, sortBy]);

  const toggleReveal = (id: string) => {
    setRevealedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const handleSave = async (input: CredentialFormInput) => {
    if (editingCredential) {
      await updateCredential(editingCredential.id, input);
      showToast({
        title: 'Credential updated',
        description: `${input.platform_name} was encrypted and saved.`,
        variant: 'success',
      });
    } else {
      await addCredential(input);
      showToast({
        title: 'Credential saved',
        description: `${input.platform_name} was added to your vault.`,
        variant: 'success',
      });
    }
  };

  const handleConfirmDelete = async () => {
    if (!deletingCredential) return;
    setIsDeleting(true);
    try {
      await deleteCredential(deletingCredential.id);
      showToast({
        title: 'Credential deleted',
        description: `${deletingCredential.platform_name} was removed.`,
        variant: 'info',
      });
      setDeletingCredential(null);
    } catch (err) {
      showToast({
        title: 'Delete failed',
        description: err instanceof Error ? err.message : 'Please try again.',
        variant: 'error',
      });
    } finally {
      setIsDeleting(false);
    }
  };

  const openCreateModal = () => {
    setEditingCredential(null);
    setFormOpen(true);
  };

  const openEditModal = (cred: DecryptedCredential) => {
    setEditingCredential(cred);
    setFormOpen(true);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-text">My Vault</h1>
          <p className="mt-0.5 text-sm text-text-secondary">
            {credentials.length}{' '}
            {credentials.length === 1 ? 'credential' : 'credentials'} encrypted with
            AES-256-GCM
          </p>
        </div>
        <Button onClick={openCreateModal}>
          <Plus className="h-4 w-4" aria-hidden="true" />
          Add password
        </Button>
      </div>

      {/* Search, Category & Sort Controls */}
      <div className="grid gap-3 sm:grid-cols-12">
        <div className="relative sm:col-span-6">
          <Search
            className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-text-muted"
            aria-hidden="true"
          />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search platform or username..."
            aria-label="Search credentials"
            className="min-h-[44px] sm:min-h-[40px] w-full rounded-md border border-border-strong bg-surface pr-9 pl-9 text-sm text-text placeholder:text-text-muted focus:border-primary focus:outline-none"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="Clear search"
              className="absolute top-1/2 right-2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded text-text-muted hover:text-text"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          )}
        </div>

        <div className="sm:col-span-3">
          <select
            aria-label="Filter by category"
            value={selectedCategory}
            onChange={(e) => setSelectedCategory(e.target.value)}
            className="min-h-[44px] sm:min-h-[40px] w-full rounded-md border border-border-strong bg-surface px-3 text-sm text-text focus:border-primary focus:outline-none"
          >
            <option value="All">All categories</option>
            {CREDENTIAL_CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>
        </div>

        <div className="sm:col-span-3">
          <select
            aria-label="Sort credentials"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as SortOption)}
            className="min-h-[44px] sm:min-h-[40px] w-full rounded-md border border-border-strong bg-surface px-3 text-sm text-text focus:border-primary focus:outline-none"
          >
            <option value="updated_desc">Recently updated</option>
            <option value="created_desc">Recently added</option>
            <option value="alpha_asc">Alphabetical (A–Z)</option>
          </select>
        </div>
      </div>

      {/* Loading State */}
      {isLoadingCredentials && (
        <div className="space-y-3">
          {[1, 2, 3].map((n) => (
            <div
              key={n}
              className="h-20 animate-pulse rounded-lg border border-border bg-surface"
            />
          ))}
        </div>
      )}

      {/* Empty Vault State */}
      {!isLoadingCredentials && credentials.length === 0 && (
        <div className="rounded-lg border border-border bg-surface px-6 py-12 text-center">
          <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-md bg-primary-tint text-primary">
            <Shield className="h-5 w-5" aria-hidden="true" />
          </div>
          <h2 className="text-base font-semibold text-text">Your vault is empty</h2>
          <p className="mx-auto mt-1 max-w-sm text-sm text-text-secondary">
            Save your first website or application credential. All sensitive fields are
            encrypted in your browser before leaving your device.
          </p>
          <div className="mt-5">
            <Button onClick={openCreateModal}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              Add your first password
            </Button>
          </div>
        </div>
      )}

      {/* Empty Search State */}
      {!isLoadingCredentials &&
        credentials.length > 0 &&
        filteredCredentials.length === 0 && (
          <div className="rounded-lg border border-border bg-surface px-6 py-10 text-center">
            <h2 className="text-base font-semibold text-text">No matching credentials</h2>
            <p className="mt-1 text-sm text-text-secondary">
              Try adjusting your search query or category filter.
            </p>
            <div className="mt-4">
              <Button
                variant="outline"
                onClick={() => {
                  setSearchQuery('');
                  setSelectedCategory('All');
                }}
              >
                Clear filters
              </Button>
            </div>
          </div>
        )}

      {/* Desktop Table */}
      {!isLoadingCredentials && filteredCredentials.length > 0 && (
        <>
          <div className="hidden overflow-hidden rounded-lg border border-border bg-surface md:block">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-border bg-surface-subtle text-xs font-medium text-text-secondary">
                  <th className="px-4 py-3">Platform</th>
                  <th className="px-4 py-3">Username / Email</th>
                  <th className="px-4 py-3">Password</th>
                  <th className="px-4 py-3">Category</th>
                  <th className="px-4 py-3">Updated</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {filteredCredentials.map((cred) => {
                  const isRevealed = Boolean(revealedIds[cred.id]);
                  return (
                    <tr
                      key={cred.id}
                      className="transition-colors hover:bg-bg/60"
                    >
                      <td className="px-4 py-3.5">
                        <div className="flex items-center gap-2">
                          <span className="font-medium text-text">
                            {cred.platform_name}
                          </span>
                          {cred.website_url && (
                            <a
                              href={cred.website_url}
                              target="_blank"
                              rel="noopener noreferrer"
                              aria-label={`Open ${cred.platform_name}`}
                              className="text-text-muted hover:text-primary"
                            >
                              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                            </a>
                          )}
                        </div>
                        {cred.notes && (
                          <p className="mt-0.5 max-w-[200px] truncate text-xs text-text-muted">
                            {cred.notes}
                          </p>
                        )}
                      </td>

                      <td className="px-4 py-3.5">
                        <div className="flex items-center gap-1.5">
                          <span className="max-w-[180px] truncate text-text-secondary">
                            {cred.username}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              copySensitiveText(cred.username, 'Username')
                            }
                            aria-label={`Copy username for ${cred.platform_name}`}
                            className="rounded p-1 text-text-muted hover:bg-surface-subtle hover:text-text"
                          >
                            <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      </td>

                      <td className="px-4 py-3.5">
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono text-xs text-text">
                            {isRevealed ? cred.password : '••••••••••••'}
                          </span>
                          <button
                            type="button"
                            onClick={() => toggleReveal(cred.id)}
                            aria-label={
                              isRevealed
                                ? `Hide password for ${cred.platform_name}`
                                : `Reveal password for ${cred.platform_name}`
                            }
                            className="rounded p-1 text-text-muted hover:bg-surface-subtle hover:text-text"
                          >
                            {isRevealed ? (
                              <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                            ) : (
                              <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              copySensitiveText(cred.password, 'Password')
                            }
                            aria-label={`Copy password for ${cred.platform_name}`}
                            className="rounded p-1 text-text-muted hover:bg-surface-subtle hover:text-text"
                          >
                            <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      </td>

                      <td className="px-4 py-3.5">
                        <span className="inline-flex rounded bg-surface-subtle px-2 py-0.5 text-xs font-medium text-text-secondary">
                          {cred.category}
                        </span>
                      </td>

                      <td className="px-4 py-3.5 text-xs text-text-muted">
                        {formatRelativeDate(cred.updated_at)}
                      </td>

                      <td className="px-4 py-3.5 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openEditModal(cred)}
                            aria-label={`Edit ${cred.platform_name}`}
                            className="rounded p-1.5 text-text-secondary hover:bg-surface-subtle hover:text-text"
                          >
                            <Edit2 className="h-4 w-4" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeletingCredential(cred)}
                            aria-label={`Delete ${cred.platform_name}`}
                            className="rounded p-1.5 text-text-secondary hover:bg-danger-tint hover:text-danger"
                          >
                            <Trash2 className="h-4 w-4" aria-hidden="true" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Mobile Cards */}
          <div className="space-y-3 md:hidden">
            {filteredCredentials.map((cred) => {
              const isRevealed = Boolean(revealedIds[cred.id]);
              return (
                <article
                  key={cred.id}
                  className="rounded-lg border border-border bg-surface p-4 space-y-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <h3 className="truncate text-base font-semibold text-text">
                          {cred.platform_name}
                        </h3>
                        {cred.website_url && (
                          <a
                            href={cred.website_url}
                            target="_blank"
                            rel="noopener noreferrer"
                            aria-label={`Open ${cred.platform_name}`}
                            className="shrink-0 text-text-muted hover:text-primary"
                          >
                            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                          </a>
                        )}
                      </div>
                      <div className="mt-1 flex items-center gap-2 text-xs text-text-muted">
                        <span className="rounded bg-surface-subtle px-2 py-0.5 font-medium text-text-secondary">
                          {cred.category}
                        </span>
                        <span>{formatRelativeDate(cred.updated_at)}</span>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        onClick={() => openEditModal(cred)}
                        aria-label={`Edit ${cred.platform_name}`}
                        className="flex h-10 w-10 items-center justify-center rounded-md text-text-secondary hover:bg-surface-subtle hover:text-text"
                      >
                        <Edit2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeletingCredential(cred)}
                        aria-label={`Delete ${cred.platform_name}`}
                        className="flex h-10 w-10 items-center justify-center rounded-md text-text-secondary hover:bg-danger-tint hover:text-danger"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>
                  </div>

                  <div className="space-y-2 border-t border-border pt-3">
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-[11px] font-medium uppercase tracking-wider text-text-muted">
                          Username
                        </p>
                        <p className="truncate text-sm text-text">{cred.username}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => copySensitiveText(cred.username, 'Username')}
                        aria-label={`Copy username for ${cred.platform_name}`}
                        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md border border-border text-text-secondary hover:bg-surface-subtle hover:text-text"
                      >
                        <Copy className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-[11px] font-medium uppercase tracking-wider text-text-muted">
                          Password
                        </p>
                        <p className="truncate font-mono text-sm text-text">
                          {isRevealed ? cred.password : '••••••••••••'}
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => toggleReveal(cred.id)}
                          aria-label={
                            isRevealed
                              ? `Hide password for ${cred.platform_name}`
                              : `Reveal password for ${cred.platform_name}`
                          }
                          className="flex h-10 w-10 items-center justify-center rounded-md border border-border text-text-secondary hover:bg-surface-subtle hover:text-text"
                        >
                          {isRevealed ? (
                            <EyeOff className="h-4 w-4" aria-hidden="true" />
                          ) : (
                            <Eye className="h-4 w-4" aria-hidden="true" />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => copySensitiveText(cred.password, 'Password')}
                          aria-label={`Copy password for ${cred.platform_name}`}
                          className="flex h-10 w-10 items-center justify-center rounded-md border border-border text-text-secondary hover:bg-surface-subtle hover:text-text"
                        >
                          <Copy className="h-4 w-4" aria-hidden="true" />
                        </button>
                      </div>
                    </div>

                    {cred.notes && (
                      <div className="pt-1">
                        <p className="text-[11px] font-medium uppercase tracking-wider text-text-muted">
                          Notes
                        </p>
                        <p className="mt-0.5 text-xs leading-relaxed text-text-secondary">
                          {cred.notes}
                        </p>
                      </div>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        </>
      )}

      <CredentialFormModal
        open={formOpen}
        onClose={() => {
          setFormOpen(false);
          setEditingCredential(null);
        }}
        onSubmit={handleSave}
        initialCredential={editingCredential}
      />

      <ConfirmDialog
        open={Boolean(deletingCredential)}
        onClose={() => setDeletingCredential(null)}
        onConfirm={handleConfirmDelete}
        title="Delete credential"
        description={`Are you sure you want to permanently delete "${deletingCredential?.platform_name}"? This action cannot be undone.`}
        confirmLabel="Delete credential"
        loading={isDeleting}
      />
    </div>
  );
}

export function Vault() {
  return (
    <VaultUnlockGate>
      <VaultContent />
    </VaultUnlockGate>
  );
}

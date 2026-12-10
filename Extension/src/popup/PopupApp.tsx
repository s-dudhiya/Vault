import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowDownToLine,
  Check,
  Copy,
  Edit2,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  LogOut,
  Plus,
  RefreshCw,
  Search,
  Shield,
  Trash2,
} from 'lucide-react';
import {
  CREDENTIAL_CATEGORIES,
  CredentialCategory,
  DecryptedCredential,
  VaultStatePayload,
} from '../types';
import { generateSecurePassword } from '../utils/password';

async function sendBg<T = unknown>(message: Record<string, unknown>): Promise<T> {
  return chrome.runtime.sendMessage(message) as Promise<T>;
}

function getHostname(url?: string): string {
  if (!url) return '';
  try {
    return new URL(url).hostname.replace(/^www\./, '').toLowerCase();
  } catch {
    return '';
  }
}

export function PopupApp() {
  const [state, setState] = useState<VaultStatePayload | null>(null);
  const [activeTabId, setActiveTabId] = useState<number | null>(null);
  const [activeHost, setActiveHost] = useState('');
  const [activeOrigin, setActiveOrigin] = useState('');
  const [tab, setTab] = useState<'vault' | 'generator'>('vault');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Auth / Unlock inputs
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [masterPassword, setMasterPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Vault UI
  const [search, setSearch] = useState('');
  const [revealedIds, setRevealedIds] = useState<Record<string, boolean>>({});
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Add / Edit form
  const [formOpen, setFormOpen] = useState(false);
  const [editingCred, setEditingCred] = useState<DecryptedCredential | null>(null);
  const [formPlatform, setFormPlatform] = useState('');
  const [formUsername, setFormUsername] = useState('');
  const [formPassword, setFormPassword] = useState('');
  const [formUrl, setFormUrl] = useState('');
  const [formCategory, setFormCategory] = useState<CredentialCategory>('General');
  const [formNotes, setFormNotes] = useState('');

  // Generator
  const [genLength, setGenLength] = useState(20);
  const [generated, setGenerated] = useState(() => generateSecurePassword(20));

  // Extension update check
  const [extUpdate, setExtUpdate] = useState<{
    version: string;
    zipUrl: string;
  } | null>(null);

  useEffect(() => {
    const currentVer = chrome.runtime.getManifest().version;
    fetch('https://api.github.com/repos/s-dudhiya/Vault/releases/latest', {
      cache: 'no-store',
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((rel) => {
        if (!rel?.tag_name || !Array.isArray(rel.assets)) return;
        const latest = String(rel.tag_name).replace(/^v/i, '');
        const a = latest.split('.').map((n: string) => parseInt(n, 10) || 0);
        const b = currentVer.split('.').map((n) => parseInt(n, 10) || 0);
        const isNewer =
          a[0] > b[0] ||
          (a[0] === b[0] && a[1] > b[1]) ||
          (a[0] === b[0] && a[1] === b[1] && (a[2] ?? 0) > (b[2] ?? 0));
        if (!isNewer) return;
        const zipAsset = rel.assets.find(
          (x: { name?: string; browser_download_url?: string }) =>
            typeof x.name === 'string' &&
            x.name.startsWith('Passwault_Extension_') &&
            x.name.endsWith('.zip')
        );
        if (zipAsset?.browser_download_url) {
          setExtUpdate({ version: latest, zipUrl: zipAsset.browser_download_url });
        }
      })
      .catch(() => {
        // Ignore offline/network errors
      });
  }, []);

  const loadState = useCallback(async () => {
    setLoading(true);
    try {
      const res = await sendBg<{ ok: boolean; state: VaultStatePayload }>({
        type: 'GET_STATE',
      });
      if (res?.ok) setState(res.state);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadState();
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      const current = tabs[0];
      if (current?.id) setActiveTabId(current.id);
      const url = current?.url;
      if (url) {
        setActiveHost(getHostname(url));
        try {
          setActiveOrigin(new URL(url).origin);
        } catch {
          setActiveOrigin('');
        }
      }
    });
  }, [loadState]);

  const handleSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await sendBg<{
        ok: boolean;
        state?: VaultStatePayload;
        error?: string;
      }>({
        type: 'SIGN_IN',
        payload: { email, password },
      });
      if (!res.ok) throw new Error(res.error || 'Sign in failed.');
      if (res.state) setState(res.state);
      setPassword('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign in failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleUnlock = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await sendBg<{
        ok: boolean;
        state?: VaultStatePayload;
        error?: string;
      }>({
        type: state?.hasVault ? 'UNLOCK_VAULT' : 'SETUP_VAULT',
        payload: { masterPassword },
      });
      if (!res.ok) throw new Error(res.error || 'Incorrect master password.');
      if (res.state) setState(res.state);
      setMasterPassword('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unlock failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCopy = async (text: string, key: string) => {
    if (!text) return;
    await navigator.clipboard.writeText(text);
    setCopiedId(key);
    window.setTimeout(() => setCopiedId(null), 1500);
  };

  const handleFillTab = async (cred: DecryptedCredential) => {
    if (!activeTabId) return;
    try {
      await chrome.tabs.sendMessage(activeTabId, {
        type: 'FILL_ACTIVE_TAB',
        payload: { username: cred.username, password: cred.password },
      });
      window.close();
    } catch {
      // Content script unavailable on chrome:// pages
    }
  };

  const openAddForm = () => {
    setEditingCred(null);
    setFormPlatform(activeHost || '');
    setFormUsername('');
    setFormPassword('');
    setFormUrl(activeOrigin || '');
    setFormCategory('General');
    setFormNotes('');
    setError(null);
    setFormOpen(true);
  };

  const openEditForm = (cred: DecryptedCredential) => {
    setEditingCred(cred);
    setFormPlatform(cred.platform_name);
    setFormUsername(cred.username);
    setFormPassword(cred.password);
    setFormUrl(cred.website_url);
    setFormCategory(cred.category);
    setFormNotes(cred.notes);
    setError(null);
    setFormOpen(true);
  };

  const handleSaveForm = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const input = {
        platform_name: formPlatform.trim() || activeHost || 'Saved Login',
        username: formUsername.trim(),
        password: formPassword,
        website_url: formUrl.trim(),
        category: formCategory,
        notes: formNotes.trim(),
      };
      const res = await sendBg<{
        ok: boolean;
        state?: VaultStatePayload;
        error?: string;
      }>(
        editingCred
          ? {
              type: 'UPDATE_CREDENTIAL',
              payload: { id: editingCred.id, input },
            }
          : {
              type: 'SAVE_CREDENTIAL',
              payload: input,
            }
      );
      if (!res.ok) throw new Error(res.error || 'Save failed.');
      if (res.state) setState(res.state);
      setFormOpen(false);
      setEditingCred(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Save failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (id: string) => {
    setSubmitting(true);
    try {
      const res = await sendBg<{
        ok: boolean;
        state?: VaultStatePayload;
        error?: string;
      }>({
        type: 'DELETE_CREDENTIAL',
        payload: { id },
      });
      if (!res.ok) throw new Error(res.error || 'Delete failed.');
      if (res.state) setState(res.state);
      setConfirmDeleteId(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Delete failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const { siteMatches, otherItems } = useMemo(() => {
    const creds = state?.credentials ?? [];
    const q = search.trim().toLowerCase();
    const filtered = q
      ? creds.filter(
          (c) =>
            c.platform_name.toLowerCase().includes(q) ||
            c.username.toLowerCase().includes(q)
        )
      : creds;

    const matches: DecryptedCredential[] = [];
    const others: DecryptedCredential[] = [];

    for (const c of filtered) {
      const urlHost = getHostname(c.website_url);
      const isMatch =
        Boolean(activeHost) &&
        ((urlHost &&
          (urlHost === activeHost ||
            activeHost.endsWith(`.${urlHost}`) ||
            urlHost.endsWith(`.${activeHost}`))) ||
          activeHost.includes(c.platform_name.toLowerCase()));
      if (isMatch) matches.push(c);
      else others.push(c);
    }
    return { siteMatches: matches, otherItems: others };
  }, [state?.credentials, activeHost, search]);

  if (loading) {
    return (
      <div className="flex h-[520px] w-[360px] items-center justify-center bg-bg text-xs text-text-muted">
        Loading Passwault...
      </div>
    );
  }

  return (
    <div className="flex h-[520px] w-[360px] flex-col overflow-hidden bg-bg text-text">
      {/* Header (fixed) */}
      <header className="flex shrink-0 items-center justify-between border-b border-border bg-surface px-4 py-3">
        <div className="flex items-center gap-2">
          <div className="flex h-7 w-7 items-center justify-center rounded bg-primary text-surface">
            <Shield className="h-4 w-4" />
          </div>
          <span className="text-sm font-semibold tracking-tight">Passwault</span>
          {extUpdate && (
            <button
              type="button"
              onClick={() => chrome.tabs.create({ url: extUpdate.zipUrl })}
              title={`Download extension v${extUpdate.version}`}
              className="inline-flex items-center gap-1 rounded bg-primary-tint px-2 py-0.5 text-[10px] font-medium text-primary hover:bg-primary hover:text-surface"
            >
              <ArrowDownToLine className="h-3 w-3" />
              v{extUpdate.version}
            </button>
          )}
        </div>

        {state?.authenticated && (
          <div className="flex items-center gap-1">
            {state.unlocked && (
              <>
                <button
                  type="button"
                  title="Refresh"
                  onClick={async () => {
                    const res = await sendBg<{
                      ok: boolean;
                      state?: VaultStatePayload;
                    }>({ type: 'REFRESH_CREDENTIALS' });
                    if (res.ok && res.state) setState(res.state);
                  }}
                  className="rounded p-1.5 text-text-secondary hover:bg-surface-subtle hover:text-text"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  title="Lock vault"
                  onClick={async () => {
                    const res = await sendBg<{
                      ok: boolean;
                      state?: VaultStatePayload;
                    }>({ type: 'LOCK_VAULT' });
                    if (res.ok && res.state) setState(res.state);
                  }}
                  className="rounded p-1.5 text-text-secondary hover:bg-surface-subtle hover:text-text"
                >
                  <Lock className="h-3.5 w-3.5" />
                </button>
              </>
            )}
            <button
              type="button"
              title="Sign out"
              onClick={async () => {
                const res = await sendBg<{
                  ok: boolean;
                  state?: VaultStatePayload;
                }>({ type: 'SIGN_OUT' });
                if (res.ok && res.state) setState(res.state);
              }}
              className="rounded p-1.5 text-text-secondary hover:bg-danger-tint hover:text-danger"
            >
              <LogOut className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
      </header>

      {/* Sign In View */}
      {!state?.authenticated && (
        <form onSubmit={handleSignIn} className="flex-1 space-y-3.5 p-4">
          <div>
            <h1 className="text-base font-semibold">Sign in</h1>
            <p className="text-xs text-text-secondary">
              Use your Passwault account to access your vault.
            </p>
          </div>

          <div className="space-y-1">
            <label className="block text-xs font-medium">Email</label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              required
              className="w-full rounded-md border border-border-strong bg-surface px-3 py-2 text-xs focus:border-primary focus:outline-none"
            />
          </div>

          <div className="space-y-1">
            <label className="block text-xs font-medium">Account Password</label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Password"
              required
              className="w-full rounded-md border border-border-strong bg-surface px-3 py-2 text-xs focus:border-primary focus:outline-none"
            />
          </div>

          {error && (
            <p className="rounded bg-danger-tint px-2.5 py-1.5 text-xs text-danger">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-md bg-primary py-2.5 text-xs font-medium text-surface hover:bg-primary-hover disabled:opacity-55"
          >
            {submitting ? 'Signing in...' : 'Sign in'}
          </button>
        </form>
      )}

      {/* Unlock Vault View */}
      {state?.authenticated && !state.unlocked && (
        <form onSubmit={handleUnlock} className="flex-1 space-y-3.5 p-4">
          <div>
            <h1 className="text-base font-semibold">
              {state.hasVault ? 'Unlock Vault' : 'Create Master Password'}
            </h1>
            <p className="text-xs text-text-secondary">{state.email}</p>
          </div>

          <div className="space-y-1">
            <label className="block text-xs font-medium">Master Password</label>
            <input
              type="password"
              value={masterPassword}
              onChange={(e) => setMasterPassword(e.target.value)}
              placeholder="Enter master password"
              autoFocus
              required
              className="w-full rounded-md border border-border-strong bg-surface px-3 py-2 text-xs focus:border-primary focus:outline-none"
            />
          </div>

          {error && (
            <p className="rounded bg-danger-tint px-2.5 py-1.5 text-xs text-danger">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-md bg-primary py-2.5 text-xs font-medium text-surface hover:bg-primary-hover disabled:opacity-55"
          >
            {submitting
              ? 'Decrypting...'
              : state.hasVault
                ? 'Unlock Vault'
                : 'Initialize Vault'}
          </button>
        </form>
      )}

      {/* Unlocked Vault & Generator */}
      {state?.authenticated && state.unlocked && (
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
          <div className="grid shrink-0 grid-cols-2 border-b border-border bg-surface text-xs font-medium">
            <button
              type="button"
              onClick={() => setTab('vault')}
              className={`flex items-center justify-center gap-1.5 py-2.5 ${
                tab === 'vault'
                  ? 'border-b-2 border-primary text-primary'
                  : 'text-text-muted hover:text-text'
              }`}
            >
              <Shield className="h-3.5 w-3.5" />
              Vault ({state.credentials.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('generator')}
              className={`flex items-center justify-center gap-1.5 py-2.5 ${
                tab === 'generator'
                  ? 'border-b-2 border-primary text-primary'
                  : 'text-text-muted hover:text-text'
              }`}
            >
              <KeyRound className="h-3.5 w-3.5" />
              Generator
            </button>
          </div>

          {tab === 'vault' ? (
            <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
              {/* Fixed Search & Add Bar */}
              <div className="shrink-0 space-y-2 border-b border-border bg-bg p-3">
                <div className="flex items-center gap-2">
                  <div className="relative flex-1">
                    <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-text-muted" />
                    <input
                      type="search"
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder="Search credentials..."
                      className="w-full rounded-md border border-border-strong bg-surface py-1.5 pr-2.5 pl-8 text-xs focus:border-primary focus:outline-none"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={openAddForm}
                    title="Add credential"
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-primary text-surface hover:bg-primary-hover"
                  >
                    <Plus className="h-4 w-4" />
                  </button>
                </div>

                {error && (
                  <p className="rounded bg-danger-tint px-2.5 py-1.5 text-xs text-danger">
                    {error}
                  </p>
                )}
              </div>

              {/* Scrollable Credentials List */}
              <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-3">

              {formOpen && (
                <form
                  onSubmit={handleSaveForm}
                  className="space-y-2 rounded-md border border-border bg-surface p-3"
                >
                  <p className="text-xs font-semibold text-text">
                    {editingCred ? 'Edit credential' : 'Add credential'}
                  </p>
                  <input
                    type="text"
                    value={formPlatform}
                    onChange={(e) => setFormPlatform(e.target.value)}
                    placeholder="Platform (e.g. GitHub)"
                    required
                    className="w-full rounded border border-border-strong px-2.5 py-1.5 text-xs"
                  />
                  <input
                    type="text"
                    value={formUsername}
                    onChange={(e) => setFormUsername(e.target.value)}
                    placeholder="Username or email"
                    required
                    className="w-full rounded border border-border-strong px-2.5 py-1.5 text-xs"
                  />
                  <input
                    type="text"
                    value={formPassword}
                    onChange={(e) => setFormPassword(e.target.value)}
                    placeholder="Password"
                    required
                    className="w-full rounded border border-border-strong px-2.5 py-1.5 font-mono text-xs"
                  />
                  <input
                    type="text"
                    value={formUrl}
                    onChange={(e) => setFormUrl(e.target.value)}
                    placeholder="Website URL (optional)"
                    className="w-full rounded border border-border-strong px-2.5 py-1.5 text-xs"
                  />
                  <select
                    value={formCategory}
                    onChange={(e) =>
                      setFormCategory(e.target.value as CredentialCategory)
                    }
                    className="w-full rounded border border-border-strong bg-surface px-2.5 py-1.5 text-xs"
                  >
                    {CREDENTIAL_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                  <div className="flex justify-end gap-1.5 pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        setFormOpen(false);
                        setEditingCred(null);
                      }}
                      className="rounded border border-border px-2.5 py-1 text-xs"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={submitting}
                      className="rounded bg-primary px-3 py-1 text-xs font-medium text-surface"
                    >
                      {submitting ? 'Saving...' : 'Save'}
                    </button>
                  </div>
                </form>
              )}

              {siteMatches.length > 0 && (
                <div className="space-y-1.5">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-primary">
                    Matching {activeHost}
                  </p>
                  {siteMatches.map((cred) => (
                    <CredentialRow
                      key={cred.id}
                      cred={cred}
                      canFill
                      revealed={Boolean(revealedIds[cred.id])}
                      copiedId={copiedId}
                      confirmDelete={confirmDeleteId === cred.id}
                      onFill={() => handleFillTab(cred)}
                      onToggleReveal={() =>
                        setRevealedIds((p) => ({ ...p, [cred.id]: !p[cred.id] }))
                      }
                      onCopy={handleCopy}
                      onEdit={() => openEditForm(cred)}
                      onRequestDelete={() => setConfirmDeleteId(cred.id)}
                      onCancelDelete={() => setConfirmDeleteId(null)}
                      onConfirmDelete={() => handleDelete(cred.id)}
                    />
                  ))}
                </div>
              )}

              <div className="space-y-1.5">
                {siteMatches.length > 0 && otherItems.length > 0 && (
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-text-muted">
                    All credentials
                  </p>
                )}
                {otherItems.map((cred) => (
                  <CredentialRow
                    key={cred.id}
                    cred={cred}
                    canFill={false}
                    revealed={Boolean(revealedIds[cred.id])}
                    copiedId={copiedId}
                    confirmDelete={confirmDeleteId === cred.id}
                    onFill={() => handleFillTab(cred)}
                    onToggleReveal={() =>
                      setRevealedIds((p) => ({ ...p, [cred.id]: !p[cred.id] }))
                    }
                    onCopy={handleCopy}
                    onEdit={() => openEditForm(cred)}
                    onRequestDelete={() => setConfirmDeleteId(cred.id)}
                    onCancelDelete={() => setConfirmDeleteId(null)}
                    onConfirmDelete={() => handleDelete(cred.id)}
                  />
                ))}
                {siteMatches.length === 0 && otherItems.length === 0 && (
                  <p className="py-8 text-center text-xs text-text-muted">
                    No credentials found.
                  </p>
                )}
              </div>
              </div>
            </div>
          ) : (
            <div className="space-y-4 p-4">
              <div className="flex items-center justify-between gap-2 rounded-md border border-border-strong bg-surface px-3 py-2.5">
                <code className="break-all font-mono text-xs text-text">
                  {generated}
                </code>
                <button
                  type="button"
                  onClick={() => handleCopy(generated, 'gen')}
                  className="shrink-0 rounded p-1.5 text-text-secondary hover:bg-surface-subtle"
                >
                  {copiedId === 'gen' ? (
                    <Check className="h-4 w-4 text-success" />
                  ) : (
                    <Copy className="h-4 w-4" />
                  )}
                </button>
              </div>

              <div className="space-y-1">
                <div className="flex justify-between text-xs">
                  <span>Length</span>
                  <span className="font-mono font-medium text-primary">
                    {genLength}
                  </span>
                </div>
                <input
                  type="range"
                  min={10}
                  max={48}
                  value={genLength}
                  onChange={(e) => {
                    const next = Number.parseInt(e.target.value, 10);
                    setGenLength(next);
                    setGenerated(generateSecurePassword(next));
                  }}
                  className="w-full accent-primary"
                />
              </div>

              <button
                type="button"
                onClick={() => setGenerated(generateSecurePassword(genLength))}
                className="w-full rounded-md bg-primary py-2 text-xs font-medium text-surface hover:bg-primary-hover"
              >
                Regenerate
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function CredentialRow({
  cred,
  canFill,
  revealed,
  copiedId,
  confirmDelete,
  onFill,
  onToggleReveal,
  onCopy,
  onEdit,
  onRequestDelete,
  onCancelDelete,
  onConfirmDelete,
}: {
  cred: DecryptedCredential;
  canFill: boolean;
  revealed: boolean;
  copiedId: string | null;
  confirmDelete: boolean;
  onFill: () => void;
  onToggleReveal: () => void;
  onCopy: (text: string, key: string) => void;
  onEdit: () => void;
  onRequestDelete: () => void;
  onCancelDelete: () => void;
  onConfirmDelete: () => void;
}) {
  return (
    <div className="rounded-md border border-border bg-surface p-2.5 space-y-2">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate text-xs font-semibold text-text">
            {cred.platform_name}
          </p>
          <p className="truncate text-[11px] text-text-secondary">
            {cred.username}
          </p>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            title="Edit"
            onClick={onEdit}
            className="rounded p-1 text-text-muted hover:bg-surface-subtle hover:text-text"
          >
            <Edit2 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            title="Delete"
            onClick={onRequestDelete}
            className="rounded p-1 text-text-muted hover:bg-danger-tint hover:text-danger"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {confirmDelete ? (
        <div className="flex items-center justify-between gap-2 rounded bg-danger-tint px-2.5 py-1.5">
          <span className="text-[11px] font-medium text-danger">
            Delete this credential?
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={onCancelDelete}
              className="rounded border border-border bg-surface px-2 py-0.5 text-[10px]"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={onConfirmDelete}
              className="rounded bg-danger px-2 py-0.5 text-[10px] font-medium text-surface"
            >
              Delete
            </button>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-1.5 border-t border-border pt-2">
          <div className="flex items-center gap-1">
            {canFill && (
              <button
                type="button"
                onClick={onFill}
                className="rounded bg-primary px-2 py-1 text-[10px] font-medium text-surface hover:bg-primary-hover"
              >
                Fill
              </button>
            )}
            <button
              type="button"
              title="Copy username"
              onClick={() => onCopy(cred.username, `${cred.id}-u`)}
              className="rounded border border-border px-2 py-1 text-[10px] font-medium text-text-secondary hover:bg-surface-subtle"
            >
              {copiedId === `${cred.id}-u` ? 'User copied' : 'Copy User'}
            </button>
            <button
              type="button"
              title="Copy password"
              onClick={() => onCopy(cred.password, `${cred.id}-p`)}
              className="rounded bg-primary-tint px-2 py-1 text-[10px] font-medium text-primary hover:bg-primary hover:text-surface"
            >
              {copiedId === `${cred.id}-p` ? 'Pass copied' : 'Copy Pass'}
            </button>
          </div>

          <button
            type="button"
            title={revealed ? 'Hide password' : 'Reveal password'}
            onClick={onToggleReveal}
            className="rounded p-1 text-text-muted hover:bg-surface-subtle hover:text-text"
          >
            {revealed ? (
              <EyeOff className="h-3.5 w-3.5" />
            ) : (
              <Eye className="h-3.5 w-3.5" />
            )}
          </button>
        </div>
      )}

      {revealed && (
        <p className="break-all rounded bg-bg px-2 py-1 font-mono text-[11px] text-text">
          {cred.password}
        </p>
      )}
    </div>
  );
}

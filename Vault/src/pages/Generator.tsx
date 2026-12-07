import { PasswordGeneratorPanel } from '../components/vault/PasswordGeneratorPanel';

export function Generator() {
  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-text">
          Password Generator
        </h1>
        <p className="mt-0.5 text-sm text-text-secondary">
          Generate cryptographically random passwords using{' '}
          <code className="font-mono text-xs">crypto.getRandomValues</code> directly in
          your browser.
        </p>
      </div>

      <PasswordGeneratorPanel />
    </div>
  );
}

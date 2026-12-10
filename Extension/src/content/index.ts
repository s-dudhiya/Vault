interface MatchItem {
  id: string;
  platform_name: string;
  username: string;
  password: string;
  website_url: string;
}

const PROCESSED_ATTR = 'data-passwault-bound';
let shadowRoot: ShadowRoot | null = null;
let activeDropdown: HTMLElement | null = null;

function ensureShadowRoot(): ShadowRoot {
  if (shadowRoot) return shadowRoot;
  const host = document.createElement('div');
  host.id = 'passwault-extension-host';
  host.style.cssText =
    'position:fixed;top:0;left:0;width:0;height:0;z-index:2147483647;pointer-events:none;';
  document.documentElement.appendChild(host);
  shadowRoot = host.attachShadow({ mode: 'open' });

  const style = document.createElement('style');
  style.textContent = `
    * { box-sizing: border-box; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; }
    .pw-dropdown {
      position: fixed;
      width: 280px;
      background: #FFFFFF;
      border: 1px solid #DDDAD2;
      border-radius: 8px;
      box-shadow: 0 8px 24px rgba(26, 32, 36, 0.14);
      overflow: hidden;
      pointer-events: auto;
      z-index: 2147483647;
    }
    .pw-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 7px 12px;
      background: #F6F5F1;
      border-bottom: 1px solid #DDDAD2;
      font-size: 11px;
      font-weight: 600;
      color: #1C3D47;
    }
    .pw-item {
      display: block;
      width: 100%;
      text-align: left;
      padding: 9px 12px;
      background: #FFFFFF;
      border: none;
      border-bottom: 1px solid #EEEDE8;
      cursor: pointer;
    }
    .pw-item:last-child { border-bottom: none; }
    .pw-item:hover { background: #E7EFF1; }
    .pw-title { font-size: 13px; font-weight: 600; color: #1A2024; }
    .pw-sub { font-size: 11px; color: #4E5A62; margin-top: 2px; }
    .pw-banner {
      position: fixed;
      top: 16px;
      right: 16px;
      width: 320px;
      background: #FFFFFF;
      border: 1px solid #DDDAD2;
      border-left: 4px solid #1C3D47;
      border-radius: 8px;
      box-shadow: 0 10px 28px rgba(26, 32, 36, 0.16);
      padding: 14px;
      pointer-events: auto;
      z-index: 2147483647;
    }
    .pw-banner-title { font-size: 13px; font-weight: 600; color: #1A2024; margin: 0; }
    .pw-banner-sub { font-size: 12px; color: #4E5A62; margin: 4px 0 12px; word-break: break-word; }
    .pw-actions { display: flex; justify-content: flex-end; gap: 8px; }
    .pw-btn {
      padding: 7px 12px;
      border-radius: 6px;
      font-size: 12px;
      font-weight: 500;
      cursor: pointer;
      border: 1px solid #C5C0B5;
      background: #FFFFFF;
      color: #1A2024;
    }
    .pw-btn-primary {
      background: #1C3D47;
      border-color: #1C3D47;
      color: #FFFFFF;
    }
    .pw-unlock-box { padding: 10px 12px; display: flex; flex-direction: column; gap: 8px; }
    .pw-unlock-label { font-size: 11px; color: #4E5A62; }
    .pw-unlock-row { display: flex; gap: 6px; }
    .pw-input {
      flex: 1;
      min-width: 0;
      padding: 6px 8px;
      border: 1px solid #C5C0B5;
      border-radius: 6px;
      font-size: 12px;
      color: #1A2024;
      background: #FFFFFF;
    }
    .pw-input:focus { outline: 2px solid #1C3D47; outline-offset: -1px; }
    .pw-err { font-size: 11px; color: #8E3538; margin: 0; }
    .pw-close-x {
      background: transparent;
      border: none;
      color: #76828A;
      cursor: pointer;
      font-size: 14px;
      line-height: 1;
      padding: 0 2px;
    }
  `;
  shadowRoot.appendChild(style);
  return shadowRoot;
}

function setNativeInputValue(input: HTMLInputElement, value: string) {
  const descriptor = Object.getOwnPropertyDescriptor(
    HTMLInputElement.prototype,
    'value'
  );
  if (descriptor?.set) {
    descriptor.set.call(input, value);
  } else {
    input.value = value;
  }
  input.dispatchEvent(new Event('input', { bubbles: true }));
  input.dispatchEvent(new Event('change', { bubbles: true }));
}

function findUsernameInput(passwordInput: HTMLInputElement): HTMLInputElement | null {
  const scope: ParentNode = passwordInput.form ?? document;
  const allInputs = Array.from(scope.querySelectorAll('input'));
  const pwdIndex = allInputs.indexOf(passwordInput);
  let best: HTMLInputElement | null = null;

  for (let i = 0; i < pwdIndex; i++) {
    const el = allInputs[i];
    if (
      el !== passwordInput &&
      el.offsetParent !== null &&
      ['text', 'email', 'tel'].includes((el.type || 'text').toLowerCase())
    ) {
      best = el;
    }
  }
  return best;
}

function closeDropdown() {
  if (activeDropdown) {
    activeDropdown.remove();
    activeDropdown = null;
  }
}

function derivePlatformName(hostname: string): string {
  const clean = hostname.replace(/^www\./, '');
  const parts = clean.split('.');
  if (parts.length >= 2) {
    const core = parts[parts.length - 2];
    return core.charAt(0).toUpperCase() + core.slice(1);
  }
  return clean || 'Website';
}

async function openAutofillDropdown(
  anchorInput: HTMLInputElement,
  passwordInput: HTMLInputElement,
  usernameInput: HTMLInputElement | null
) {
  closeDropdown();

  let res: {
    ok?: boolean;
    authenticated?: boolean;
    unlocked?: boolean;
    matches?: MatchItem[];
  };

  try {
    res = await chrome.runtime.sendMessage({
      type: 'GET_MATCHES_FOR_HOST',
      hostname: window.location.hostname,
    });
  } catch {
    return;
  }

  if (!res?.ok || !res.authenticated) {
    return;
  }

  // If unlocked and no matches exist for this site, do not clutter the page
  if (res.unlocked && (!res.matches || res.matches.length === 0)) {
    return;
  }

  // Do not open if the user already moved focus away (unless clicking unlock)
  if (document.activeElement !== anchorInput) {
    return;
  }

  const root = ensureShadowRoot();
  const rect = anchorInput.getBoundingClientRect();
  const dropdown = document.createElement('div');
  dropdown.className = 'pw-dropdown';
  dropdown.style.top = `${Math.min(window.innerHeight - 170, rect.bottom + 4)}px`;
  dropdown.style.left = `${Math.max(8, Math.min(window.innerWidth - 290, rect.left))}px`;

  const header = document.createElement('div');
  header.className = 'pw-header';
  const headerTitle = document.createElement('span');
  headerTitle.textContent = res.unlocked ? 'Passwault Autofill' : 'Unlock Passwault';
  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.className = 'pw-close-x';
  closeBtn.textContent = '×';
  closeBtn.setAttribute('aria-label', 'Close');
  closeBtn.addEventListener('mousedown', (e) => {
    e.preventDefault();
    closeDropdown();
  });
  header.appendChild(headerTitle);
  header.appendChild(closeBtn);
  dropdown.appendChild(header);

  if (!res.unlocked) {
    const form = document.createElement('form');
    form.className = 'pw-unlock-box';

    const label = document.createElement('div');
    label.className = 'pw-unlock-label';
    label.textContent = 'Enter Master Password to unlock autofill:';

    const row = document.createElement('div');
    row.className = 'pw-unlock-row';

    const input = document.createElement('input');
    input.type = 'password';
    input.className = 'pw-input';
    input.placeholder = 'Master Password';
    input.required = true;

    const unlockBtn = document.createElement('button');
    unlockBtn.type = 'submit';
    unlockBtn.className = 'pw-btn pw-btn-primary';
    unlockBtn.textContent = 'Unlock';

    const errEl = document.createElement('p');
    errEl.className = 'pw-err';
    errEl.style.display = 'none';

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      errEl.style.display = 'none';
      unlockBtn.disabled = true;
      unlockBtn.textContent = '...';
      try {
        const unlockRes = await chrome.runtime.sendMessage({
          type: 'UNLOCK_VAULT',
          payload: { masterPassword: input.value },
        });
        if (!unlockRes?.ok) {
          throw new Error(unlockRes?.error || 'Incorrect master password.');
        }
        closeDropdown();
        anchorInput.focus();
        await openAutofillDropdown(anchorInput, passwordInput, usernameInput);
      } catch (err) {
        errEl.textContent = err instanceof Error ? err.message : 'Unlock failed.';
        errEl.style.display = 'block';
        unlockBtn.disabled = false;
        unlockBtn.textContent = 'Unlock';
      }
    });

    row.appendChild(input);
    row.appendChild(unlockBtn);
    form.appendChild(label);
    form.appendChild(row);
    form.appendChild(errEl);
    dropdown.appendChild(form);
    root.appendChild(dropdown);
    activeDropdown = dropdown;
    return;
  }

  for (const item of res.matches ?? []) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'pw-item';

    const title = document.createElement('div');
    title.className = 'pw-title';
    title.textContent = item.platform_name;

    const sub = document.createElement('div');
    sub.className = 'pw-sub';
    sub.textContent = item.username;

    btn.appendChild(title);
    btn.appendChild(sub);

    // mousedown prevents input blur from closing dropdown before click registers
    btn.addEventListener('mousedown', (e) => {
      e.preventDefault();
      if (usernameInput && item.username) {
        setNativeInputValue(usernameInput, item.username);
      }
      setNativeInputValue(passwordInput, item.password);
      closeDropdown();
    });

    dropdown.appendChild(btn);
  }

  root.appendChild(dropdown);
  activeDropdown = dropdown;
}

function showSavePrompt(pending: {
  hostname: string;
  website_url: string;
  platform_name: string;
  username: string;
  password: string;
}) {
  const root = ensureShadowRoot();
  root.querySelectorAll('.pw-banner').forEach((el) => el.remove());

  const banner = document.createElement('div');
  banner.className = 'pw-banner';

  const title = document.createElement('p');
  title.className = 'pw-banner-title';
  title.textContent = `Save login for ${pending.platform_name}?`;

  const sub = document.createElement('p');
  sub.className = 'pw-banner-sub';
  sub.textContent = pending.username || pending.hostname;

  const actions = document.createElement('div');
  actions.className = 'pw-actions';

  const dismissBtn = document.createElement('button');
  dismissBtn.type = 'button';
  dismissBtn.className = 'pw-btn';
  dismissBtn.textContent = 'Not now';
  dismissBtn.addEventListener('click', () => {
    banner.remove();
    void chrome.runtime.sendMessage({ type: 'CLEAR_PENDING_SAVE' });
  });

  const saveBtn = document.createElement('button');
  saveBtn.type = 'button';
  saveBtn.className = 'pw-btn pw-btn-primary';
  saveBtn.textContent = 'Save to Passwault';

  let unlockRow: HTMLElement | null = null;
  let unlockInput: HTMLInputElement | null = null;
  const errEl = document.createElement('p');
  errEl.className = 'pw-err';
  errEl.style.display = 'none';
  errEl.style.marginTop = '8px';

  const attemptSave = async () => {
    errEl.style.display = 'none';
    saveBtn.disabled = true;
    saveBtn.textContent = 'Saving...';
    const res = await chrome.runtime.sendMessage({
      type: 'SAVE_CREDENTIAL',
      payload: {
        platform_name: pending.platform_name,
        username: pending.username || pending.hostname,
        password: pending.password,
        website_url: pending.website_url,
        category: 'General',
        notes: 'Saved from browser extension',
      },
    });
    if (res?.ok) {
      banner.remove();
      return;
    }

    if (!unlockRow) {
      unlockRow = document.createElement('div');
      unlockRow.className = 'pw-unlock-row';
      unlockRow.style.marginBottom = '10px';
      unlockInput = document.createElement('input');
      unlockInput.type = 'password';
      unlockInput.className = 'pw-input';
      unlockInput.placeholder = 'Enter Master Password to save';
      unlockRow.appendChild(unlockInput);
      banner.insertBefore(unlockRow, actions);
      unlockInput.focus();
      saveBtn.disabled = false;
      saveBtn.textContent = 'Unlock & Save';
    } else if (unlockInput?.value) {
      const unlockRes = await chrome.runtime.sendMessage({
        type: 'UNLOCK_VAULT',
        payload: { masterPassword: unlockInput.value },
      });
      if (unlockRes?.ok) {
        await attemptSave();
      } else {
        errEl.textContent = unlockRes?.error || 'Incorrect master password.';
        errEl.style.display = 'block';
        saveBtn.disabled = false;
        saveBtn.textContent = 'Unlock & Save';
      }
    } else {
      saveBtn.disabled = false;
      saveBtn.textContent = 'Unlock & Save';
    }
  };

  saveBtn.addEventListener('click', () => {
    void attemptSave();
  });

  actions.appendChild(dismissBtn);
  actions.appendChild(saveBtn);
  banner.appendChild(title);
  banner.appendChild(sub);
  banner.appendChild(actions);
  banner.appendChild(errEl);
  root.appendChild(banner);
}

function bindPasswordField(passwordInput: HTMLInputElement) {
  if (passwordInput.getAttribute(PROCESSED_ATTR) === '1') return;
  passwordInput.setAttribute(PROCESSED_ATTR, '1');

  const usernameInput = findUsernameInput(passwordInput);

  const attachFieldListeners = (target: HTMLInputElement) => {
    target.addEventListener('focus', () => {
      void openAutofillDropdown(target, passwordInput, usernameInput);
    });
    target.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' || e.key === 'Tab') {
        closeDropdown();
      }
    });
    target.addEventListener('input', () => {
      closeDropdown();
    });
  };

  attachFieldListeners(passwordInput);
  if (usernameInput && usernameInput.getAttribute(PROCESSED_ATTR) !== '1') {
    usernameInput.setAttribute(PROCESSED_ATTR, '1');
    attachFieldListeners(usernameInput);
  }

  let lastCapturedSig = '';

  const captureSubmission = () => {
    const pwd = passwordInput.value;
    if (!pwd) return;
    const user = usernameInput?.value?.trim() || '';
    const hostname = window.location.hostname;
    const sig = `${hostname}|${user}|${pwd}`;
    if (sig === lastCapturedSig) return;
    lastCapturedSig = sig;

    const payload = {
      hostname,
      website_url: window.location.origin,
      platform_name: derivePlatformName(hostname),
      username: user,
      password: pwd,
    };
    chrome.runtime.sendMessage({ type: 'SET_PENDING_SAVE', payload }, (res) => {
      if (chrome.runtime.lastError) return;
      if (res?.shouldPrompt) {
        showSavePrompt(payload);
      }
    });
  };

  passwordInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && passwordInput.value) {
      captureSubmission();
    }
  });

  if (passwordInput.form) {
    passwordInput.form.addEventListener('submit', captureSubmission, true);
  }

  const container: ParentNode =
    passwordInput.form ?? passwordInput.closest('div, section, main') ?? document;
  container.addEventListener(
    'click',
    (e) => {
      const target = e.target as HTMLElement | null;
      const btn = target?.closest('button, input[type="submit"], [role="button"]');
      if (btn && passwordInput.value) {
        captureSubmission();
      }
    },
    true
  );

  window.addEventListener('pagehide', () => {
    if (passwordInput.value) {
      captureSubmission();
    }
  });
}

function scanForms() {
  const passwords = document.querySelectorAll<HTMLInputElement>(
    'input[type="password"]'
  );
  passwords.forEach(bindPasswordField);
}

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type === 'FILL_ACTIVE_TAB') {
    const { username, password } = message.payload as {
      username: string;
      password: string;
    };
    const passwords = Array.from(
      document.querySelectorAll<HTMLInputElement>('input[type="password"]')
    ).filter((el) => el.offsetParent !== null);

    if (passwords.length > 0) {
      const pwdInput = passwords[0];
      const userInput = findUsernameInput(pwdInput);
      if (userInput && username) {
        setNativeInputValue(userInput, username);
      }
      setNativeInputValue(pwdInput, password);
      sendResponse({ ok: true });
      return true;
    }

    // Fallback: if no password input is visible yet (e.g. step 1 email-only login)
    const emailInput = document.querySelector<HTMLInputElement>(
      'input[type="email"], input[name*="user" i], input[name*="email" i], input[autocomplete="username"]'
    );
    if (emailInput && username) {
      setNativeInputValue(emailInput, username);
      sendResponse({ ok: true });
      return true;
    }

    sendResponse({ ok: false });
    return true;
  }
  return false;
});

document.addEventListener('click', (e) => {
  const path = e.composedPath();
  const clickedInsideShadow = path.some(
    (node) => node instanceof HTMLElement && node.id === 'passwault-extension-host'
  );
  const clickedInput =
    e.target instanceof HTMLInputElement &&
    e.target.getAttribute(PROCESSED_ATTR) === '1';

  if (!clickedInsideShadow && !clickedInput) {
    closeDropdown();
  }
});

chrome.runtime.sendMessage({ type: 'GET_PENDING_SAVE' }, (res) => {
  if (chrome.runtime.lastError) return;
  if (res?.ok && res.unlocked && res.pendingSave) {
    showSavePrompt(res.pendingSave);
  }
});

scanForms();
const observer = new MutationObserver(() => scanForms());
observer.observe(document.documentElement, { childList: true, subtree: true });

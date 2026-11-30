import { useState } from 'preact/hooks';
import { GOOGLE_SIGNIN } from '../config';

/**
 * Sign in to a Nerdy Birdie account: an emailed link (no password) or, once set up, Google. Used by My Library and the
 * account-deletion page; only rendered when real accounts are switched on (ACCOUNTS_ENABLED).
 */
export function SignInForm({ returnTo }: { returnTo: string }) {
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);
  async function emailLink(e: Event) {
    e.preventDefault();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) return setMsg({ kind: 'error', text: 'Enter a valid email address.' });
    setBusy(true); setMsg(null);
    const { sendMagicLink } = await import('../lib/account/client');
    const err = await sendMagicLink(email.trim(), returnTo).catch(() => 'network');
    setBusy(false);
    setMsg(err ? { kind: 'error', text: "Couldn't send the sign-in link. Check the address and try again in a minute." } : { kind: 'ok', text: `Check ${email.trim()} for a sign-in link. It works once and expires soon.` });
  }
  async function google() {
    setBusy(true);
    const { signInWithGoogle } = await import('../lib/account/client');
    const err = await signInWithGoogle(returnTo).catch(() => 'network');
    if (err) { setBusy(false); setMsg({ kind: 'error', text: "Couldn't start Google sign-in. Try again, or use an email link." }); }
  }
  return (
    <form class="signin" onSubmit={emailLink} noValidate>
      <label for="signin-email">Email address</label>
      <div class="signin-row">
        <input id="signin-email" type="email" autoComplete="email" inputMode="email" value={email} onInput={(e) => setEmail((e.target as HTMLInputElement).value)} />
        <button type="submit" class="btn btn-primary" disabled={busy}>Email me a sign-in link</button>
      </div>
      {GOOGLE_SIGNIN && <p><button type="button" class="btn btn-quiet" disabled={busy} onClick={google}>Continue with Google</button></p>}
      <p class="small muted">No password. We use your email only to sign you in and for purchase help.</p>
      {msg && <p class={`notice${msg.kind === 'error' ? ' error' : ''}`} role="status">{msg.text}</p>}
    </form>
  );
}

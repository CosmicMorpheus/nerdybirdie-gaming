import { useEffect, useState } from 'preact/hooks';
import { COZMC, SUPPORT_EMAIL } from '../config';
import { ACCOUNTS_ENABLED } from '../lib/account/config';
import { authed } from '../lib/access/client';
import { accountKey } from '../lib/progress/store';
import { SignInForm } from './SignInForm';
import './tracker.css';

/**
 * Delete your Nerdy Birdie account (Google Play requires this both in the app and on a web page that works without the app).
 * Only ever deletes the signed-in account, after typing DELETE. The server does the deleting (netlify/functions/account-delete.mts).
 */
export default function DeleteAccount() {
  const [user, setUser] = useState<{ id: string; email: string | null } | null | undefined>(undefined);
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (!ACCOUNTS_ENABLED) return setUser(null);
    import('../lib/account/client').then(({ currentUser }) => currentUser()).then(setUser).catch(() => setUser(null));
  }, []);
  const contact = SUPPORT_EMAIL ? <a href={`mailto:${SUPPORT_EMAIL}?subject=Delete%20my%20account`}>{SUPPORT_EMAIL}</a> : <><a href="/corrections/">Contact us</a> or ask in the <a href={COZMC.discord} target="_blank" rel="noopener">COZMC Discord</a></>;

  async function remove() {
    if (typed !== 'DELETE' || !user) return;
    setBusy(true); setError(null);
    const r = await authed('/api/account/delete', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ confirm: 'DELETE' }) }).catch(() => null);
    if (!r?.ok) { setBusy(false); return setError("We couldn't delete your account just now. Nothing was deleted. Try again, or contact us."); }
    try { localStorage.removeItem(accountKey(user.id)); } catch { /* storage blocked */ }
    const { signOut } = await import('../lib/account/client');
    await signOut().catch(() => {});
    setDone(true);
  }

  if (done) return <section class="panel" role="status"><h2>Your account has been deleted</h2><p>You've been signed out. Progress saved on this device as a guest is still here; clear it from My Progress if you want it gone too.</p></section>;
  if (!ACCOUNTS_ENABLED) return <section class="panel"><h2>Accounts aren't open yet</h2><p>There's no account to delete: right now everything is saved only in your browser. You can clear it any time from My Progress. Once accounts open, you can delete yours here.</p></section>;
  if (user === undefined) return <p class="notice" role="status">Checking your account…</p>;
  if (!user) return (
    <section class="panel">
      <h2>Sign in to delete your account</h2>
      <p>For your security, sign in first so we know the account is yours.</p>
      <SignInForm returnTo="/account/delete/" />
      <p class="small">Can't sign in? {contact}, from the email address on the account, and we'll delete it for you.</p>
    </section>
  );
  return (
    <section class="panel delete-panel" aria-labelledby="del-h">
      <h2 id="del-h">Delete {user.email ?? 'your account'}</h2>
      <p>This can't be undone. Type <strong>DELETE</strong> to confirm.</p>
      <label for="del-confirm" class="sr-only">Type DELETE to confirm</label>
      <input id="del-confirm" type="text" autoComplete="off" value={typed} onInput={(e) => setTyped((e.target as HTMLInputElement).value)} />
      <p><button type="button" class="btn btn-danger" disabled={busy || typed !== 'DELETE'} onClick={remove}>{busy ? 'Deleting…' : 'Delete my account'}</button></p>
      {error && <p class="notice error" role="status">{error}</p>}
    </section>
  );
}

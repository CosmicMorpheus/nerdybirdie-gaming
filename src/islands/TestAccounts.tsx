import { useEffect, useState } from 'preact/hooks';
import { setTestSession, TEST_SESSION_KEY } from '../lib/access/client';
import { refreshOwnership } from './useOwnership';

interface Persona { id: string; label: string; description: string }

/**
 * TEST SITE ONLY: sign in as one of the founder's six test accounts (§9). Real customers will sign in with their
 * Nerdy Birdie account (Supabase) instead; this panel isn't built into any other site.
 */
export default function TestAccounts() {
  const [personas, setPersonas] = useState<Persona[] | null>(null);
  const [current, setCurrent] = useState<string>('guest');
  const [msg, setMsg] = useState<string | null>(null);
  useEffect(() => {
    try { const t = localStorage.getItem(TEST_SESSION_KEY); if (t) setCurrent(t.split('.')[1] ?? 'guest'); } catch { /* storage blocked */ }
    fetch('/api/test/session').then((r) => (r.ok ? r.json() : Promise.reject(r.status))).then((d) => setPersonas(d.personas)).catch(() => setMsg('Test accounts are not switched on for this deploy.'));
  }, []);
  async function pick(id: string) {
    setMsg(null);
    const r = await fetch('/api/test/session', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ persona: id }) });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) return setMsg("Couldn't switch account. Try again.");
    setTestSession(d.token ?? null);
    setCurrent(id);
    refreshOwnership();
  }
  async function resetLedger() {
    const r = await fetch('/api/test/session', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ reset: true }) });
    setMsg(r.ok ? 'Test purchases reset to the starting state.' : "Couldn't reset.");
    refreshOwnership();
  }
  return (
    <section class="panel test-accounts" aria-labelledby="ta-h">
      <p class="hud-label">Test site only</p>
      <h2 id="ta-h">Test accounts</h2>
      <p class="small muted">Switch between the six test accounts to check what each one can see. Nothing here exists on the live site; real customers will sign in with their own account.</p>
      {msg && <p class="notice" role="status">{msg}</p>}
      {personas && (
        <ul class="ta-list">
          {personas.map((p) => (
            <li key={p.id}>
              <button type="button" class={`btn ${current === p.id ? 'btn-primary' : 'btn-quiet'}`} aria-pressed={current === p.id} onClick={() => pick(p.id)}>{p.label}</button>
              <span class="small muted">{p.description}</span>
            </li>
          ))}
        </ul>
      )}
      {personas && <p><button type="button" class="btn btn-quiet" onClick={resetLedger}>Reset test purchases</button></p>}
    </section>
  );
}

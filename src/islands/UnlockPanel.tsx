import { useState } from 'preact/hooks';
import { ANDROID_APP_URL, TEST_ACCOUNTS, TEST_PURCHASES } from '../config';
import { testPurchase } from '../lib/access/client';
import { refreshOwnership, useOwnership } from './useOwnership';
import './tracker.css';

interface Props { gameId: string; guideHref: string }

/** Where a visitor buys the guide (the Android app) and what their account says now. Test buttons on the test site only. */
export default function UnlockPanel({ gameId, guideHref }: Props) {
  const own = useOwnership(gameId, true);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  async function test(outcome: 'purchased' | 'pending' | 'canceled' | 'refund') {
    setBusy(true); setMsg(null);
    const r = await testPurchase(gameId, outcome);
    setBusy(false);
    setMsg(r.ok ? `Test ${outcome === 'refund' ? 'refund' : 'purchase'} done: the server now says "${r.body.state}".` : `The server refused: ${r.body.error ?? 'error'}.`);
    refreshOwnership();
  }
  return (
    <section class="panel unlock-panel" aria-labelledby="buy-h">
      <h2 id="buy-h">Get the full guide</h2>
      {own.state === 'owned' ? (
        <p>You own this guide. <a class="btn btn-primary" href={guideHref}>Open the guide</a></p>
      ) : own.state === 'pending' ? (
        <p>Your purchase is pending with Google Play. It unlocks as soon as the payment clears.</p>
      ) : (
        <>
          <p>One-time purchase in the Nerdy Birdie Gaming Guides Android app. Google Play shows the price in your currency before you pay. No subscription, no ads.</p>
          {ANDROID_APP_URL
            ? <p><a class="btn btn-primary" href={ANDROID_APP_URL} target="_blank" rel="noopener">Get it on Google Play</a></p>
            : <p class="small muted">The Android app isn't available yet. This page will link to it once it's on Google Play.</p>}
          <p class="small">Already bought it? <a href="/library/">Sign in to My Library</a>. Your guide follows your account to every device and the browser.</p>
        </>
      )}
      {own.state === 'revoked' && <p class="notice error">Your earlier purchase was refunded or revoked.</p>}
      {TEST_PURCHASES && own.state !== 'signed-out' && own.state !== 'loading' && (
        <div class="test-buy">
          <p class="hud-label">Test site only: simulated Google Play outcomes</p>
          <p class="test-buttons">
            <button type="button" class="btn btn-quiet" disabled={busy} onClick={() => test('purchased')}>Test purchase</button>
            <button type="button" class="btn btn-quiet" disabled={busy} onClick={() => test('pending')}>Pending payment</button>
            <button type="button" class="btn btn-quiet" disabled={busy} onClick={() => test('canceled')}>Canceled</button>
            <button type="button" class="btn btn-quiet" disabled={busy} onClick={() => test('refund')}>Refund</button>
          </p>
          {msg && <p class="small" role="status">{msg}</p>}
        </div>
      )}
      {TEST_PURCHASES && own.state === 'signed-out' && <p class="small muted">Test site: <a href="/library/">{TEST_ACCOUNTS ? 'pick a test account' : 'sign in'}</a> to try a simulated purchase.</p>}
    </section>
  );
}

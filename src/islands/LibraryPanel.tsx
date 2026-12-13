import { ANDROID_APP_URL, COZMC, SUPPORT_EMAIL, TEST_ACCOUNTS } from '../config';
import { ACCOUNTS_ENABLED } from '../lib/account/config';
import { refreshOwnership, useOwnership } from './useOwnership';
import { SignInForm } from './SignInForm';
import './tracker.css';

interface Guide { id: string; title: string; href: string; unlockHref: string }
interface Props { guides: Guide[] }

const STATE_LABEL = { none: 'Not purchased', pending: 'Purchase pending', owned: 'Owned', revoked: 'Refunded or revoked' } as const;

/** My Library: the customer's guides with their ownership states, connected accounts, community access, restore and support. */
export default function LibraryPanel({ guides }: Props) {
  // One shared check per page; any premium guide id starts it, and the library lists every guide's state.
  const own = useOwnership(guides[0]?.id ?? '', guides.length > 0);
  const lib = own.library;
  const signInHint = TEST_ACCOUNTS ? 'Pick a test account above.' : ACCOUNTS_ENABLED ? <a href="/account/">Sign in</a> : 'Customer accounts open with the Android app launch.';

  if (own.state === 'loading') return <p class="notice" role="status">Loading your library…</p>;
  if (own.state === 'error') return <div class="notice error"><p>We couldn't load your library just now.</p><p><button type="button" class="btn btn-quiet" onClick={own.retry}>Try again</button></p></div>;

  return (
    <div class="library">
      {!lib?.signedIn ? (
        <section class="panel"><h2>Sign in to see your guides</h2><p>Guides you buy belong to your Nerdy Birdie account, so they're here on every device and in the browser. {!ACCOUNTS_ENABLED || TEST_ACCOUNTS ? signInHint : null}</p>
          {ACCOUNTS_ENABLED && !TEST_ACCOUNTS && <SignInForm returnTo="/library/" />}</section>
      ) : (
        <section class="panel" aria-labelledby="acct-h">
          <h2 id="acct-h">Signed in</h2>
          <p class="muted small">{lib.user?.email}{lib.user?.role === 'admin' ? ' · Administrator' : ''}</p>
          {ACCOUNTS_ENABLED && !TEST_ACCOUNTS && (
            <p class="own-actions">
              <button type="button" class="btn btn-quiet" onClick={async () => { const { signOut } = await import('../lib/account/client'); await signOut(); refreshOwnership(); }}>Sign out</button>
              <a href="/account/delete/">Delete my account</a>
            </p>
          )}
        </section>
      )}

      <section aria-labelledby="mine-h">
        <h2 id="mine-h">{lib?.signedIn ? 'My guides' : 'Guides'}</h2>
        <ul class="lib-list">
          {guides.map((g) => {
            const item = lib?.guides.find((x) => x.guideId === g.id);
            const state = item?.state ?? 'none';
            return (
              <li key={g.id} class={`panel lib-item st-${state}`}>
                <h3>{g.title}</h3>
                <p><span class={`tag own-${state}`}>{STATE_LABEL[state]}</span>{item?.via === 'grant' && <span class="tag">Access granted by support</span>}</p>
                {state === 'owned' && <p><a class="btn btn-primary" href={g.href}>Open guide</a></p>}
                {state === 'pending' && <p class="small">Google Play is still processing this payment. It unlocks automatically once it clears; you won't be charged twice.</p>}
                {state === 'revoked' && <p class="small">This purchase was refunded or revoked, so the full guide is locked. Your saved progress is kept if you buy it again.</p>}
                {(state === 'none' || state === 'revoked') && <p><a class="btn btn-quiet" href={g.unlockHref}>What's in the full guide</a> <a href={g.href}>Free preview</a></p>}
              </li>
            );
          })}
        </ul>
      </section>

      {lib?.signedIn && (
        <section class="panel" aria-labelledby="conn-h">
          <h2 id="conn-h">Connected accounts</h2>
          {lib.connected?.discord
            ? <p>Discord: <strong>{lib.connected.discord.username}</strong>{lib.connected.discord.simulated && <span class="tag">Simulated on the test site</span>}</p>
            : <p>Discord: not connected. Linking your Discord account is optional and will open guide-owner channels in the COZMC community once they're ready.</p>}
        </section>
      )}

      {lib?.community?.eligible && (
        <section class="panel" aria-labelledby="cz-h">
          <h2 id="cz-h">COZMC community</h2>
          <p>As a guide owner you'll be able to join exclusive guide-owner support and discovery channels in the COZMC Discord. Those channels aren't open yet; joining is always optional and never needed to use your guide.</p>
          <p><a class="btn btn-quiet" href={COZMC.discord} target="_blank" rel="noopener">Join the COZMC Discord<span class="sr-only"> (opens in a new tab)</span></a></p>
        </section>
      )}

      <section class="panel" aria-labelledby="restore-h">
        <h2 id="restore-h">Restore purchases and support</h2>
        <p>Bought a guide on Google Play? Sign in with the same Nerdy Birdie account on any device or in the browser and it appears here. In the Android app, <strong>Restore purchases</strong> checks Google Play again. Reinstalling or changing phones never means paying twice.</p>
        {ANDROID_APP_URL ? <p><a class="btn btn-primary" href={ANDROID_APP_URL} target="_blank" rel="noopener">Get the Android app</a></p> : <p class="small muted">The Android app isn't available yet.</p>}
        <p>Something wrong with a purchase? {SUPPORT_EMAIL ? <a href={`mailto:${SUPPORT_EMAIL}`}>Email support</a> : <><a href="/corrections/">Contact us</a> or ask in the <a href={COZMC.discord} target="_blank" rel="noopener">COZMC Discord</a></>}.</p>
      </section>
    </div>
  );
}

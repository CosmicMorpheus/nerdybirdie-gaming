import type { Ownership } from './useOwnership';

interface Props { own: Ownership; unlockHref: string; guideTitle: string; what?: string }

/** One line under a premium guide's tools saying what this visitor can do, in plain words. Nothing for owners. */
export function OwnershipNotice({ own, unlockHref, guideTitle, what = 'every entry in full and track your progress' }: Props) {
  const cta = <a class="btn btn-primary" href={unlockHref}>See what's in the full guide</a>;
  switch (own.state) {
    case 'free': case 'owned': return null;
    case 'loading': return <p class="notice own-notice" role="status">Checking your guides…</p>;
    case 'signed-out': return <div class="notice own-notice"><p>You're viewing the free preview of the {guideTitle} guide. Get the full guide to see {what}.</p><p class="own-actions">{cta} <a href="/library/">Already bought it? Sign in</a></p></div>;
    case 'none': return <div class="notice own-notice"><p>You're viewing the free preview. Get the full {guideTitle} guide to see {what}.</p><p class="own-actions">{cta}</p></div>;
    case 'pending': return <div class="notice own-notice"><p>Your purchase is <strong>pending</strong> with Google Play. The full guide unlocks as soon as the payment clears. You won't be charged twice.</p><p class="own-actions"><button type="button" class="btn btn-quiet" onClick={own.retry}>Check again</button></p></div>;
    case 'revoked': return <div class="notice own-notice error"><p>Your purchase of this guide was <strong>refunded or revoked</strong>, so the full guide is locked again. Your saved progress is kept.</p><p class="own-actions">{cta} <a href="/library/">My Library</a></p></div>;
    case 'error': return <div class="notice own-notice error"><p>We couldn't check your guides just now. The free preview still works.</p><p class="own-actions"><button type="button" class="btn btn-quiet" onClick={own.retry}>Try again</button></p></div>;
  }
}

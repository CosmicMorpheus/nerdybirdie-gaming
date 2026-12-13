import { useEffect, useState } from 'preact/hooks';
import { fetchLibrary, fetchPremium, type LibraryResponse } from '../lib/access/client';
import type { PremiumPayload } from '../lib/content/access';
import { PAYWALL } from '../config';

/**
 * signed-out / none / pending / owned / revoked come from the server. 'free' = not a paywall build or not a premium guide.
 * 'error' = couldn't reach the server (the preview still works; the notice offers a retry).
 */
export type OwnershipState = 'free' | 'loading' | 'signed-out' | 'none' | 'pending' | 'owned' | 'revoked' | 'error';
export interface Ownership { state: OwnershipState; premium: PremiumPayload | null; library: LibraryResponse | null; retry: () => void }

/* One check per page, shared by every island on it (like useProgress), so the page asks the server once. */
let library: Promise<LibraryResponse> | null = null;
const premium = new Map<string, Promise<PremiumPayload | null>>();
const listeners = new Set<() => void>();
const reset = () => { library = null; premium.clear(); listeners.forEach((l) => l()); };

/** Ownership of one premium guide. First render is always 'loading' (or 'free'), matching the server-rendered HTML. */
export function useOwnership(gameId: string, locked: boolean): Ownership {
  const active = PAYWALL && locked;
  const [s, setS] = useState<Omit<Ownership, 'retry'>>({ state: active ? 'loading' : 'free', premium: null, library: null });
  const [tick, setTick] = useState(0);
  useEffect(() => { const l = () => setTick((t) => t + 1); listeners.add(l); return () => { listeners.delete(l); }; }, []);
  useEffect(() => {
    if (!active) return;
    let live = true;
    setS((x) => ({ ...x, state: 'loading' }));
    library ??= fetchLibrary();
    library.then(async (lib) => {
      if (!live) return;
      if (!lib.signedIn) return setS({ state: 'signed-out', premium: null, library: lib });
      const g = lib.guides.find((x) => x.guideId === gameId);
      const state = (g?.state ?? 'none') as OwnershipState;
      if (state !== 'owned') return setS({ state, premium: null, library: lib });
      if (!premium.has(gameId)) premium.set(gameId, fetchPremium(gameId).then((r) => (r.ok ? r.payload : null)));
      const p = await premium.get(gameId)!;
      if (live) setS(p ? { state: 'owned', premium: p, library: lib } : { state: 'error', premium: null, library: lib });
    }).catch(() => { library = null; if (live) setS({ state: 'error', premium: null, library: null }); });
    return () => { live = false; };
  }, [active, gameId, tick]);
  return { ...s, retry: reset };
}

/** Call after signing in or out, or a test purchase, so every island on the page checks again. */
export const refreshOwnership = reset;

/**
 * Whether this visitor can tick things off and save favourites for a guide. Always true unless the guide's tracking needs
 * ownership (premium guide in a paywall build), then only for owners. Production builds pass needsGuide=false.
 */
export function useCanTrack(gameId: string, needsGuide: boolean): boolean {
  const own = useOwnership(gameId, needsGuide);
  return !needsGuide || own.state === 'owned';
}

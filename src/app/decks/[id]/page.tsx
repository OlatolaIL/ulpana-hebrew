'use client';

import React, { useEffect } from 'react';
import { useParams, useSearchParams } from 'next/navigation';
import { Layers, Sparkles, Loader2 } from 'lucide-react';
import { extractAttributionFromUrl, persistClientAttribution } from '@/lib/attribution';

export default function DeckDeepLinkPage() {
  const params = useParams();
  const searchParams = useSearchParams();

  useEffect(() => {
    const rawId = params?.id;
    const deckId = rawId ? String(rawId) : 'verbs-alef-1';
    const attr = typeof window !== 'undefined' ? extractAttributionFromUrl(window.location.href) : { promo: null, utmSource: null, utmMedium: null, utmCampaign: null };
    const promo = attr.promo || searchParams.get('promo') || searchParams.get('ref');

    if (typeof window !== 'undefined') {
      persistClientAttribution({ ...attr, promo: promo ? promo.trim().toUpperCase() : null });
      if (promo) {
        try {
          const cleanPromo = promo.trim().toUpperCase();
          localStorage.setItem('ulpana_pending_promo', cleanPromo);
          localStorage.setItem('ulpana_referral_source', cleanPromo);
          localStorage.setItem('ulpana_promo_captured_at', Date.now().toString());
        } catch {}
      }
    }

    const fwd = new URLSearchParams();
    if (promo) fwd.set('promo', promo);
    if (attr.utmSource) fwd.set('utm_source', attr.utmSource);
    if (attr.utmMedium) fwd.set('utm_medium', attr.utmMedium);
    if (attr.utmCampaign) fwd.set('utm_campaign', attr.utmCampaign);
    const qs = fwd.toString();
    const targetUrl = qs
      ? `/?${qs}#decks/${deckId}`
      : `/#decks/${deckId}`;

    window.location.replace(targetUrl);
  }, [params, searchParams]);

  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-zinc-950 text-white p-4">
      <div className="flex flex-col items-center gap-4 text-center max-w-sm">
        <div className="w-16 h-16 rounded-3xl bg-purple-500/20 border border-purple-500/40 flex items-center justify-center text-purple-400 shadow-xl shadow-purple-500/10 animate-pulse">
          <Layers className="w-8 h-8" />
        </div>
        <div>
          <h1 className="text-xl font-bold text-zinc-100 flex items-center justify-center gap-2">
            Тематическая колода <Sparkles className="w-4 h-4 text-amber-400" />
          </h1>
          <p className="text-sm text-zinc-400 mt-1">
            Загрузка словаря и карточек...
          </p>
        </div>
        <div className="flex items-center gap-2 text-xs text-zinc-500 mt-2">
          <Loader2 className="w-4 h-4 animate-spin text-purple-400" />
          <span>Перенаправление в колоду</span>
        </div>
      </div>
    </div>
  );
}

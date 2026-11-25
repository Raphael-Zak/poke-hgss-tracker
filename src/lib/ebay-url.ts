/**
 * Normalise toute URL d'annonce eBay `/itm/<id>` au format
 * `https://www.ebay.fr/itm/<id>?nordt=true&orig_cvip=true`
 * afin d'éviter les redirections vers la fiche catalogue générique (ePID / « Actuellement épuisé »).
 * Les URLs non-eBay (Cardmarket, Vinted, etc.) sont conservées intactes.
 */
export function normalizeEbayItemUrl(
  rawUrl: string | null | undefined,
  fallbackItemId?: string | null
): string | null {
  const trimmed = (rawUrl || '').trim();
  const idFromUrl = trimmed.match(/\/itm\/(?:[^/?#]*\/)?(\d+)/i)?.[1] || null;
  const cleanFallbackId =
    fallbackItemId && /^\d+$/.test(fallbackItemId.trim()) ? fallbackItemId.trim() : null;
  const itemId = idFromUrl || cleanFallbackId;

  if (itemId) {
    return `https://www.ebay.fr/itm/${itemId}?nordt=true&orig_cvip=true`;
  }

  if (!trimmed) return null;

  // Ignorer les URLs catalogue eBay `/p/<epid>` sans ID d'annonce `/itm/`
  if (/ebay\.[a-z.]+\/p\//i.test(trimmed)) {
    return null;
  }

  return trimmed;
}

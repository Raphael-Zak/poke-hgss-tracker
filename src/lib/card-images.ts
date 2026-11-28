// Scans français locaux prioritaires (0 requête CDN, disponibles hors-ligne)
export const LOCAL_CARD_IMAGES: Record<string, string> = {
  'hsp-hgss07': '/cards/hgssp-hgss07.webp',
  'hsp-hgss08': '/cards/hgssp-hgss08.webp',
  'hsp-hgss09': '/cards/hgssp-hgss09.webp',
  'cel25c-107': '/cards/donphan-25ans.webp',
  'cel30c-94': '/cards/ectoplasma-30ans.png',
  'cel30c-99': '/cards/darkrai-cresselia-haut-30ans.png',
  'cel30c-100': '/cards/darkrai-cresselia-bas-30ans.png',
};

export const LOCAL_CARD_IMAGES_BY_NUMBER: Record<string, string> = {
  hgss07: '/cards/hgssp-hgss07.webp',
  hgss08: '/cards/hgssp-hgss08.webp',
  hgss09: '/cards/hgssp-hgss09.webp',
};

export function getLocalCardImageUrl(cardId: string, cardNumber?: string): string | undefined {
  return (
    LOCAL_CARD_IMAGES[cardId.toLowerCase()] ??
    (cardNumber ? LOCAL_CARD_IMAGES_BY_NUMBER[cardNumber.toLowerCase()] : undefined)
  );
}

// URL haute résolution de secours si un scan FR/EN n'est pas encore sur TCGdex
export function getFallbackImageUrl(cardId: string): string {
  if (cardId === 'cel25c-107') return 'https://images.pokemontcg.io/cel25c/107_A_hires.png';
  if (cardId === 'cel30c-94') return 'https://images.pokemontcg.io/hgss4/94_hires.png';
  if (cardId === 'cel30c-99') return 'https://images.pokemontcg.io/hgss4/99_hires.png';
  if (cardId === 'cel30c-100') return 'https://images.pokemontcg.io/hgss4/100_hires.png';
  const [setPart, numPart] = cardId.split('-');
  const formattedNum =
    numPart.toUpperCase().startsWith('HGSS') || numPart.toUpperCase().startsWith('SWSH')
      ? numPart.toUpperCase()
      : numPart;
  return `https://images.pokemontcg.io/${setPart}/${formattedNum}_hires.png`;
}

/**
 * Retourne la chaîne ordonnée et dédupliquée des sources d'image pour une carte :
 * local (/cards/*) -> TCGdex VF -> TCGdex EN -> images.pokemontcg.io
 */
export function getCardImageFallbackChain(card: {
  id: string;
  image_url: string;
  card_number?: string;
}): string[] {
  const candidates: string[] = [];
  const localUrl = getLocalCardImageUrl(card.id, card.card_number);
  if (localUrl) candidates.push(localUrl);
  if (card.image_url) candidates.push(card.image_url);
  if (card.image_url.includes('/fr/')) {
    candidates.push(card.image_url.replace('/fr/', '/en/'));
  }
  candidates.push(getFallbackImageUrl(card.id));

  return Array.from(new Set(candidates));
}

/**
 * Chaîne de fallback séquentielle sans boucle :
 * local (/cards/*.png) -> TCGdex VF -> TCGdex EN -> images.pokemontcg.io
 */
export function handleCardImageError(
  img: HTMLImageElement,
  card: { id: string; image_url: string; card_number?: string }
): void {
  const step = img.dataset.fallbackStep ?? '0';
  const localImageUrl = getLocalCardImageUrl(card.id, card.card_number);
  const enUrl = card.image_url.includes('/fr/')
    ? card.image_url.replace('/fr/', '/en/')
    : null;
  const pokeTcgUrl = getFallbackImageUrl(card.id);

  if (step === '0') {
    if (localImageUrl && img.getAttribute('src') === localImageUrl && card.image_url !== localImageUrl) {
      img.dataset.fallbackStep = '1';
      img.src = card.image_url;
      return;
    }
    if (enUrl && img.src !== enUrl) {
      img.dataset.fallbackStep = '2';
      img.src = enUrl;
      return;
    }
    img.dataset.fallbackStep = '3';
    if (img.src !== pokeTcgUrl) {
      img.src = pokeTcgUrl;
    }
  } else if (step === '1') {
    if (enUrl && img.src !== enUrl) {
      img.dataset.fallbackStep = '2';
      img.src = enUrl;
      return;
    }
    img.dataset.fallbackStep = '3';
    if (img.src !== pokeTcgUrl) {
      img.src = pokeTcgUrl;
    }
  } else if (step === '2') {
    img.dataset.fallbackStep = '3';
    if (img.src !== pokeTcgUrl) {
      img.src = pokeTcgUrl;
    }
  }
}

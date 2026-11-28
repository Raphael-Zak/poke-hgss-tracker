// Scans français locaux prioritaires (0 requête CDN, disponibles hors-ligne)
const LOCAL_CARD_IMAGES: Record<string, string> = {
  'hsp-hgss07': '/cards/hgssp-hgss07.webp',
  'hsp-hgss08': '/cards/hgssp-hgss08.webp',
  'hsp-hgss09': '/cards/hgssp-hgss09.webp',
  'cel30c-94': '/cards/ectoplasma-30ans.png',
  'cel30c-99': '/cards/darkrai-cresselia-haut-30ans.png',
  'cel30c-100': '/cards/darkrai-cresselia-bas-30ans.png',
};

const LOCAL_CARD_IMAGES_BY_NUMBER: Record<string, string> = {
  hgss07: '/cards/hgssp-hgss07.webp',
  hgss08: '/cards/hgssp-hgss08.webp',
  hgss09: '/cards/hgssp-hgss09.webp',
};

function getLocalCardImageUrl(cardId: string, cardNumber?: string): string | undefined {
  return (
    LOCAL_CARD_IMAGES[cardId.toLowerCase()] ??
    (cardNumber ? LOCAL_CARD_IMAGES_BY_NUMBER[cardNumber.toLowerCase()] : undefined)
  );
}

// URL haute résolution de secours si un scan FR/EN n'est pas encore sur TCGdex
function getFallbackImageUrl(cardId: string): string {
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

import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'PokéHGSS Tracker',
    short_name: 'PokéHGSS',
    description:
      'Référencement, suivi de cote financière FR et gestion de ma collection personnelle des 32 cartes Pokémon Prime et 20 cartes Légende.',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    orientation: 'any',
    lang: 'fr',
    background_color: '#050a07',
    theme_color: '#4ade80',
    icons: [
      {
        src: '/pwa-icon/192',
        sizes: '192x192',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: '/pwa-icon/512',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'maskable',
      },
    ],
    shortcuts: [
      {
        name: 'Cartes manquantes',
        short_name: 'Manquantes',
        description: 'Afficher uniquement les cartes manquantes',
        url: '/?owned=MISSING',
      },
      {
        name: 'Cartes Prime',
        short_name: 'Prime',
        description: 'Filtrer sur les 32 cartes Prime',
        url: '/?cat=PRIME',
      },
      {
        name: 'Cartes Légende',
        short_name: 'Légende',
        description: 'Filtrer sur les 20 moitiés Légende',
        url: '/?cat=LEGENDE',
      },
    ],
  };
}

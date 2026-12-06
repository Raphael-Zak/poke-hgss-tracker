import { ImageResponse } from 'next/og';

const ALLOWED_SIZES: Record<string, number> = {
  '192': 192,
  '512': 512,
};

export async function GET(
  _request: Request,
  context: { params: Promise<{ size: string }> }
) {
  const { size: sizeParam } = await context.params;
  const px = ALLOWED_SIZES[sizeParam];

  if (!px) {
    return new Response('Not Found', { status: 404 });
  }

  // Marge de sécurité (~20 % de chaque côté) pour compatibilité icône maskable Android
  const svgSize = Math.round(px * 0.6);

  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: '#050a07',
          backgroundImage:
            'radial-gradient(circle at 50% 45%, rgba(74, 222, 128, 0.22) 0%, rgba(5, 10, 7, 0) 68%)',
        }}
      >
        <svg
          width={svgSize}
          height={svgSize}
          viewBox="0 0 32 32"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
        >
          <path
            d="M13.5 4.5 15.6 10.4a2.5 2.5 0 0 0 1.5 1.5L23 14l-5.9 2.1a2.5 2.5 0 0 0-1.5 1.5L13.5 23.5l-2.1-5.9a2.5 2.5 0 0 0-1.5-1.5L4 14l5.9-2.1a2.5 2.5 0 0 0 1.5-1.5L13.5 4.5Z"
            fill="#4ade80"
            fillOpacity="0.18"
            stroke="#4ade80"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M24.5 4v5"
            stroke="#4ade80"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M27 6.5h-5"
            stroke="#4ade80"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M24 22.5v3"
            stroke="#4ade80"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M25.5 24h-3"
            stroke="#4ade80"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </div>
    ),
    {
      width: px,
      height: px,
      headers: {
        'Cache-Control': 'public, max-age=31536000, immutable',
      },
    }
  );
}

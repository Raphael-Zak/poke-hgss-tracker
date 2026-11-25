import { ImageResponse } from 'next/og';

export const alt =
  'PokéHGSS Tracker — 31 Prime & 20 Moitiés Légende · Suivi de collection & cotes FR';

export const size = {
  width: 1200,
  height: 630,
};

export const contentType = 'image/png';

export default function Image() {
  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          padding: '56px 64px',
          backgroundColor: '#050a07',
          backgroundImage:
            'radial-gradient(circle at 18% 20%, rgba(74, 222, 128, 0.18) 0%, transparent 48%), radial-gradient(circle at 86% 82%, rgba(163, 230, 53, 0.12) 0%, transparent 45%), radial-gradient(circle at 82% 16%, rgba(192, 132, 252, 0.1) 0%, transparent 40%)',
          color: '#e8f2ec',
          fontFamily: 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
        }}
      >
        {/* Bandeau supérieur */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            width: '100%',
          }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '12px',
              padding: '10px 20px',
              borderRadius: '9999px',
              backgroundColor: 'rgba(16, 28, 21, 0.8)',
              border: '1px solid rgba(74, 222, 128, 0.28)',
              fontSize: '18px',
              fontWeight: 700,
              letterSpacing: '0.12em',
              textTransform: 'uppercase',
              color: '#4ade80',
            }}
          >
            <div
              style={{
                width: '10px',
                height: '10px',
                borderRadius: '9999px',
                backgroundColor: '#4ade80',
              }}
            />
            <span>Bloc HeartGold &amp; SoulSilver · FR</span>
          </div>

          <div
            style={{
              display: 'flex',
              fontSize: '20px',
              fontWeight: 600,
              color: '#8ea396',
            }}
          >
            cartes.raphael-zakrzewski.fr
          </div>
        </div>

        {/* Bloc central : Titre & sous-titre */}
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: '22px',
            padding: '44px 48px',
            borderRadius: '32px',
            backgroundColor: 'rgba(16, 28, 21, 0.68)',
            border: '1px solid rgba(74, 222, 128, 0.22)',
          }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'baseline',
              gap: '18px',
              fontSize: '76px',
              fontWeight: 800,
              letterSpacing: '-0.03em',
              lineHeight: 1.05,
            }}
          >
            <span style={{ color: '#e8f2ec' }}>PokéHGSS</span>
            <span style={{ color: '#4ade80' }}>Tracker</span>
          </div>

          <div
            style={{
              display: 'flex',
              fontSize: '30px',
              fontWeight: 500,
              color: '#c6d6cc',
              lineHeight: 1.35,
            }}
          >
            31 Prime &amp; 20 Moitiés Légende · Suivi de collection &amp; cotes FR
          </div>
        </div>

        {/* Pied de carte : Pastilles thématiques */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '16px',
          }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '10px',
              padding: '10px 20px',
              borderRadius: '16px',
              backgroundColor: 'rgba(251, 191, 36, 0.12)',
              border: '1px solid rgba(251, 191, 36, 0.32)',
              color: '#fbbf24',
              fontSize: '20px',
              fontWeight: 700,
            }}
          >
            <span>31 Cartes Prime</span>
          </div>

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '10px',
              padding: '10px 20px',
              borderRadius: '16px',
              backgroundColor: 'rgba(192, 132, 252, 0.12)',
              border: '1px solid rgba(192, 132, 252, 0.32)',
              color: '#c084fc',
              fontSize: '20px',
              fontWeight: 700,
            }}
          >
            <span>20 Moitiés Légende</span>
          </div>

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '10px',
              padding: '10px 20px',
              borderRadius: '16px',
              backgroundColor: 'rgba(74, 222, 128, 0.12)',
              border: '1px solid rgba(74, 222, 128, 0.28)',
              color: '#4ade80',
              fontSize: '20px',
              fontWeight: 700,
            }}
          >
            <span>Master Set · 51 Cartes</span>
          </div>
        </div>
      </div>
    ),
    {
      ...size,
    }
  );
}

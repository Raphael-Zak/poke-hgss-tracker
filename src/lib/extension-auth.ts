import crypto from 'crypto';
import type { NextRequest } from 'next/server';

export interface ExtensionAuthResult {
  ok: boolean;
  status?: number;
  error?: string;
}

/**
 * Vérifie l'en-tête `Authorization: Bearer <token>` en temps constant
 * contre la variable d'environnement serveur `EXTENSION_API_SECRET`.
 */
export function verifyExtensionAuth(req: NextRequest): ExtensionAuthResult {
  const expectedSecret = process.env.EXTENSION_API_SECRET?.trim();
  if (!expectedSecret) {
    return {
      ok: false,
      status: 500,
      error: 'EXTENSION_API_SECRET non configurée côté serveur.',
    };
  }

  const authHeader = req.headers.get('authorization');
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return {
      ok: false,
      status: 401,
      error: 'En-tête Authorization Bearer manquant.',
    };
  }

  const providedToken = authHeader.slice(7).trim();
  if (!providedToken) {
    return {
      ok: false,
      status: 401,
      error: 'Token Bearer vide.',
    };
  }

  const providedDigest = crypto.createHash('sha256').update(providedToken, 'utf8').digest();
  const expectedDigest = crypto.createHash('sha256').update(expectedSecret, 'utf8').digest();

  if (!crypto.timingSafeEqual(providedDigest, expectedDigest)) {
    return {
      ok: false,
      status: 403,
      error: 'Token extension invalide.',
    };
  }

  return { ok: true };
}

export function isPrivateLanOrigin(origin: string): boolean {
  try {
    const url = new URL(origin);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') {
      return false;
    }

    const host = url.hostname.toLowerCase();

    if (host === 'localhost' || host === '127.0.0.1' || host === '::1') {
      return true;
    }

    if (/^10\./.test(host)) {
      return true;
    }

    if (/^192\.168\./.test(host)) {
      return true;
    }

    const match172 = host.match(/^172\.(\d{1,3})\./);
    if (match172) {
      const secondOctet = Number(match172[1]);
      return secondOctet >= 16 && secondOctet <= 31;
    }

    return false;
  } catch {
    return false;
  }
}

function normalizeOriginValue(origin: string): string {
  const trimmed = origin.trim();
  if (!trimmed) return trimmed;
  return trimmed.endsWith('/') ? trimmed.slice(0, -1) : trimmed;
}

function matchesConfiguredOrigin(
  origin: string,
  configuredOrigin: string,
): boolean {
  const normalizedOrigin = normalizeOriginValue(origin);
  const normalizedConfiguredOrigin = normalizeOriginValue(configuredOrigin);

  if (!normalizedConfiguredOrigin) {
    return false;
  }

  if (normalizedOrigin === normalizedConfiguredOrigin) {
    return true;
  }

  if (!normalizedConfiguredOrigin.includes('*')) {
    return false;
  }

  const pattern = new RegExp(
    `^${normalizedConfiguredOrigin
      .replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
      .replace(/\\\*/g, '[^/]+')}$`,
    'i',
  );

  return pattern.test(normalizedOrigin);
}

function matchesAnyConfiguredOrigin(
  origin: string,
  configuredOrigins: string[],
): boolean {
  return configuredOrigins.some((configuredOrigin) =>
    matchesConfiguredOrigin(origin, configuredOrigin),
  );
}

export function isAllowedCorsOrigin(
  origin: string | undefined,
  allowedOrigins: string[],
  devOrigins: string[],
  nodeEnv: string = 'production',
): boolean {
  if (!origin) {
    return true;
  }

  // Always allow explicitly configured origins
  if (matchesAnyConfiguredOrigin(origin, allowedOrigins)) return true;

  // In non-production only: allow dev origins and private LAN
  if (nodeEnv !== 'production') {
    return (
      matchesAnyConfiguredOrigin(origin, devOrigins) ||
      isPrivateLanOrigin(origin)
    );
  }

  // ✅ SÉCURITÉ (production) : on n'autorise plus localhost/IP privées ni les
  // origines de développement par défaut (risque multi-tenant cloud).
  // Exception volontaire : déploiement ON_PREMISE, où les clients accèdent
  // au serveur via une adresse LAN légitime.
  const deploymentMode = (process.env.MEDIQORA_DEPLOYMENT_MODE || '')
    .trim()
    .toUpperCase();
  if (deploymentMode === 'ON_PREMISE' && isPrivateLanOrigin(origin)) {
    return true;
  }

  return false;
}

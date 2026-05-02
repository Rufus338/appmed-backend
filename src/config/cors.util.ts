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
  if (allowedOrigins.includes(origin)) return true;

  // In non-production only: allow dev origins and private LAN
  // ✅ CRIT-01: Never allow LAN/private ranges in production (cloud multi-tenant risk)
  if (nodeEnv !== 'production') {
    return devOrigins.includes(origin) || isPrivateLanOrigin(origin);
  }

  return false;
}

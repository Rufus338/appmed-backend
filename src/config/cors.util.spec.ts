import { isAllowedCorsOrigin, isPrivateLanOrigin } from './cors.util';

describe('cors.util', () => {
  it('accepts localhost with dynamic Flutter web port', () => {
    expect(isPrivateLanOrigin('http://localhost:53670')).toBe(true);
  });

  it('accepts 127.0.0.1 with dynamic port', () => {
    expect(isPrivateLanOrigin('http://127.0.0.1:49152')).toBe(true);
  });

  it('accepts local LAN addresses', () => {
    expect(isPrivateLanOrigin('http://192.168.1.20:3000')).toBe(true);
    expect(isPrivateLanOrigin('http://10.0.2.2:3000')).toBe(true);
    expect(isPrivateLanOrigin('http://172.20.10.5:8080')).toBe(true);
  });

  it('rejects unrelated public origins', () => {
    expect(isPrivateLanOrigin('https://evil.example.com')).toBe(false);
  });

  it('allows known production origins', () => {
    expect(
      isAllowedCorsOrigin(
        'https://app.mediqora.org',
        ['https://app.mediqora.org'],
        [],
      ),
    ).toBe(true);
  });

  it('allows explicit localhost wildcard in production', () => {
    expect(
      isAllowedCorsOrigin(
        'http://localhost:53670',
        ['https://app.mediqora.org', 'http://localhost:*'],
        [],
        'production',
      ),
    ).toBe(true);
  });

  it('allows wildcard subdomains when explicitly configured', () => {
    expect(
      isAllowedCorsOrigin(
        'https://preview.mediqora.org',
        ['https://*.mediqora.org'],
        [],
        'production',
      ),
    ).toBe(true);
  });

  it('rejects localhost in production when not explicitly configured', () => {
    expect(
      isAllowedCorsOrigin(
        'http://localhost:53670',
        ['https://app.mediqora.org'],
        [],
        'production',
      ),
    ).toBe(false);
  });

  it('allows localhost automatically in development', () => {
    expect(
      isAllowedCorsOrigin(
        'http://localhost:53670',
        ['https://app.mediqora.org'],
        ['http://localhost:3000'],
        'development',
      ),
    ).toBe(true);
  });
});

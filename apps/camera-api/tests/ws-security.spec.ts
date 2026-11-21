import { describe, it, expect } from 'vitest';
import { generateWSSecurityCredentials, buildWSSecurityHeader } from '../src/onvif/ws-security';

describe('WS-Security Generation', () => {
  it('should generate valid password digest and nonce with deterministic inputs', () => {
    const fixedNonce = Buffer.from('0123456789abcdef', 'utf-8');
    const fixedCreated = '2026-11-21T12:00:00.000Z';
    const username = 'admin';
    const password = 'secretpassword';

    const creds = generateWSSecurityCredentials(username, password, fixedNonce, fixedCreated);

    expect(creds.username).toBe('admin');
    expect(creds.created).toBe(fixedCreated);
    expect(creds.nonceBase64).toBe(fixedNonce.toString('base64'));
    expect(creds.passwordDigest).toBeDefined();
    expect(creds.passwordDigest.length).toBeGreaterThan(10);

    const header = buildWSSecurityHeader(username, password, fixedNonce, fixedCreated);
    expect(header).toContain('<wsse:Username>admin</wsse:Username>');
    expect(header).toContain(`<wsse:Password Type="http://docs.oasis-open.org/wss/2004/01/oasis-200401-wss-username-token-profile-1.0#PasswordDigest">${creds.passwordDigest}</wsse:Password>`);
    expect(header).toContain(`<wsu:Created>${fixedCreated}</wsu:Created>`);
  });

  it('should generate random credentials when nonces are not supplied', () => {
    const creds1 = generateWSSecurityCredentials('admin', 'pass1');
    const creds2 = generateWSSecurityCredentials('admin', 'pass1');
    expect(creds1.nonceBase64).not.toBe(creds2.nonceBase64);
    expect(creds1.passwordDigest).not.toBe(creds2.passwordDigest);
  });
});

import { randomBytes, createHash } from 'node:crypto';

export interface SecurityCredentials {
  nonceBase64: string;
  created: string;
  passwordDigest: string;
  username: string;
}

export function generateWSSecurityCredentials(username: string, password: string, overrideNonce?: Buffer, overrideCreated?: string): SecurityCredentials {
  const nonceBytes = overrideNonce || randomBytes(16);
  const nonceBase64 = nonceBytes.toString('base64');
  const created = overrideCreated || new Date().toISOString();
  const createdBytes = Buffer.from(created, 'utf-8');
  const passwordBytes = Buffer.from(password, 'utf-8');

  // eslint-disable-next-line sonarjs/hashing -- WS-Security OASIS specification mandates SHA-1 digest for UsernameToken passwords
  const sha1 = createHash('sha1');
  sha1.update(Buffer.concat([nonceBytes, createdBytes, passwordBytes]));
  const passwordDigest = sha1.digest().toString('base64');

  return {
    nonceBase64,
    created,
    passwordDigest,
    username,
  };
}

export function buildWSSecurityHeader(username: string, password: string, overrideNonce?: Buffer, overrideCreated?: string): string {
  const creds = generateWSSecurityCredentials(username, password, overrideNonce, overrideCreated);
  return `
    <wsse:Security xmlns:wsse="http://docs.oasis-open.org/wss/2004/01/oasis-200401-wss-wssecurity-secext-1.0.xsd"
                   xmlns:wsu="http://docs.oasis-open.org/wss/2004/01/oasis-200401-wss-wssecurity-utility-1.0.xsd">
      <wsse:UsernameToken>
        <wsse:Username>${creds.username}</wsse:Username>
        <wsse:Password Type="http://docs.oasis-open.org/wss/2004/01/oasis-200401-wss-username-token-profile-1.0#PasswordDigest">${creds.passwordDigest}</wsse:Password>
        <wsse:Nonce EncodingType="http://docs.oasis-open.org/wss/2004/01/oasis-200401-wss-soap-message-security-1.0#Base64Binary">${creds.nonceBase64}</wsse:Nonce>
        <wsu:Created>${creds.created}</wsu:Created>
      </wsse:UsernameToken>
    </wsse:Security>`.trim();
}

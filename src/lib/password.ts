import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';

const options = { N: 131072, r: 8, p: 1, maxmem: 192 * 1024 * 1024 };
const derive = (password: string, salt: Buffer) => new Promise<Buffer>((resolve, reject) => {
  scrypt(password, salt, 32, options, (error, key) => error ? reject(error) : resolve(key));
});

export async function hashPassword(password: string) {
  const salt = randomBytes(16);
  return ['scrypt-v1', salt.toString('hex'), (await derive(password, salt)).toString('hex')].join(':');
}

export async function verifyPassword(password: string, stored: string | null | undefined) {
  const valid = typeof stored === 'string' && /^scrypt-v1:[a-f0-9]{32}:[a-f0-9]{64}$/.test(stored);
  const [, salt, digest] = valid ? stored.split(':') : ['', '0'.repeat(32), '0'.repeat(64)];
  const key = await derive(password, Buffer.from(salt, 'hex'));
  return timingSafeEqual(key, Buffer.from(digest, 'hex')) && valid;
}

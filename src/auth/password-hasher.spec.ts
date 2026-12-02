import { hashPassword, verifyPassword } from './password-hasher';

describe('password hasher', () => {
  it('verifies the original password and rejects others', async () => {
    const hash = await hashPassword('Demo123!');

    await expect(verifyPassword('Demo123!', hash)).resolves.toBe(true);
    await expect(verifyPassword('demo123!', hash)).resolves.toBe(false);
  });

  it('salts every hash, so equal passwords produce different hashes', async () => {
    expect(await hashPassword('same')).not.toBe(await hashPassword('same'));
  });

  it('rejects malformed stored hashes instead of throwing', async () => {
    await expect(verifyPassword('x', 'plain-text-password')).resolves.toBe(false);
  });
});

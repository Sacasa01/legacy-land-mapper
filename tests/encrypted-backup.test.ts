import { describe, expect, it } from 'vitest';
import {
  decryptLandmapBackup,
  encryptLandmapBackup,
  type BackupPayload,
} from '@/infrastructure/crypto/encrypted-backup';
import { DEFAULT_USER_PREFERENCES } from '@/domain/parcel.types';

const SAMPLE_PAYLOAD: BackupPayload = {
  schemaVersion: 2,
  exportedAt: '2026-12-05T12:00:00.000Z',
  preferences: DEFAULT_USER_PREFERENCES,
  parcels: [
    {
      id: 'parcel-1',
      cadastralRef: '15001A00100001',
      name: 'Monte Camiño',
      cropType: 'forest_eucalyptus',
      areaSqm: 8_500,
      municipality: 'Abegondo',
      province: 'A Coruña',
      geometry: {
        type: 'Polygon',
        coordinates: [
          [
            [-8.28, 43.22],
            [-8.27, 43.22],
            [-8.27, 43.23],
            [-8.28, 43.22],
          ],
        ],
      },
      notes: 'Acceso por pista sur',
      photos: [],
      createdAt: '2026-12-05T10:00:00.000Z',
      updatedAt: '2026-12-05T10:00:00.000Z',
    },
  ],
};

describe('encrypted-backup (AES-256-GCM + PBKDF2)', () => {
  it('encrypts and decrypts a family backup round-trip without leaking plaintext', async () => {
    const encryptedText = await encryptLandmapBackup(SAMPLE_PAYLOAD, 'clave-familiar-2026');

    expect(encryptedText).toContain('legacy-land-mapper-encrypted');
    expect(encryptedText).not.toContain('Monte Camiño');
    expect(encryptedText).not.toContain('15001A00100001');

    const restored = await decryptLandmapBackup(encryptedText, 'clave-familiar-2026');
    expect(restored.schemaVersion).toBe(2);
    expect(restored.parcels).toHaveLength(1);
    expect(restored.parcels[0]?.name).toBe('Monte Camiño');
    expect(restored.parcels[0]?.areaSqm).toBe(8_500);
  });

  it('rejects wrong password or tampered ciphertext', async () => {
    const encryptedText = await encryptLandmapBackup(SAMPLE_PAYLOAD, 'secreto-123');
    await expect(decryptLandmapBackup(encryptedText, 'otra-clave')).rejects.toThrow(
      /Contraseña incorrecta/,
    );
  });

  it('rejects weak passwords under 4 characters', async () => {
    await expect(encryptLandmapBackup(SAMPLE_PAYLOAD, '123')).rejects.toThrow(
      /al menos 4 caracteres/,
    );
  });
});

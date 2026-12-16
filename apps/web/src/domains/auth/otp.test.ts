import { describe, expect, it, vi } from 'vitest';

const { transaction, send, deleteWhere } = vi.hoisted(() => ({
  transaction: vi.fn(),
  send: vi.fn(),
  deleteWhere: vi.fn(),
}));
vi.mock('@/lib/db', () => ({ db: { transaction, delete: () => ({ where: deleteWhere }) } }));
vi.mock('@/lib/sms/sms', () => ({ getSmsSender: () => ({ send }) }));

const { generateOtpCode, hashOtp, issueOtp } = await import('./otp');

describe('OTP codes', () => {
  it('are 6 digits, zero-padded', () => {
    for (let i = 0; i < 200; i += 1) expect(generateOtpCode()).toMatch(/^\d{6}$/);
  });

  it('hash deterministically, bound to both phone and secret', () => {
    const secret = 'x'.repeat(40);
    const h = hashOtp('+923001234567', '123456', secret);
    expect(hashOtp('+923001234567', '123456', secret)).toBe(h);
    expect(hashOtp('+923331234567', '123456', secret)).not.toBe(h);
    expect(hashOtp('+923001234567', '123457', secret)).not.toBe(h);
    expect(hashOtp('+923001234567', '123456', 'y'.repeat(40))).not.toBe(h);
    expect(h).not.toContain('123456');
  });

  it('sends the code without logging the phone number or OTP', async () => {
    const updateWhere = vi.fn().mockResolvedValue(undefined);
    const insertValues = vi
      .fn()
      .mockReturnValue({ returning: vi.fn().mockResolvedValue([{ id: 'challenge-1' }]) });
    transaction.mockImplementation(async (callback) =>
      callback({
        update: () => ({ set: () => ({ where: updateWhere }) }),
        insert: () => ({ values: insertValues }),
      }),
    );
    send.mockResolvedValue(undefined);
    const log = vi.spyOn(console, 'log').mockImplementation(() => {});
    try {
      await issueOtp('+923001234567', null);
      expect(send).toHaveBeenCalledWith('+923001234567', expect.stringMatching(/\b\d{6}\b/));
      // Merge (2026-11-10): HEAD's issueOtp logs a masked-phone line
      // ("Issuing OTP for +92300***4567 (expires in 300s)") by design —
      // the rule is that no log line carries the full phone number or
      // the code itself, not that nothing is logged at all.
      const logged = log.mock.calls.flat().map(String).join('\n');
      expect(logged).not.toContain('+923001234567');
      expect(logged).not.toMatch(/\b\d{6}\b/);
    } finally {
      log.mockRestore();
    }
  });

  it('removes the challenge and reports SMS unavailable (503) when the text fails', async () => {
    const updateWhere = vi.fn().mockResolvedValue(undefined);
    const insertValues = vi
      .fn()
      .mockReturnValue({ returning: vi.fn().mockResolvedValue([{ id: 'challenge-1' }]) });
    transaction.mockImplementation(async (callback) =>
      callback({
        update: () => ({ set: () => ({ where: updateWhere }) }),
        insert: () => ({ values: insertValues }),
      }),
    );
    deleteWhere.mockResolvedValue(undefined);
    send.mockRejectedValue(new Error('SMS_PROVIDER=console cannot be used in production'));
    await expect(issueOtp('+923001234567', null)).rejects.toMatchObject({
      name: 'SmsUnavailableError',
      status: 503,
      code: 'SERVICE_UNAVAILABLE',
    });
    expect(deleteWhere).toHaveBeenCalled();
  });
});

import { jest } from '@jest/globals';
import { ConfigService } from '@nestjs/config';

type AnyFn = (...args: any[]) => any;

const sendMailMock = jest.fn<AnyFn>();
const createTransportMock = jest.fn<AnyFn>();
const createTestAccountMock = jest.fn<AnyFn>();
const getTestMessageUrlMock = jest.fn<AnyFn>();

jest.unstable_mockModule('nodemailer', () => ({
  createTransport: createTransportMock,
  createTestAccount: createTestAccountMock,
  getTestMessageUrl: getTestMessageUrlMock,
  default: {
    createTransport: createTransportMock,
    createTestAccount: createTestAccountMock,
    getTestMessageUrl: getTestMessageUrlMock,
  },
}));

const { MailService } = await import('./mail.service');

function buildConfig(values: Record<string, string | undefined>): ConfigService {
  return {
    get: jest.fn((key: string) => values[key]),
  } as unknown as ConfigService;
}

describe('MailService', () => {
  let service: InstanceType<typeof MailService>;

  beforeEach(() => {
    jest.clearAllMocks();
    sendMailMock.mockResolvedValue({ messageId: 'msg-1' });
    createTransportMock.mockReturnValue({ sendMail: sendMailMock });
    createTestAccountMock.mockResolvedValue({
      user: 'ethereal@example.com',
      pass: 'ethereal-pass',
      smtp: { host: 'smtp.ethereal.email', port: 587, secure: false },
    });
    getTestMessageUrlMock.mockReturnValue(false);

    service = new MailService(
      buildConfig({
        SMTP_HOST: 'smtp.voya.test',
        SMTP_PORT: '587',
        SMTP_USER: 'mailer',
        SMTP_PASS: 'secret',
        SMTP_FROM: 'Voya Travel <no-reply@voya.travel>',
        FRONTEND_URL: 'https://voya-travel-pi.vercel.app/',
        NODE_ENV: 'test',
      }),
    );
  });

  it('sends SMTP email and returns messageId when SMTP_HOST is configured', async () => {
    const res = await service.sendMail({
      to: 'u@voya.test',
      subject: 'Hi',
      text: 'Hi',
      html: '<p>Hi</p>',
    });

    expect(createTransportMock).toHaveBeenCalledWith(
      expect.objectContaining({
        host: 'smtp.voya.test',
        port: 587,
        secure: false,
        auth: { user: 'mailer', pass: 'secret' },
        connectionTimeout: 10_000,
        greetingTimeout: 10_000,
        socketTimeout: 15_000,
      }),
    );
    expect(res).toEqual({ sent: true, messageId: 'msg-1', previewUrl: undefined });
  });

  it('never throws when transport fails; logs and returns sent=false', async () => {
    sendMailMock.mockRejectedValueOnce(new Error('SMTP timeout'));
    await expect(
      service.sendMail({ to: 'u@voya.test', subject: 'Hi', text: 'x', html: '<p>x</p>' }),
    ).resolves.toEqual({ sent: false });
  });

  it('resolves relative linkUrl against FRONTEND_URL and skips @accounts.invalid synthetic emails', async () => {
    await service.sendNotificationEmail('u@voya.test', {
      title: 'Confirmed <script>alert(1)</script>',
      message: 'Ready & set',
      linkUrl: '/bookings/flights/123',
    });

    expect(sendMailMock).toHaveBeenCalledWith(
      expect.objectContaining({
        to: 'u@voya.test',
        html: expect.stringContaining(
          'https://voya-travel-pi.vercel.app/bookings/flights/123',
        ),
      }),
    );
    const callArg = sendMailMock.mock.calls[0][0] as { html: string };
    expect(callArg.html).not.toContain('<script>');
    expect(callArg.html).toContain('&lt;script&gt;');
    expect(callArg.html).toContain('Ready &amp; set');

    sendMailMock.mockClear();
    await service.sendNotificationEmail('deleted+abc@accounts.invalid', {
      title: 'x',
      message: 'y',
    });
    expect(sendMailMock).not.toHaveBeenCalled();
  });

  it('builds moderator invitation with provider name, temporary password, and login URL', async () => {
    await service.sendModeratorInvitation({
      to: 'mod@voya.test',
      name: 'Nadia',
      role: 'AIRLINE_MODERATOR',
      providerName: 'Qatar Airways',
      temporaryPassword: 'TempPass123',
      loginUrl: 'https://voya-travel-pi.vercel.app/login',
    });

    expect(sendMailMock).toHaveBeenCalledWith(
      expect.objectContaining({
        to: 'mod@voya.test',
        subject: expect.stringContaining('Qatar Airways'),
        text: expect.stringContaining('TempPass123'),
        html: expect.stringContaining('https://voya-travel-pi.vercel.app/login'),
      }),
    );
  });

  it('sends verification and password reset emails with expected links and expiry', async () => {
    await service.sendVerificationEmail({
      to: 'new@voya.test',
      name: 'Layla',
      verifyUrl: 'https://voya-travel-pi.vercel.app/verify-email?token=abc',
    });

    expect(sendMailMock).toHaveBeenCalledWith(
      expect.objectContaining({
        to: 'new@voya.test',
        text: expect.stringContaining(
          'https://voya-travel-pi.vercel.app/verify-email?token=abc',
        ),
        html: expect.stringContaining('Layla'),
      }),
    );

    sendMailMock.mockClear();
    await service.sendPasswordResetEmail({
      to: 'new@voya.test',
      name: 'Layla',
      resetUrl: 'https://voya-travel-pi.vercel.app/reset-password?token=xyz',
      expiresMinutes: 30,
    });

    expect(sendMailMock).toHaveBeenCalledWith(
      expect.objectContaining({
        to: 'new@voya.test',
        text: expect.stringContaining('30'),
        html: expect.stringContaining(
          'https://voya-travel-pi.vercel.app/reset-password?token=xyz',
        ),
      }),
    );
  });

  it('uses Ethereal lazily in non-production when SMTP_HOST is omitted', async () => {
    getTestMessageUrlMock.mockReturnValueOnce('https://ethereal.email/message/preview-1');
    const devService = new MailService(
      buildConfig({
        NODE_ENV: 'development',
        FRONTEND_URL: 'http://localhost:3000',
      }),
    );

    const res = await devService.sendMail({
      to: 'dev@voya.test',
      subject: 'Hello',
      text: 'Hello',
      html: '<p>Hello</p>',
    });

    expect(createTestAccountMock).toHaveBeenCalledTimes(1);
    expect(res).toEqual({
      sent: true,
      messageId: 'msg-1',
      previewUrl: 'https://ethereal.email/message/preview-1',
    });
  });

  it('warns once and returns sent=false in production when SMTP_HOST is omitted', async () => {
    const prodService = new MailService(
      buildConfig({
        NODE_ENV: 'production',
        FRONTEND_URL: 'https://voya-travel-pi.vercel.app',
      }),
    );

    const res1 = await prodService.sendMail({
      to: 'u@voya.test',
      subject: 'Hi',
      text: 'Hi',
      html: '<p>Hi</p>',
    });
    const res2 = await prodService.sendMail({
      to: 'u@voya.test',
      subject: 'Hi 2',
      text: 'Hi 2',
      html: '<p>Hi 2</p>',
    });

    expect(createTestAccountMock).not.toHaveBeenCalled();
    expect(sendMailMock).not.toHaveBeenCalled();
    expect(res1).toEqual({ sent: false });
    expect(res2).toEqual({ sent: false });
  });

  it('sends over HTTPS via Mailtrap Sandbox API when MAILTRAP_API_TOKEN and MAILTRAP_INBOX_ID are set', async () => {
    const origFetch = global.fetch;
    const fetchMock = jest.fn<AnyFn>().mockResolvedValue({
      ok: true,
      json: async () => ({ success: true, message_ids: ['mt-123'] }),
    });
    global.fetch = fetchMock as unknown as typeof fetch;

    try {
      const mtService = new MailService(
        buildConfig({
          MAILTRAP_API_TOKEN: 'tok_test',
          MAILTRAP_INBOX_ID: '5088645',
          SMTP_FROM: 'Voya Travel <no-reply@voya.travel>',
          NODE_ENV: 'production',
        }),
      );

      const res = await mtService.sendMail({
        to: 'new@voya.test',
        subject: 'Verify email',
        text: 'Verify link',
        html: '<p>Verify link</p>',
      });

      expect(res).toEqual({ sent: true, messageId: 'mt-123' });
      expect(sendMailMock).not.toHaveBeenCalled();
      expect(fetchMock).toHaveBeenCalledWith(
        'https://sandbox.api.mailtrap.io/api/send/5088645',
        expect.objectContaining({
          method: 'POST',
          headers: expect.objectContaining({
            Authorization: 'Bearer tok_test',
          }),
        }),
      );
    } finally {
      global.fetch = origFetch;
    }
  });

  it('retries once on Mailtrap Sandbox 429 rate-limit response', async () => {
    const origFetch = global.fetch;
    const fetchMock = jest
      .fn<AnyFn>()
      .mockResolvedValueOnce({
        ok: false,
        status: 429,
        headers: { get: () => '1' },
        text: async () => 'Too many emails per second',
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({ success: true, message_ids: ['mt-retry-1'] }),
      });
    global.fetch = fetchMock as unknown as typeof fetch;

    try {
      const mtService = new MailService(
        buildConfig({
          MAILTRAP_API_TOKEN: 'tok_test',
          MAILTRAP_INBOX_ID: '5088645',
          NODE_ENV: 'test',
        }),
      );
      const res = await mtService.sendMail({
        to: 'retry@voya.test',
        subject: 'Reset password',
        text: 'Link',
        html: '<p>Link</p>',
      });
      expect(res).toEqual({ sent: true, messageId: 'mt-retry-1' });
      expect(fetchMock).toHaveBeenCalledTimes(2);
    } finally {
      global.fetch = origFetch;
    }
  });
});

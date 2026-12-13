import { Injectable, Logger, Optional } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as nodemailer from 'nodemailer';
import type { Transporter } from 'nodemailer';

export interface SendMailInput {
  to: string;
  subject: string;
  text: string;
  html: string;
}

export interface SendMailResult {
  sent: boolean;
  messageId?: string;
  previewUrl?: string;
}

export interface NotificationEmailPayload {
  title: string;
  message: string;
  linkUrl?: string;
}

export interface ModeratorInvitationInput {
  to: string;
  name: string;
  role: 'AIRLINE_MODERATOR' | 'HOTEL_MODERATOR';
  providerName: string;
  temporaryPassword: string;
  loginUrl: string;
}

export interface VerificationEmailInput {
  to: string;
  name: string;
  verifyUrl: string;
}

export interface PasswordResetEmailInput {
  to: string;
  name: string;
  resetUrl: string;
  expiresMinutes: number;
}

const DEFAULT_SMTP_FROM = 'Voya Travel <no-reply@voya.travel>';
const DEFAULT_FRONTEND_URL = 'http://localhost:3000';
const SMTP_TIMEOUTS = {
  connectionTimeout: 10_000,
  greetingTimeout: 10_000,
  socketTimeout: 15_000,
};

@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);
  private transporter: Transporter | null = null;
  private transporterInitPromise: Promise<Transporter | null> | null = null;
  private usingEthereal = false;
  private warnedMissingSmtp = false;
  private mailtrapQueue: Promise<unknown> = Promise.resolve();
  private lastMailtrapSentAt = 0;

  constructor(@Optional() private readonly configService?: ConfigService) {}

  async sendMail(input: SendMailInput): Promise<SendMailResult> {
    const recipient = input.to?.trim() ?? '';
    if (this.isSyntheticOrEmptyAddress(recipient)) {
      return { sent: false };
    }

    const from = this.getConfig('SMTP_FROM')?.trim() || DEFAULT_SMTP_FROM;
    const mailtrapToken = this.getConfig('MAILTRAP_API_TOKEN')?.trim();
    const mailtrapInboxId = this.getConfig('MAILTRAP_INBOX_ID')?.trim();

    if (mailtrapToken && mailtrapInboxId) {
      return this.sendViaMailtrapSandbox({
        token: mailtrapToken,
        inboxId: mailtrapInboxId,
        from,
        to: recipient,
        subject: input.subject,
        text: input.text,
        html: input.html,
      });
    }

    const transporter = await this.getTransporter();
    if (!transporter) {
      return { sent: false };
    }

    try {
      const info = await transporter.sendMail({
        from,
        to: recipient,
        subject: input.subject,
        text: input.text,
        html: input.html,
      });

      const rawPreview = this.usingEthereal
        ? nodemailer.getTestMessageUrl(info)
        : false;
      const previewUrl =
        typeof rawPreview === 'string' && rawPreview.length > 0
          ? rawPreview
          : undefined;

      if (previewUrl) {
        this.logger.log(`Ethereal email preview for ${recipient}: ${previewUrl}`);
      }

      return {
        sent: true,
        messageId: info?.messageId,
        previewUrl,
      };
    } catch (error: any) {
      this.logger.error(
        `Failed to send email to ${recipient}: ${error?.message ?? 'Unknown transport error'}`,
      );
      return { sent: false };
    }
  }

  private parseFromAddress(rawFrom: string): { email: string; name?: string } {
    const match = /^(.+?)\s*<([^>]+)>$/.exec(rawFrom.trim());
    if (match) {
      const name = match[1].trim().replace(/^["']|["']$/g, '');
      const email = match[2].trim();
      return name ? { email, name } : { email };
    }
    return { email: rawFrom.trim() || 'no-reply@voya.travel' };
  }

  private async sendViaMailtrapSandbox(input: {
    token: string;
    inboxId: string;
    from: string;
    to: string;
    subject: string;
    text: string;
    html: string;
  }): Promise<SendMailResult> {
    const run = async (): Promise<SendMailResult> => {
      const endpoint = `https://sandbox.api.mailtrap.io/api/send/${encodeURIComponent(input.inboxId)}`;
      const payload = JSON.stringify({
        from: this.parseFromAddress(input.from),
        to: [{ email: input.to }],
        subject: input.subject,
        text: input.text,
        html: input.html,
      });

      const minGapMs =
        this.getConfig('NODE_ENV') === 'test' ? 0 : 1_500;
      const elapsed = Date.now() - this.lastMailtrapSentAt;
      if (minGapMs > 0 && elapsed < minGapMs) {
        await new Promise((resolve) => setTimeout(resolve, minGapMs - elapsed));
      }

      const maxAttempts = 2;
      for (let attempt = 1; attempt <= maxAttempts; attempt++) {
        try {
          const res = await fetch(endpoint, {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${input.token}`,
              'Content-Type': 'application/json',
            },
            body: payload,
            signal: AbortSignal.timeout(15_000),
          });

          if (res.status === 429 && attempt < maxAttempts) {
            const retryAfterSec = Number(res.headers?.get?.('retry-after') ?? 0);
            const backoffMs =
              this.getConfig('NODE_ENV') === 'test'
                ? 5
                : Math.min(12_000, Math.max(3_000, (retryAfterSec || 10) * 1_000));
            this.logger.warn(
              `Mailtrap Sandbox rate-limited (429) for ${input.to}; retrying in ${backoffMs}ms`,
            );
            await new Promise((resolve) => setTimeout(resolve, backoffMs));
            continue;
          }

          if (!res.ok) {
            const errText = await res.text().catch(() => '');
            this.logger.error(
              `Mailtrap Sandbox API failed (${res.status}) for ${input.to}: ${errText.slice(0, 200)}`,
            );
            return { sent: false };
          }

          this.lastMailtrapSentAt = Date.now();
          const data = (await res.json().catch(() => null)) as {
            message_ids?: string[];
          } | null;
          return {
            sent: true,
            messageId: data?.message_ids?.[0],
          };
        } catch (error: any) {
          this.logger.error(
            `Failed to send email via Mailtrap Sandbox API to ${input.to}: ${error?.message ?? 'Unknown error'}`,
          );
          return { sent: false };
        }
      }

      return { sent: false };
    };

    const next = this.mailtrapQueue.then(run, run);
    this.mailtrapQueue = next.catch(() => undefined);
    return next;
  }

  async sendNotificationEmail(
    to: string,
    payload: NotificationEmailPayload,
  ): Promise<void> {
    if (this.isSyntheticOrEmptyAddress(to)) {
      return;
    }

    const title = payload.title.trim();
    const message = payload.message.trim();
    const resolvedLink = this.resolveLinkUrl(payload.linkUrl);

    const textLines = [title, '', message];
    if (resolvedLink) {
      textLines.push('', `View details: ${resolvedLink}`);
    }

    const html = this.renderLayout({
      heading: title,
      bodyHtml: `<p style="margin:0 0 16px;color:#334155;font-size:15px;line-height:1.6;">${this.escapeHtml(message)}</p>`,
      ctaLabel: resolvedLink ? 'View details' : undefined,
      ctaUrl: resolvedLink,
    });

    await this.sendMail({
      to,
      subject: title,
      text: textLines.join('\n'),
      html,
    });
  }

  async sendModeratorInvitation(input: ModeratorInvitationInput): Promise<void> {
    const roleLabel =
      input.role === 'AIRLINE_MODERATOR'
        ? 'Airline Moderator'
        : 'Hotel Moderator';
    const safeName = this.escapeHtml(input.name);
    const safeProvider = this.escapeHtml(input.providerName);
    const safeTempPassword = this.escapeHtml(input.temporaryPassword);
    const resolvedLoginUrl =
      this.resolveLinkUrl(input.loginUrl) ?? input.loginUrl;

    const subject = `Your Voya ${roleLabel} invitation for ${input.providerName}`;
    const text = [
      `Hello ${input.name},`,
      '',
      `You have been invited to join Voya as a ${roleLabel} for ${input.providerName}.`,
      '',
      `Email: ${input.to}`,
      `Temporary password: ${input.temporaryPassword}`,
      `Sign in: ${resolvedLoginUrl}`,
      '',
      'You will be prompted to change your temporary password on your first sign-in.',
    ].join('\n');

    const bodyHtml = [
      `<p style="margin:0 0 16px;color:#334155;font-size:15px;line-height:1.6;">Hello ${safeName},</p>`,
      `<p style="margin:0 0 16px;color:#334155;font-size:15px;line-height:1.6;">You have been invited to join Voya as a <strong>${roleLabel}</strong> for <strong>${safeProvider}</strong>.</p>`,
      `<div style="margin:0 0 20px;padding:16px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;font-size:14px;color:#0f172a;line-height:1.6;">`,
      `<div><strong>Email:</strong> ${this.escapeHtml(input.to)}</div>`,
      `<div><strong>Temporary password:</strong> <code style="font-family:monospace;">${safeTempPassword}</code></div>`,
      `</div>`,
      `<p style="margin:0 0 16px;color:#475569;font-size:14px;line-height:1.6;">You will be asked to set a new password when you first sign in.</p>`,
    ].join('');

    const html = this.renderLayout({
      heading: `Welcome to Voya, ${input.name}`,
      bodyHtml,
      ctaLabel: 'Sign in to Voya',
      ctaUrl: resolvedLoginUrl,
    });

    await this.sendMail({
      to: input.to,
      subject,
      text,
      html,
    });
  }

  async sendVerificationEmail(input: VerificationEmailInput): Promise<void> {
    const safeName = this.escapeHtml(input.name);
    const resolvedVerifyUrl =
      this.resolveLinkUrl(input.verifyUrl) ?? input.verifyUrl;

    const subject = 'Verify your Voya email address';
    const text = [
      `Hello ${input.name},`,
      '',
      'Please verify your email address to activate your Voya account:',
      resolvedVerifyUrl,
      '',
      'If you did not create a Voya account, you can safely ignore this email.',
    ].join('\n');

    const bodyHtml = [
      `<p style="margin:0 0 16px;color:#334155;font-size:15px;line-height:1.6;">Hello ${safeName},</p>`,
      `<p style="margin:0 0 16px;color:#334155;font-size:15px;line-height:1.6;">Please confirm your email address to complete your Voya account setup.</p>`,
    ].join('');

    const html = this.renderLayout({
      heading: 'Verify your email address',
      bodyHtml,
      ctaLabel: 'Verify email',
      ctaUrl: resolvedVerifyUrl,
      footerNote:
        'If you did not create a Voya account, you can safely ignore this message.',
    });

    await this.sendMail({
      to: input.to,
      subject,
      text,
      html,
    });
  }

  async sendPasswordResetEmail(input: PasswordResetEmailInput): Promise<void> {
    const safeName = this.escapeHtml(input.name);
    const resolvedResetUrl =
      this.resolveLinkUrl(input.resetUrl) ?? input.resetUrl;

    const subject = 'Reset your Voya password';
    const text = [
      `Hello ${input.name},`,
      '',
      'We received a request to reset your Voya account password.',
      `Reset your password: ${resolvedResetUrl}`,
      '',
      `This link expires in ${input.expiresMinutes} minutes.`,
      'If you did not request a password reset, you can safely ignore this email.',
    ].join('\n');

    const bodyHtml = [
      `<p style="margin:0 0 16px;color:#334155;font-size:15px;line-height:1.6;">Hello ${safeName},</p>`,
      `<p style="margin:0 0 16px;color:#334155;font-size:15px;line-height:1.6;">We received a request to reset your Voya password. Use the button below to choose a new password. This link expires in <strong>${input.expiresMinutes} minutes</strong>.</p>`,
    ].join('');

    const html = this.renderLayout({
      heading: 'Reset your password',
      bodyHtml,
      ctaLabel: 'Reset password',
      ctaUrl: resolvedResetUrl,
      footerNote:
        'If you did not request a password reset, no changes have been made to your account.',
    });

    await this.sendMail({
      to: input.to,
      subject,
      text,
      html,
    });
  }

  private getConfig(key: string): string | undefined {
    return this.configService
      ? this.configService.get<string>(key)
      : process.env[key];
  }

  private isSyntheticOrEmptyAddress(email: string): boolean {
    const trimmed = email?.trim().toLowerCase() ?? '';
    return trimmed.length === 0 || trimmed.endsWith('@accounts.invalid');
  }

  private resolveLinkUrl(linkUrl?: string): string | undefined {
    const trimmed = linkUrl?.trim();
    if (!trimmed) {
      return undefined;
    }

    if (/^https?:\/\//i.test(trimmed)) {
      return trimmed;
    }

    if (trimmed.startsWith('/')) {
      const baseUrl = (
        this.getConfig('FRONTEND_URL')?.trim() || DEFAULT_FRONTEND_URL
      ).replace(/\/+$/, '');
      return `${baseUrl}${trimmed}`;
    }

    return undefined;
  }

  private async getTransporter(): Promise<Transporter | null> {
    if (this.transporter) {
      return this.transporter;
    }

    if (this.transporterInitPromise) {
      return this.transporterInitPromise;
    }

    this.transporterInitPromise = this.initializeTransporter();
    const result = await this.transporterInitPromise;
    if (!result) {
      this.transporterInitPromise = null;
    }
    return result;
  }

  private async initializeTransporter(): Promise<Transporter | null> {
    const host = this.getConfig('SMTP_HOST')?.trim();
    if (host) {
      const parsedPort = Number.parseInt(
        this.getConfig('SMTP_PORT') ?? '587',
        10,
      );
      const port = Number.isFinite(parsedPort) && parsedPort > 0 ? parsedPort : 587;
      const secureConfig = this.getConfig('SMTP_SECURE')?.trim().toLowerCase();
      const secure =
        secureConfig === 'true'
          ? true
          : secureConfig === 'false'
            ? false
            : port === 465;

      const user = this.getConfig('SMTP_USER')?.trim();
      const pass = this.getConfig('SMTP_PASS');

      this.usingEthereal = false;
      this.transporter = nodemailer.createTransport({
        host,
        port,
        secure,
        ...(user ? { auth: { user, pass: pass ?? '' } } : {}),
        ...SMTP_TIMEOUTS,
      });
      return this.transporter;
    }

    const nodeEnv = (this.getConfig('NODE_ENV') ?? 'development').trim();
    if (nodeEnv === 'production') {
      if (!this.warnedMissingSmtp) {
        this.warnedMissingSmtp = true;
        this.logger.warn(
          'SMTP_HOST is not configured in production; outgoing emails are disabled.',
        );
      }
      return null;
    }

    try {
      const account = await nodemailer.createTestAccount();
      this.usingEthereal = true;
      this.transporter = nodemailer.createTransport({
        host: account.smtp.host,
        port: account.smtp.port,
        secure: account.smtp.secure,
        auth: {
          user: account.user,
          pass: account.pass,
        },
        ...SMTP_TIMEOUTS,
      });
      return this.transporter;
    } catch (error: any) {
      this.logger.warn(
        `Failed to initialize Ethereal test mail account: ${error?.message ?? 'Unknown error'}`,
      );
      return null;
    }
  }

  private escapeHtml(value: string): string {
    return value
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  private renderLayout(options: {
    heading: string;
    bodyHtml: string;
    ctaLabel?: string;
    ctaUrl?: string;
    footerNote?: string;
  }): string {
    const safeHeading = this.escapeHtml(options.heading);
    const ctaBlock =
      options.ctaLabel && options.ctaUrl
        ? `<div style="margin:24px 0 8px;"><a href="${this.escapeHtml(options.ctaUrl)}" style="display:inline-block;padding:12px 24px;background:#0f172a;color:#ffffff;text-decoration:none;border-radius:8px;font-weight:600;font-size:14px;">${this.escapeHtml(options.ctaLabel)}</a></div>`
        : '';
    const footerBlock = options.footerNote
      ? `<p style="margin:24px 0 0;color:#64748b;font-size:12px;line-height:1.5;">${this.escapeHtml(options.footerNote)}</p>`
      : '';

    return [
      '<!doctype html>',
      '<html>',
      '<body style="margin:0;padding:24px;background:#f8fafc;font-family:-apple-system,BlinkMacSystemFont,\'Segoe UI\',Roboto,Helvetica,Arial,sans-serif;">',
      '<div style="max-width:560px;margin:0 auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:12px;padding:32px;">',
      '<div style="font-size:13px;font-weight:700;letter-spacing:0.12em;text-transform:uppercase;color:#0f172a;margin-bottom:20px;">Voya</div>',
      `<h1 style="margin:0 0 16px;font-size:20px;line-height:1.3;color:#0f172a;">${safeHeading}</h1>`,
      options.bodyHtml,
      ctaBlock,
      footerBlock,
      '</div>',
      '</body>',
      '</html>',
    ].join('');
  }
}

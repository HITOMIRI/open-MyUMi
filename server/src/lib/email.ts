import nodemailer from 'nodemailer';
import type { FastifyBaseLogger } from 'fastify';

import type { ServerConfig } from '../config.js';

export interface EmailService {
  sendVerification(email: string, token: string): Promise<void>;
  sendPasswordReset(email: string, token: string): Promise<void>;
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (char) => {
    const entities: Record<string, string> = {
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;',
    };
    return entities[char] ?? char;
  });
}

export function createEmailService(
  config: ServerConfig,
  logger?: FastifyBaseLogger,
): EmailService {
  if (!config.smtpUrl) {
    return {
      async sendVerification(email, token) {
        logger?.info(
          { event: 'email_fallback', kind: 'verification', email },
          `verification ${config.publicBaseUrl}/verify-email?token=${token}`,
        );
      },
      async sendPasswordReset(email, token) {
        logger?.info(
          { event: 'email_fallback', kind: 'reset', email },
          `reset ${config.publicBaseUrl}/reset-password?token=${token}`,
        );
      },
    };
  }

  const transporter = nodemailer.createTransport(config.smtpUrl);
  return {
    async sendVerification(email, token) {
      const link = `${config.publicBaseUrl}/verify-email?token=${encodeURIComponent(token)}`;
      await transporter.sendMail({
        from: config.smtpFrom,
        to: email,
        subject: 'MyUMi 邮箱验证',
        text: `请打开以下链接完成 MyUMi 邮箱验证：\n${link}`,
        html: `<p>请打开以下链接完成 MyUMi 邮箱验证：</p><p><a href="${escapeHtml(link)}">${escapeHtml(link)}</a></p>`,
      });
    },
    async sendPasswordReset(email, token) {
      const link = `${config.publicBaseUrl}/reset-password?token=${encodeURIComponent(token)}`;
      await transporter.sendMail({
        from: config.smtpFrom,
        to: email,
        subject: 'MyUMi 密码重置',
        text: `请打开以下链接重置 MyUMi 密码：\n${link}`,
        html: `<p>请打开以下链接重置 MyUMi 密码：</p><p><a href="${escapeHtml(link)}">${escapeHtml(link)}</a></p>`,
      });
    },
  };
}

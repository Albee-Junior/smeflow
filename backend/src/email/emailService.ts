import { randomUUID } from 'node:crypto'
import nodemailer, { type Transporter } from 'nodemailer'
import type { AppConfig } from '../config.js'

export interface AuthEmail {
  id: string
  to: string
  subject: string
  text: string
  html: string
}

export interface EmailService {
  send(message: Omit<AuthEmail, 'id'>): Promise<void>
  getDevelopmentMessage?(id: string): AuthEmail | undefined
}

export function createEmailService(config: AppConfig): EmailService {
  if (config.NODE_ENV !== 'production') {
    const messages = new Map<string, AuthEmail>()
    return {
      async send(message) {
        const id = randomUUID()
        messages.set(id, { id, ...message })
        console.info(`Development email prepared (id=${id}, recipient=${message.to}, subject=${message.subject}).`)
      },
      getDevelopmentMessage(id) {
        return messages.get(id)
      },
    }
  }

  const transport: Transporter = nodemailer.createTransport({
    host: config.SMTP_HOST,
    port: config.SMTP_PORT,
    secure: config.SMTP_SECURE,
    auth: { user: config.SMTP_USER, pass: config.SMTP_PASSWORD },
  })
  return {
    async send(message) {
      await transport.sendMail({ from: config.EMAIL_FROM, ...message })
    },
  }
}

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (character) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  })[character] ?? character)
}

export function verificationEmail(fullName: string, link: string): Omit<AuthEmail, 'id' | 'to'> {
  const safeName = escapeHtml(fullName)
  return {
    subject: 'Verify your SMEFlow email',
    text: `Hello ${fullName},\n\nVerify your email address by opening this link. It expires in 24 hours:\n${link}\n\nIf you did not create an account, you can ignore this message.`,
    html: `<div style="font-family:Inter,Arial,sans-serif;background:#080d19;color:#e2e8f0;padding:32px"><div style="max-width:560px;margin:auto;background:#172235;border:1px solid #263449;border-radius:12px;padding:28px"><p style="color:#60a5fa;font-size:12px;font-weight:700">SMEFLOW</p><h1 style="font-size:24px">Verify your email</h1><p>Hello ${safeName}, confirm this email address to activate your SMEFlow account.</p><p><a href="${escapeHtml(link)}" style="display:inline-block;background:#2563eb;color:#fff;text-decoration:none;padding:12px 18px;border-radius:7px">Verify email address</a></p><p style="color:#94a3b8;font-size:13px">This link expires in 24 hours. If you did not create this account, ignore this email.</p></div></div>`,
  }
}

export function passwordResetEmail(fullName: string, link: string): Omit<AuthEmail, 'id' | 'to'> {
  const safeName = escapeHtml(fullName)
  return {
    subject: 'Reset your SMEFlow password',
    text: `Hello ${fullName},\n\nReset your password using this link. It expires in 1 hour:\n${link}\n\nIf you did not request this, you can ignore this message.`,
    html: `<div style="font-family:Inter,Arial,sans-serif;background:#080d19;color:#e2e8f0;padding:32px"><div style="max-width:560px;margin:auto;background:#172235;border:1px solid #263449;border-radius:12px;padding:28px"><p style="color:#60a5fa;font-size:12px;font-weight:700">SMEFLOW</p><h1 style="font-size:24px">Reset your password</h1><p>Hello ${safeName}, use the button below to choose a new password.</p><p><a href="${escapeHtml(link)}" style="display:inline-block;background:#2563eb;color:#fff;text-decoration:none;padding:12px 18px;border-radius:7px">Reset password</a></p><p style="color:#94a3b8;font-size:13px">This link expires in 1 hour. If you did not request it, ignore this email.</p></div></div>`,
  }
}

export function businessInvitationEmail(businessName: string, role: string, link: string): Omit<AuthEmail, 'id' | 'to'> {
  const safeBusinessName = escapeHtml(businessName)
  const safeRole = escapeHtml(role)
  const safeLink = escapeHtml(link)
  return {
    subject: `Invitation to join ${businessName} on SMEFlow`,
    text: `You have been invited to join ${businessName} as ${role}.\n\nAccept the invitation within 7 days:\n${link}\n\nIf you do not have an SMEFlow account, create one with this email address before accepting.`,
    html: `<div style="font-family:Inter,Arial,sans-serif;background:#080d19;color:#e2e8f0;padding:32px"><div style="max-width:560px;margin:auto;background:#172235;border:1px solid #263449;border-radius:12px;padding:28px"><p style="color:#60a5fa;font-size:12px;font-weight:700">SMEFLOW</p><h1 style="font-size:24px">Join ${safeBusinessName}</h1><p>You have been invited to join as <strong>${safeRole}</strong>.</p><p><a href="${safeLink}" style="display:inline-block;background:#2563eb;color:#fff;text-decoration:none;padding:12px 18px;border-radius:7px">Accept invitation</a></p><p style="color:#94a3b8;font-size:13px">This invitation expires in 7 days. Sign in or create your account using the invited email address.</p></div></div>`,
  }
}

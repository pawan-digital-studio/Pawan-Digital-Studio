import { env } from '../config/env.js'
import { mailTransport } from './mailer.js'

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (character) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  })[character])
}

function formatProjectDetails(value) {
  return escapeHtml(value).replace(/\r?\n/g, '<br>')
}

export async function sendEnquiryVerificationEmail(enquiry, otp) {
  if (!mailTransport) {
    throw new Error('SMTP transport is not configured.')
  }

  const safeName = escapeHtml(enquiry.name)
  await mailTransport.sendMail({
    from: env.smtp.from,
    to: enquiry.email,
    subject: 'Verify your Pawan Digital Studio enquiry',
    text: `Hello ${enquiry.name},\n\nYour six-digit verification code is ${otp}. It expires in five minutes. If you did not submit this enquiry, you can ignore this email.`,
    html: `<div style="font-family:Arial,sans-serif;color:#1f2937;line-height:1.6;max-width:560px;margin:0 auto;padding:32px"><h1 style="color:#111827;font-size:24px">Verify your email address</h1><p>Hello ${safeName},</p><p>Enter the code below to verify the email address for your Pawan Digital Studio enquiry.</p><p style="margin:28px 0;padding:16px;background:#f3f6fb;border-radius:6px;color:#172033;font-size:30px;font-weight:700;letter-spacing:0.22em;text-align:center">${otp}</p><p>This code expires in five minutes. If you did not submit this enquiry, you can ignore this email.</p></div>`,
  })
}

export async function sendAdminEnquiryNotification(enquiry) {
  if (!mailTransport || !env.adminNotificationEmail) {
    throw new Error('Enquiry email notifications are not configured.')
  }

  const safeName = escapeHtml(enquiry.name)
  const safeEmail = escapeHtml(enquiry.email)
  const safePhone = escapeHtml(enquiry.phone || 'Not provided')
  const safeBusinessName = escapeHtml(enquiry.businessName)
  const safeService = escapeHtml(enquiry.projectType)
  const safeBudget = escapeHtml(enquiry.budget)
  const safeProjectDetails = formatProjectDetails(enquiry.projectDescription)

  await mailTransport.sendMail({
    from: env.smtp.from,
    to: env.adminNotificationEmail,
    subject: 'New verified project enquiry — Pawan Digital Studio',
    text: `A new verified project enquiry has been received.\n\nName: ${enquiry.name}\nEmail: ${enquiry.email}\nPhone: ${enquiry.phone || 'Not provided'}\nBusiness: ${enquiry.businessName}\nRequested service: ${enquiry.projectType}\nBudget: ${enquiry.budget}\n\nMessage:\n${enquiry.projectDescription}`,
    html: `<div style="font-family:Arial,sans-serif;color:#1f2937;line-height:1.6;max-width:640px;margin:0 auto;padding:32px"><p style="color:#2563eb;font-size:11px;font-weight:700;letter-spacing:.12em;text-transform:uppercase">Pawan Digital Studio</p><h1 style="color:#111827;font-size:24px">New verified project enquiry</h1><p>A customer has verified access to their email address. Their enquiry details are below.</p><table style="width:100%;border-collapse:collapse"><tr><td style="padding:8px 0;color:#6b7280">Name</td><td style="padding:8px 0;color:#111827">${safeName}</td></tr><tr><td style="padding:8px 0;color:#6b7280">Email</td><td style="padding:8px 0;color:#111827">${safeEmail}</td></tr><tr><td style="padding:8px 0;color:#6b7280">Phone</td><td style="padding:8px 0;color:#111827">${safePhone}</td></tr><tr><td style="padding:8px 0;color:#6b7280">Business</td><td style="padding:8px 0;color:#111827">${safeBusinessName}</td></tr><tr><td style="padding:8px 0;color:#6b7280">Requested service</td><td style="padding:8px 0;color:#111827">${safeService}</td></tr><tr><td style="padding:8px 0;color:#6b7280">Budget</td><td style="padding:8px 0;color:#111827">${safeBudget}</td></tr></table><h2 style="margin-top:24px;color:#111827;font-size:16px">Message</h2><p style="padding:16px;border-radius:6px;background:#f3f6fb;color:#374151">${safeProjectDetails}</p></div>`,
  })
}

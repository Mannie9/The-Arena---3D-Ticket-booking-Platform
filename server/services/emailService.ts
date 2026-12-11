import { jsPDF } from 'jspdf';
import type { ArenaEvent, BookingRecord } from '../../src/types/arena';
import {
  buildTicketPdfFilename,
  getTicketGateLabel,
} from '../../src/utils/ticketPassHelpers';

export const BREVO_EMAIL_ENDPOINT = 'https://api.brevo.com/v3/smtp/email';
const BREVO_TIMEOUT_MS = 10_000;
const BASIC_EMAIL_REGEX = /^[^\s<>@]+@[^\s<>@]+\.[^\s<>@]+$/;

export interface SendOtpEmailParams {
  to: string;
  customerName: string;
  otpCode: string;
  venue: string;
  eventTitle: string;
  seatLabels: string[];
  expiresMinutes: number;
}

export interface SendOtpEmailResult {
  channel: 'brevo' | 'preview';
  delivered: boolean;
}

export interface BrevoSender {
  email: string;
  name?: string;
}

interface BrevoAttachment {
  name: string;
  content: string;
}

interface BrevoEmailPayload {
  sender: BrevoSender;
  to: Array<{ email: string; name?: string }>;
  subject: string;
  htmlContent: string;
  textContent: string;
  attachment?: BrevoAttachment[];
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function parseSenderAddress(rawFrom?: string): BrevoSender | null {
  const trimmed = rawFrom?.trim() || '';
  if (!trimmed) {
    return null;
  }

  const angleMatch = trimmed.match(/^(.*?)\s*<\s*([^<>]+)\s*>$/);
  if (angleMatch) {
    const rawName = angleMatch[1].trim().replace(/^["']|["']$/g, '').trim();
    const email = angleMatch[2].trim();
    if (!BASIC_EMAIL_REGEX.test(email)) {
      return null;
    }
    return rawName ? { name: rawName, email } : { email };
  }

  if (!BASIC_EMAIL_REGEX.test(trimmed)) {
    return null;
  }

  return { email: trimmed };
}

export function isEmailConfigured(): boolean {
  return Boolean(
    process.env.BREVO_API_KEY?.trim() && parseSenderAddress(process.env.SMTP_FROM),
  );
}

function sanitizeErrorText(text: string, apiKey: string): string {
  let cleaned = text.trim();
  if (apiKey) {
    cleaned = cleaned.split(apiKey).join('[REDACTED]');
  }
  return cleaned.slice(0, 220);
}

async function sendBrevoEmail(payload: BrevoEmailPayload, apiKey: string): Promise<void> {
  let response: Response;
  try {
    response = await fetch(BREVO_EMAIL_ENDPOINT, {
      method: 'POST',
      headers: {
        'api-key': apiKey,
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(BREVO_TIMEOUT_MS),
    });
  } catch (err) {
    if (err instanceof Error && (err.name === 'TimeoutError' || err.name === 'AbortError')) {
      throw new Error('Email service request timed out. Please try again.');
    }
    const rawMsg = err instanceof Error ? err.message : 'Unknown network error';
    throw new Error(`Email service network error: ${sanitizeErrorText(rawMsg, apiKey)}`);
  }

  if (!response.ok) {
    const rawBody = await response.text().catch(() => '');
    let providerMessage = '';
    if (rawBody) {
      try {
        const parsed = JSON.parse(rawBody) as { message?: string; code?: string };
        providerMessage =
          typeof parsed.message === 'string' && parsed.message.trim()
            ? parsed.message.trim()
            : rawBody;
      } catch {
        providerMessage = rawBody;
      }
    }

    const safeReason = sanitizeErrorText(providerMessage || response.statusText || 'Request rejected', apiKey);
    console.error('[Brevo Email Error]', response.status, safeReason);

    if (response.status === 401 || response.status === 403) {
      throw new Error('Email provider authentication failed. Check BREVO_API_KEY configuration.');
    }
    if (response.status === 400 || response.status === 422) {
      throw new Error(`Email delivery rejected by provider: ${safeReason}`);
    }
    throw new Error(`Email provider error (${response.status}): ${safeReason}`);
  }
}

export function generateTicketPassPdfBuffer(
  booking: BookingRecord,
  event: Pick<ArenaEvent, 'homeTeam' | 'awayTeam' | 'venue' | 'dateLabel' | 'tipoffTime'>,
): Buffer {
  const extraH = Math.max(0, booking.seats.length - 1) * 12;
  const pageW = 220;
  const pageH = 108 + extraH;
  const splitX = 136;

  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: [pageW, pageH],
  });

  // Left Warm Ivory paper & Right Matte Carbon stub
  doc.setFillColor(244, 241, 234);
  doc.rect(0, 0, splitX, pageH, 'F');
  doc.setFillColor(18, 20, 26);
  doc.rect(splitX, 0, pageW - splitX, pageH, 'F');

  // Copper-vermilion top bar
  doc.setFillColor(234, 88, 12);
  doc.rect(0, 0, pageW, 2.5, 'F');

  // Perforation line & punch-out notches
  doc.setDrawColor(160, 155, 145);
  doc.setLineWidth(0.35);
  for (let y = 5; y < pageH - 4; y += 3.2) {
    doc.line(splitX, y, splitX, Math.min(y + 1.6, pageH - 4));
  }
  doc.setFillColor(9, 10, 14);
  doc.circle(splitX, 0, 3.2, 'F');
  doc.circle(splitX, pageH, 3.2, 'F');

  // Left Header
  const leftM = 10;
  doc.setTextColor(194, 65, 12);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.text(`${event.venue.toUpperCase()}  ·  OFFICIAL MATCH PASS`, leftM, 11);

  doc.setTextColor(11, 12, 16);
  doc.setFontSize(17);
  doc.text(`${event.homeTeam} VS ${event.awayTeam}`, leftM, 19);

  doc.setTextColor(75, 82, 99);
  doc.setFont('courier', 'normal');
  doc.setFontSize(8.5);
  doc.text(`${booking.eventDate}  ·  ${event.venue}`, leftM, 24.5);

  // Seats List
  let curY = 30;
  for (const s of booking.seats) {
    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(210, 205, 196);
    doc.roundedRect(leftM, curY, splitX - leftM * 2, 11.5, 1.5, 1.5, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.5);
    doc.setTextColor(100, 107, 125);
    doc.text('SECTION', leftM + 3.5, curY + 4);
    doc.text('ROW / SEAT', leftM + 38, curY + 4);
    doc.text('TIER', leftM + 68, curY + 4);

    doc.setFontSize(8.5);
    doc.setTextColor(17, 19, 24);
    doc.text(s.sectionName, leftM + 3.5, curY + 9);
    doc.setFont('courier', 'bold');
    doc.text(`${s.row} · #${s.seatNumber}`, leftM + 38, curY + 9);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(194, 65, 12);
    doc.text(s.tierLabel, leftM + 68, curY + 9);

    doc.setTextColor(17, 19, 24);
    doc.setFont('courier', 'bold');
    doc.setFontSize(9.5);
    doc.text(`INR ${s.price.toLocaleString()}`, splitX - leftM - 3.5, curY + 7.5, {
      align: 'right',
    });

    curY += 13.5;
  }

  // Verified confirmation box
  const boxY = curY + 2;
  doc.setFillColor(236, 253, 245);
  doc.setDrawColor(110, 200, 160);
  doc.roundedRect(leftM, boxY, splitX - leftM * 2, 23, 1.5, 1.5, 'FD');

  doc.setTextColor(11, 12, 16);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.text('Email Verified & Ticket Issued', leftM + 4, boxY + 7.5);

  doc.setDrawColor(4, 120, 87);
  doc.setTextColor(4, 120, 87);
  doc.setFont('courier', 'bold');
  doc.setFontSize(7.5);
  doc.roundedRect(splitX - leftM - 25, boxY + 3.5, 21, 6, 1, 1, 'D');
  doc.text('ADMIT ONE', splitX - leftM - 14.5, boxY + 7.4, { align: 'center' });

  const deliveryLabel =
    booking.deliveryMethod === 'will_call' ? 'Box Office Will Call' : 'Mobile Wallet Pass';
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(30, 41, 59);
  doc.text(
    `Pass delivered via ${deliveryLabel} to ${booking.customerEmail}`,
    leftM + 4,
    boxY + 15.5,
  );

  doc.setTextColor(75, 82, 99);
  doc.setFont('courier', 'normal');
  doc.setFontSize(7.5);
  doc.text(
    `Subtotal INR ${booking.subtotal.toLocaleString()} + Fee INR ${booking.serviceFee.toLocaleString()}`,
    leftM,
    pageH - 7,
  );

  // Right Stub
  const stubL = splitX + 8;
  const stubW = pageW - stubL - 8;
  const primarySeat = booking.seats[0];
  const gateLabel = getTicketGateLabel(primarySeat?.tier);

  doc.setTextColor(251, 146, 60);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.text(gateLabel, stubL, 11);

  doc.setTextColor(148, 163, 184);
  doc.setFontSize(6.5);
  doc.text('PASS HOLDER', stubL, 20);
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(13);
  doc.text(booking.customerName.toUpperCase().slice(0, 22), stubL, 26.5);

  if (primarySeat) {
    doc.setFillColor(11, 12, 16);
    doc.setDrawColor(50, 56, 70);
    doc.roundedRect(stubL, 31, stubW, 16, 1.5, 1.5, 'FD');

    const colW = stubW / 3;
    doc.setFontSize(6.5);
    doc.setTextColor(148, 163, 184);
    doc.text('SEC', stubL + colW * 0.5, 36.5, { align: 'center' });
    doc.text('ROW', stubL + colW * 1.5, 36.5, { align: 'center' });
    doc.text('SEAT', stubL + colW * 2.5, 36.5, { align: 'center' });

    doc.setFont('courier', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(255, 255, 255);
    doc.text(primarySeat.sectionId, stubL + colW * 0.5, 43, { align: 'center' });
    doc.text(primarySeat.row, stubL + colW * 1.5, 43, { align: 'center' });
    doc.setTextColor(251, 146, 60);
    doc.text(String(primarySeat.seatNumber), stubL + colW * 2.5, 43, { align: 'center' });
  }

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(148, 163, 184);
  doc.text('Seats', stubL, 56);
  doc.text('Total Value', stubL, 62);
  doc.text('Status', stubL, 68);

  doc.setFont('courier', 'bold');
  doc.setTextColor(226, 232, 240);
  doc.text(String(booking.seats.length), stubL + stubW, 56, { align: 'right' });
  doc.setTextColor(255, 255, 255);
  doc.text(`INR ${booking.totalAmount.toLocaleString()}`, stubL + stubW, 62, {
    align: 'right',
  });
  doc.setTextColor(52, 211, 153);
  doc.text('Verified & Confirmed', stubL + stubW, 68, { align: 'right' });

  // Barcode block
  const barY = pageH - 22;
  doc.setFillColor(244, 241, 234);
  doc.roundedRect(stubL, barY, stubW, 11, 1.5, 1.5, 'F');
  doc.setFillColor(11, 12, 16);
  const bars = [3, 1, 2, 1, 4, 2, 1, 3, 2, 1, 1, 3, 2, 4, 1, 2, 1, 3, 2, 1, 4, 1, 2, 3];
  let bx = stubL + 6;
  for (const w of bars) {
    const bw = w * 0.55;
    if (bx + bw < stubL + stubW - 6) {
      doc.rect(bx, barY + 2, bw, 7, 'F');
    }
    bx += bw + 0.9;
  }

  doc.setTextColor(203, 213, 225);
  doc.setFont('courier', 'bold');
  doc.setFontSize(8.5);
  doc.text(booking.confirmationCode, stubL + stubW / 2, pageH - 5.5, { align: 'center' });

  return Buffer.from(doc.output('arraybuffer'));
}

export async function sendBookingOtpEmail(
  params: SendOtpEmailParams,
): Promise<SendOtpEmailResult> {
  const apiKey = process.env.BREVO_API_KEY?.trim() || '';
  if (!apiKey) {
    return {
      channel: 'preview',
      delivered: false,
    };
  }

  const sender = parseSenderAddress(process.env.SMTP_FROM);
  if (!sender) {
    throw new Error(
      'Sender email is not configured properly. Set SMTP_FROM to a verified Brevo sender address.',
    );
  }

  const safeName = escapeHtml(params.customerName);
  const safeVenue = escapeHtml(params.venue);
  const safeMatch = escapeHtml(params.eventTitle);
  const safeSeats = params.seatLabels.map(escapeHtml).join(', ');
  const safeOtp = escapeHtml(params.otpCode);

  const textBody = [
    `Hello ${params.customerName},`,
    '',
    `Your verification OTP for ${params.eventTitle} at ${params.venue} is: ${params.otpCode}`,
    `Seats: ${params.seatLabels.join(', ')}`,
    '',
    `This code expires in ${params.expiresMinutes} minutes. If it is not verified in time, you will need to start your booking again.`,
  ].join('\n');

  const htmlBody = `
    <div style="font-family: Arial, sans-serif; max-width: 520px; margin: 0 auto; background: #f4f1ea; color: #111318; border: 1px solid #d6d0c4; border-radius: 8px; overflow: hidden;">
      <div style="height: 6px; background: #ea580c;"></div>
      <div style="padding: 24px;">
        <p style="margin: 0 0 8px; font-size: 11px; font-weight: bold; letter-spacing: 1px; color: #c2410c; text-transform: uppercase;">${safeVenue} · Official Match Pass</p>
        <h2 style="margin: 0 0 12px; font-size: 20px;">Verify Your Seat Booking</h2>
        <p style="margin: 0 0 16px; font-size: 14px; color: #3b4150;">Hi ${safeName}, enter the 6-digit verification OTP below to confirm your pass for <strong>${safeMatch}</strong> (${safeSeats}).</p>
        <div style="background: #12141a; color: #ffffff; padding: 16px; border-radius: 6px; text-align: center; font-size: 28px; font-weight: bold; letter-spacing: 6px; font-family: monospace;">${safeOtp}</div>
        <p style="margin: 16px 0 0; font-size: 12px; color: #4b5263;">Valid for <strong>${params.expiresMinutes} minutes</strong>. Unverified sessions expire automatically and require restarting the booking.</p>
      </div>
    </div>
  `;

  await sendBrevoEmail(
    {
      sender,
      to: [
        {
          email: params.to.trim(),
          ...(params.customerName.trim() ? { name: params.customerName.trim() } : {}),
        },
      ],
      subject: `${params.otpCode} — Verify your ${params.venue} seat booking`,
      textContent: textBody,
      htmlContent: htmlBody,
    },
    apiKey,
  );

  return {
    channel: 'brevo',
    delivered: true,
  };
}

export async function sendBookingPassEmail(
  booking: BookingRecord,
  event: Pick<ArenaEvent, 'homeTeam' | 'awayTeam' | 'venue' | 'dateLabel' | 'tipoffTime'>,
): Promise<SendOtpEmailResult> {
  const apiKey = process.env.BREVO_API_KEY?.trim() || '';
  if (!apiKey) {
    return {
      channel: 'preview',
      delivered: false,
    };
  }

  const sender = parseSenderAddress(process.env.SMTP_FROM);
  if (!sender) {
    throw new Error(
      'Sender email is not configured properly. Set SMTP_FROM to a verified Brevo sender address.',
    );
  }

  const pdfBuffer = generateTicketPassPdfBuffer(booking, event);
  const pdfFilename = buildTicketPdfFilename(booking.confirmationCode);

  const primarySeat = booking.seats[0];
  const gateLabel = escapeHtml(getTicketGateLabel(primarySeat?.tier));
  const safeVenue = escapeHtml(event.venue);
  const safeHome = escapeHtml(event.homeTeam);
  const safeAway = escapeHtml(event.awayTeam);
  const safeDate = escapeHtml(booking.eventDate);
  const safeHolder = escapeHtml(booking.customerName);
  const safeEmail = escapeHtml(booking.customerEmail);
  const safeCode = escapeHtml(booking.confirmationCode);
  const deliveryText =
    booking.deliveryMethod === 'will_call' ? 'Box Office Will Call' : 'Mobile Wallet Pass';

  const seatRowsHtml = booking.seats
    .map(
      (s) => `
      <tr>
        <td style="padding: 10px 12px; border: 1px solid #ded8cc; background: #ffffff; border-radius: 4px;">
          <table width="100%" cellpadding="0" cellspacing="0">
            <tr>
              <td width="34%">
                <div style="font-size: 10px; color: #646b7d; text-transform: uppercase; font-weight: bold;">Section</div>
                <div style="font-size: 13px; color: #111318; font-weight: bold;">${escapeHtml(s.sectionName)}</div>
              </td>
              <td width="24%">
                <div style="font-size: 10px; color: #646b7d; text-transform: uppercase; font-weight: bold;">Row / Seat</div>
                <div style="font-size: 13px; color: #111318; font-family: monospace; font-weight: bold;">${escapeHtml(s.row)} · #${s.seatNumber}</div>
              </td>
              <td width="24%">
                <div style="font-size: 10px; color: #646b7d; text-transform: uppercase; font-weight: bold;">Tier</div>
                <div style="font-size: 13px; color: #c2410c; font-weight: bold;">${escapeHtml(s.tierLabel)}</div>
              </td>
              <td width="18%" align="right">
                <div style="font-size: 14px; color: #111318; font-family: monospace; font-weight: bold;">₹${s.price.toLocaleString()}</div>
              </td>
            </tr>
          </table>
        </td>
      </tr>
      <tr><td height="8"></td></tr>`,
    )
    .join('');

  const htmlBody = `
    <div style="font-family: Arial, sans-serif; max-width: 680px; margin: 0 auto; background: #0b0c10; padding: 16px;">
      <table width="100%" cellpadding="0" cellspacing="0" style="border-radius: 8px; overflow: hidden; border: 1px solid #2b2f3a;">
        <tr>
          <td colspan="2" height="6" style="background: #ea580c; line-height: 6px;">&nbsp;</td>
        </tr>
        <tr>
          <td width="63%" valign="top" style="background: #f4f1ea; padding: 24px; color: #111318;">
            <div style="font-size: 11px; font-weight: bold; letter-spacing: 1.2px; color: #c2410c; text-transform: uppercase;">${safeVenue} · OFFICIAL MATCH PASS</div>
            <h1 style="margin: 6px 0 4px; font-size: 24px; color: #0b0c10; letter-spacing: 0.5px;">${safeHome} <span style="color: #ea580c;">VS</span> ${safeAway}</h1>
            <div style="font-size: 12px; color: #4b5263; font-family: monospace; margin-bottom: 16px;">${safeDate} · ${safeVenue}</div>

            <table width="100%" cellpadding="0" cellspacing="0">
              ${seatRowsHtml}
            </table>

            <div style="margin-top: 8px; padding: 14px; border: 1px solid #86efac; background: #ecfdf5; border-radius: 6px;">
              <table width="100%" cellpadding="0" cellspacing="0">
                <tr>
                  <td style="font-size: 14px; font-weight: bold; color: #0b0c10;">✓ Email Verified &amp; Ticket Issued</td>
                  <td align="right">
                    <span style="display: inline-block; border: 2px solid #047857; color: #047857; font-family: monospace; font-size: 10px; font-weight: bold; padding: 2px 8px; border-radius: 4px;">ADMIT ONE</span>
                  </td>
                </tr>
              </table>
              <p style="margin: 8px 0 0; font-size: 12px; color: #064e3b;">
                Pass delivered via <strong>${escapeHtml(deliveryText)}</strong> to verified email <strong>${safeEmail}</strong>. Your PDF pass is attached below.
              </p>
            </div>
          </td>

          <td width="37%" valign="top" style="background: #12141a; padding: 24px; color: #f8fafc; border-left: 2px dashed #4b5563;">
            <div style="font-size: 11px; font-weight: bold; letter-spacing: 1px; color: #fb923c; text-transform: uppercase;">${gateLabel}</div>
            <div style="margin-top: 16px; font-size: 10px; color: #94a3b8; text-transform: uppercase;">Pass Holder</div>
            <div style="margin-top: 2px; font-size: 18px; font-weight: bold; color: #ffffff; text-transform: uppercase;">${safeHolder}</div>

            ${
              primarySeat
                ? `<table width="100%" cellpadding="0" cellspacing="0" style="margin-top: 16px; background: #0b0c10; border: 1px solid #262b38; border-radius: 6px;">
                    <tr>
                      <td align="center" style="padding: 10px 4px;">
                        <div style="font-size: 10px; color: #94a3b8;">SEC</div>
                        <div style="font-size: 14px; font-weight: bold; color: #ffffff; font-family: monospace;">${escapeHtml(primarySeat.sectionId)}</div>
                      </td>
                      <td align="center" style="padding: 10px 4px;">
                        <div style="font-size: 10px; color: #94a3b8;">ROW</div>
                        <div style="font-size: 14px; font-weight: bold; color: #ffffff; font-family: monospace;">${escapeHtml(primarySeat.row)}</div>
                      </td>
                      <td align="center" style="padding: 10px 4px;">
                        <div style="font-size: 10px; color: #94a3b8;">SEAT</div>
                        <div style="font-size: 14px; font-weight: bold; color: #fb923c; font-family: monospace;">${primarySeat.seatNumber}</div>
                      </td>
                    </tr>
                  </table>`
                : ''
            }

            <table width="100%" cellpadding="0" cellspacing="0" style="margin-top: 18px; font-size: 12px; color: #94a3b8;">
              <tr>
                <td style="padding: 4px 0;">Seats</td>
                <td align="right" style="color: #e2e8f0; font-family: monospace;">${booking.seats.length}</td>
              </tr>
              <tr>
                <td style="padding: 4px 0;">Total Value</td>
                <td align="right" style="color: #ffffff; font-weight: bold; font-family: monospace;">₹${booking.totalAmount.toLocaleString()}</td>
              </tr>
              <tr>
                <td style="padding: 4px 0;">Status</td>
                <td align="right" style="color: #34d399; font-weight: bold; font-family: monospace;">Verified &amp; Confirmed</td>
              </tr>
            </table>

            <div style="margin-top: 22px; padding-top: 14px; border-top: 1px solid #262b38; text-align: center;">
              <div style="background: #f4f1ea; color: #0b0c10; padding: 8px 10px; border-radius: 4px; font-family: monospace; font-size: 13px; font-weight: bold; letter-spacing: 3px;">
                ${safeCode}
              </div>
            </div>
          </td>
        </tr>
      </table>
    </div>
  `;

  const textBody = [
    `${event.venue} · OFFICIAL MATCH PASS (${booking.confirmationCode})`,
    `${event.homeTeam} vs ${event.awayTeam}`,
    `${booking.eventDate}`,
    `Pass Holder: ${booking.customerName}`,
    ...booking.seats.map(
      (s) => `- ${s.sectionName} · Row ${s.row} · Seat #${s.seatNumber} (${s.tierLabel}) — INR ${s.price}`,
    ),
    `Total Paid: INR ${booking.totalAmount.toLocaleString()}`,
    `Status: Verified & Confirmed`,
    '',
    'Your Official Match Pass PDF is attached to this email.',
  ].join('\n');

  await sendBrevoEmail(
    {
      sender,
      to: [
        {
          email: booking.customerEmail.trim(),
          ...(booking.customerName.trim() ? { name: booking.customerName.trim() } : {}),
        },
      ],
      subject: `Official Match Pass (${booking.confirmationCode}) — ${event.homeTeam} vs ${event.awayTeam}`,
      textContent: textBody,
      htmlContent: htmlBody,
      attachment: [
        {
          name: pdfFilename,
          content: pdfBuffer.toString('base64'),
        },
      ],
    },
    apiKey,
  );

  return {
    channel: 'brevo',
    delivered: true,
  };
}

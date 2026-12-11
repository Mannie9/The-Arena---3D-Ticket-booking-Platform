import { jsPDF } from 'jspdf';
import type { ArenaEvent, BookingRecord } from '../types/arena';
import { buildTicketPdfFilename, getTicketGateLabel } from './ticketPassHelpers';

const BARCODE_BARS = [
  3, 1, 2, 1, 4, 2, 1, 3, 2, 1, 1, 3, 2, 4, 1, 2, 1, 3, 2, 1, 4, 1, 2, 3, 1, 2, 1, 3,
];

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

/**
 * Renders the Official Match Pass in the exact Warm Ivory & Matte Carbon split layout
 * and downloads it as a crisp landscape PDF.
 */
export function downloadTicketPassPdf(
  booking: BookingRecord,
  event?: Pick<ArenaEvent, 'homeTeam' | 'awayTeam' | 'venue' | 'dateLabel' | 'tipoffTime'>,
): void {
  const seatCount = booking.seats.length;
  const extraHeight = Math.max(0, seatCount - 1) * 96;
  const W = 1600;
  const H = 760 + extraHeight;

  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  const splitX = 990;
  const venue = event?.venue || 'INDIAN PRO BASKETBALL ARENA';
  const [homeRaw, awayRaw] = booking.eventTitle.split(/\s+vs\s+/i);
  const homeTeam = (event?.homeTeam || homeRaw || booking.eventTitle).toUpperCase();
  const awayTeam = (event?.awayTeam || awayRaw || '').toUpperCase();
  const primarySeat = booking.seats[0];
  const gateLabel = getTicketGateLabel(primarySeat?.tier);

  // Outer card background: Warm Ivory left, Matte Carbon right
  ctx.fillStyle = '#f4f1ea';
  ctx.fillRect(0, 0, splitX, H);

  ctx.fillStyle = '#12141a';
  ctx.fillRect(splitX, 0, W - splitX, H);

  // Solid Copper-Vermilion top edge across entire pass
  ctx.fillStyle = '#ea580c';
  ctx.fillRect(0, 0, W, 14);

  // Perforated dashed tear line & punch-out notches
  ctx.save();
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.28)';
  ctx.lineWidth = 2;
  ctx.setLineDash([8, 8]);
  ctx.beginPath();
  ctx.moveTo(splitX, 22);
  ctx.lineTo(splitX, H - 22);
  ctx.stroke();
  ctx.restore();

  ctx.fillStyle = '#090a0e';
  ctx.beginPath();
  ctx.arc(splitX, 0, 22, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(splitX, H, 22, 0, Math.PI * 2);
  ctx.fill();

  // LEFT PANEL HEADER
  const padL = 62;
  ctx.fillStyle = '#c2410c';
  ctx.font = '700 22px "Plus Jakarta Sans", Arial, sans-serif';
  ctx.fillText(`${venue.toUpperCase()}  ·  OFFICIAL MATCH PASS`, padL, 74);

  // Match Title
  ctx.font = '700 60px "Barlow Condensed", Arial, sans-serif';
  const homeText = homeTeam;
  const homeW = ctx.measureText(homeText).width;
  ctx.fillStyle = '#0b0c10';
  ctx.fillText(homeText, padL, 142);

  if (awayTeam) {
    ctx.fillStyle = '#ea580c';
    const vsText = ' VS ';
    const vsW = ctx.measureText(vsText).width;
    ctx.fillText(vsText, padL + homeW, 142);

    ctx.fillStyle = '#0b0c10';
    ctx.fillText(awayTeam, padL + homeW + vsW, 142);
  }

  ctx.fillStyle = '#4b5263';
  ctx.font = '500 24px "JetBrains Mono", monospace';
  ctx.fillText(`${booking.eventDate}  ·  ${venue}`, padL, 184);

  // Seat Cards
  let curY = 228;
  for (const seat of booking.seats) {
    drawRoundedRect(ctx, padL, curY, splitX - padL * 2, 86, 8);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.86)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.16)';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = '#646b7d';
    ctx.font = '700 18px "Plus Jakarta Sans", Arial, sans-serif';
    ctx.fillText('SECTION', padL + 26, curY + 30);
    ctx.fillText('ROW / SEAT', padL + 250, curY + 30);
    ctx.fillText('TIER', padL + 455, curY + 30);

    ctx.fillStyle = '#111318';
    ctx.font = '700 26px "Plus Jakarta Sans", Arial, sans-serif';
    ctx.fillText(seat.sectionName, padL + 26, curY + 64);

    ctx.font = '700 25px "JetBrains Mono", monospace';
    ctx.fillText(`${seat.row} · #${seat.seatNumber}`, padL + 250, curY + 64);

    ctx.fillStyle = '#c2410c';
    ctx.font = '700 25px "Plus Jakarta Sans", Arial, sans-serif';
    ctx.fillText(seat.tierLabel, padL + 455, curY + 64);

    ctx.fillStyle = '#111318';
    ctx.font = '700 28px "JetBrains Mono", monospace';
    const priceStr = `₹${seat.price.toLocaleString()}`;
    const pW = ctx.measureText(priceStr).width;
    ctx.fillText(priceStr, splitX - padL - 26 - pW, curY + 54);

    curY += 102;
  }

  // Verified Status Box
  const boxY = curY + 18;
  const boxH = 195;
  drawRoundedRect(ctx, padL, boxY, splitX - padL * 2, boxH, 8);
  ctx.fillStyle = '#ecfdf5';
  ctx.fill();
  ctx.strokeStyle = 'rgba(4, 120, 87, 0.35)';
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.fillStyle = '#065f46';
  ctx.beginPath();
  ctx.arc(padL + 44, boxY + 54, 16, 0, Math.PI * 2);
  ctx.stroke();
  ctx.font = '700 20px Arial, sans-serif';
  ctx.fillText('✓', padL + 37, boxY + 61);

  ctx.fillStyle = '#0b0c10';
  ctx.font = '700 28px "Plus Jakarta Sans", Arial, sans-serif';
  ctx.fillText('Email Verified & Ticket Issued', padL + 74, boxY + 62);

  // Tilted ADMIT ONE stamp
  ctx.save();
  ctx.translate(splitX - padL - 125, boxY + 58);
  ctx.rotate(-0.08);
  drawRoundedRect(ctx, -95, -24, 190, 48, 6);
  ctx.strokeStyle = '#047857';
  ctx.lineWidth = 4;
  ctx.stroke();
  ctx.fillStyle = '#047857';
  ctx.font = '700 24px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('ADMIT ONE', 0, 2);
  ctx.restore();

  const deliveryLabel =
    booking.deliveryMethod === 'will_call' ? 'Box Office Will Call' : 'Mobile Wallet Pass';
  ctx.fillStyle = '#1e293b';
  ctx.font = '500 22px "Plus Jakarta Sans", Arial, sans-serif';
  ctx.fillText(`Pass delivered via ${deliveryLabel} to verified email`, padL + 28, boxY + 118);
  ctx.font = '700 22px "Plus Jakarta Sans", Arial, sans-serif';
  ctx.fillText(booking.customerEmail, padL + 28, boxY + 150);

  // Footer Summary on left side
  ctx.fillStyle = '#4b5263';
  ctx.font = '500 20px "JetBrains Mono", monospace';
  ctx.fillText(
    `Subtotal ₹${booking.subtotal.toLocaleString()} + Arena Fee ₹${booking.serviceFee.toLocaleString()}`,
    padL,
    H - 48,
  );

  // RIGHT MATTE CARBON STUB
  const stubL = splitX + 58;
  const stubW = W - stubL - 58;

  ctx.fillStyle = '#fb923c';
  ctx.font = '700 22px "Plus Jakarta Sans", Arial, sans-serif';
  ctx.fillText(gateLabel, stubL, 74);

  ctx.fillStyle = '#94a3b8';
  ctx.font = '700 18px "Plus Jakarta Sans", Arial, sans-serif';
  ctx.fillText('PASS HOLDER', stubL, 146);

  ctx.fillStyle = '#ffffff';
  ctx.font = '700 44px "Barlow Condensed", Arial, sans-serif';
  ctx.fillText(booking.customerName.toUpperCase().slice(0, 22), stubL, 194);

  if (primarySeat) {
    drawRoundedRect(ctx, stubL, 232, stubW, 128, 8);
    ctx.fillStyle = '#0b0c10';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.lineWidth = 2;
    ctx.stroke();

    const colW = stubW / 3;
    ctx.textAlign = 'center';

    ctx.fillStyle = '#94a3b8';
    ctx.font = '700 18px "Plus Jakarta Sans", Arial, sans-serif';
    ctx.fillText('SEC', stubL + colW * 0.5, 274);
    ctx.fillText('ROW', stubL + colW * 1.5, 274);
    ctx.fillText('SEAT', stubL + colW * 2.5, 274);

    ctx.font = '700 32px "JetBrains Mono", monospace';
    ctx.fillStyle = '#ffffff';
    ctx.fillText(primarySeat.sectionId, stubL + colW * 0.5, 322);
    ctx.fillText(primarySeat.row, stubL + colW * 1.5, 322);
    ctx.fillStyle = '#fb923c';
    ctx.fillText(String(primarySeat.seatNumber), stubL + colW * 2.5, 322);
    ctx.textAlign = 'left';
  }

  // Stub details rows
  const metaY = 420;
  const rows: Array<[string, string, string]> = [
    ['Seats', String(booking.seats.length), '#e2e8f0'],
    ['Total Value', `₹${booking.totalAmount.toLocaleString()}`, '#ffffff'],
    ['Status', 'Verified & Confirmed', '#34d399'],
  ];
  rows.forEach(([label, val, color], idx) => {
    const ry = metaY + idx * 44;
    ctx.fillStyle = '#94a3b8';
    ctx.font = '500 22px "Plus Jakarta Sans", Arial, sans-serif';
    ctx.fillText(label, stubL, ry);

    ctx.fillStyle = color;
    ctx.font = '700 22px "JetBrains Mono", monospace';
    const vw = ctx.measureText(val).width;
    ctx.fillText(val, stubL + stubW - vw, ry);
  });

  // Divider above barcode
  ctx.strokeStyle = 'rgba(255,255,255,0.12)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(stubL, H - 185);
  ctx.lineTo(stubL + stubW, H - 185);
  ctx.stroke();

  // Ivory barcode pill & crisp bars
  const barBoxY = H - 156;
  const barBoxH = 82;
  drawRoundedRect(ctx, stubL, barBoxY, stubW, barBoxH, 8);
  ctx.fillStyle = '#f4f1ea';
  ctx.fill();

  const totalBarUnits = BARCODE_BARS.reduce((s, w) => s + w * 4 + 6, 0);
  let bx = stubL + (stubW - totalBarUnits) / 2;
  ctx.fillStyle = '#0b0c10';
  for (const w of BARCODE_BARS) {
    const bw = w * 4;
    ctx.fillRect(bx, barBoxY + 14, bw, barBoxH - 28);
    bx += bw + 6;
  }

  ctx.fillStyle = '#cbd5e1';
  ctx.font = '600 22px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.fillText(booking.confirmationCode, stubL + stubW / 2, H - 36);
  ctx.textAlign = 'left';

  // Build Landscape PDF matching aspect ratio cleanly
  const pdfW = 220;
  const pdfH = Number(((H / W) * pdfW).toFixed(2));
  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: [pdfW, pdfH],
  });
  const imgData = canvas.toDataURL('image/png');
  doc.addImage(imgData, 'PNG', 0, 0, pdfW, pdfH);
  doc.save(buildTicketPdfFilename(booking.confirmationCode));
}

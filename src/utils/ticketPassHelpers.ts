import type { SeatTier } from '../types/arena';

export function getTicketGateLabel(tier?: SeatTier): string {
  switch (tier) {
    case 'courtside':
      return 'VIP FLOOR GATE A';
    case 'club_suites':
      return 'CLUB CONCOURSE B';
    case 'lower_bowl':
      return 'LOWER GATE C';
    default:
      return 'UPPER DECK GATE D';
  }
}

export function buildTicketPdfFilename(confirmationCode: string): string {
  const safe = confirmationCode.replace(/[^a-zA-Z0-9_-]/g, '') || 'MATCH-PASS';
  return `${safe}-MatchPass.pdf`;
}

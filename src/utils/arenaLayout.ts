import type {
  ArenaEvent,
  ArenaSeatSpec,
  ArenaSectionSpec,
  SeatTier,
  TierSummary,
} from '../types/arena';

export const TIER_CONFIG: Record<
  SeatTier,
  {
    label: string;
    basePrice: number;
    maxPrice: number;
    accentHex: string;
    seatHex: string;
    description: string;
  }
> = {
  courtside: {
    label: 'Courtside',
    basePrice: 1450,
    maxPrice: 1650,
    accentHex: '#e2e8f0',
    seatHex: '#252c3b',
    description: 'Floor-level leather VIP armchairs steps from the hardwood.',
  },
  lower_bowl: {
    label: 'Lower Bowl',
    basePrice: 240,
    maxPrice: 340,
    accentHex: '#3b82f6',
    seatHex: '#2563eb',
    description: 'Close-range lower tier risers with direct court sightlines.',
  },
  club_suites: {
    label: 'Club Suites',
    basePrice: 480,
    maxPrice: 620,
    accentHex: '#d97706',
    seatHex: '#c2632b',
    description: 'Elevated cognac leather lounge seating with private suite concourse.',
  },
  upper_level: {
    label: 'Upper Level',
    basePrice: 85,
    maxPrice: 140,
    accentHex: '#6488b8',
    seatHex: '#3b6399',
    description: 'Panoramic upper deck views of the entire court and jumbotron.',
  },
};

export const INDIAN_STADIUMS = [
  'NSCI Dome',
  'Thyagaraj Stadium',
  'Sree Kanteerava Indoor Stadium',
  'Gachibowli Indoor Stadium',
  'Jawaharlal Nehru Indoor Stadium',
  'Sawai Mansingh Indoor Stadium',
  'Indira Gandhi Arena',
  'Rajiv Gandhi Indoor Stadium',
] as const;

export const ARENA_EVENTS: ArenaEvent[] = [
  {
    id: 'nsci-mumbai-vs-chennai',
    homeTeam: 'MUMBAI TITANS',
    awayTeam: 'CHENNAI HEAT',
    title: 'Mumbai Titans vs Chennai Heat',
    dateLabel: 'Fri, Dec 12',
    tipoffTime: '7:30 PM',
    venue: 'NSCI Dome',
    league: 'Pro Basketball India',
  },
  {
    id: 'thyagaraj-delhi-vs-punjab',
    homeTeam: 'DELHI DRIBBLERS',
    awayTeam: 'PUNJAB WARRIORS',
    title: 'Delhi Dribblers vs Punjab Warriors',
    dateLabel: 'Sat, Dec 13',
    tipoffTime: '8:00 PM',
    venue: 'Thyagaraj Stadium',
    league: 'North Zone Derby',
  },
  {
    id: 'kanteerava-chanmari-vs-mumbai',
    homeTeam: 'CHANMARI VIKINGS',
    awayTeam: 'MUMBAI TITANS',
    title: 'Chanmari Vikings vs Mumbai Titans',
    dateLabel: 'Mon, Dec 15',
    tipoffTime: '7:00 PM',
    venue: 'Sree Kanteerava Indoor Stadium',
    league: 'Championship Series',
  },
  {
    id: 'gachibowli-hyderabad-vs-gujarat',
    homeTeam: 'HYDERABAD FALCONS',
    awayTeam: 'GUJARAT STALLIONS',
    title: 'Hyderabad Falcons vs Gujarat Stallions',
    dateLabel: 'Wed, Dec 17',
    tipoffTime: '7:30 PM',
    venue: 'Gachibowli Indoor Stadium',
    league: 'Deccan Showcase',
  },
  {
    id: 'nehru-chennai-vs-delhi',
    homeTeam: 'CHENNAI HEAT',
    awayTeam: 'DELHI DRIBBLERS',
    title: 'Chennai Heat vs Delhi Dribblers',
    dateLabel: 'Fri, Dec 19',
    tipoffTime: '8:00 PM',
    venue: 'Jawaharlal Nehru Indoor Stadium',
    league: 'Pro Basketball India',
  },
  {
    id: 'mansingh-gujarat-vs-punjab',
    homeTeam: 'GUJARAT STALLIONS',
    awayTeam: 'PUNJAB WARRIORS',
    title: 'Gujarat Stallions vs Punjab Warriors',
    dateLabel: 'Sat, Dec 20',
    tipoffTime: '7:30 PM',
    venue: 'Sawai Mansingh Indoor Stadium',
    league: 'West-North Clash',
  },
  {
    id: 'ig-arena-delhi-vs-chanmari',
    homeTeam: 'DELHI DRIBBLERS',
    awayTeam: 'CHANMARI VIKINGS',
    title: 'Delhi Dribblers vs Chanmari Vikings',
    dateLabel: 'Mon, Dec 22',
    tipoffTime: '8:00 PM',
    venue: 'Indira Gandhi Arena',
    league: 'Capital Cup',
  },
  {
    id: 'rajiv-hyderabad-vs-chennai',
    homeTeam: 'HYDERABAD FALCONS',
    awayTeam: 'CHENNAI HEAT',
    title: 'Hyderabad Falcons vs Chennai Heat',
    dateLabel: 'Wed, Dec 24',
    tipoffTime: '7:00 PM',
    venue: 'Rajiv Gandhi Indoor Stadium',
    league: 'Southern Rivalry',
  },
];

export const OVERVIEW_CAMERA = {
  position: [0, 27.5, 35.5] as [number, number, number],
  target: [0, 5.2, -3.0] as [number, number, number],
};

function computeSeatYaw(x: number, z: number): number {
  return Math.atan2(-x, -z);
}

function computePovEye(x: number, y: number, z: number, yaw: number): [number, number, number] {
  const forwardX = Math.sin(yaw);
  const forwardZ = Math.cos(yaw);
  return [x + forwardX * 0.25, y + 1.26, z + forwardZ * 0.25];
}

function computePovLookAt(x: number, _y: number, z: number): [number, number, number] {
  const dist = Math.hypot(x, z);
  const aimY = dist > 26 ? 6.2 : dist > 16 ? 5.2 : 3.2;
  return [x * 0.05, aimY, z * 0.05];
}

export function stadiumPoint(angle: number, rxOffset: number, rzOffset: number): [number, number] {
  const cosA = Math.cos(angle);
  const sinA = Math.sin(angle);
  const n = 2.6;
  const signX = Math.sign(cosA);
  const signZ = Math.sign(sinA);
  const x = signX * Math.pow(Math.abs(cosA), 2 / n) * rxOffset;
  const z = signZ * Math.pow(Math.abs(sinA), 2 / n) * rzOffset;
  return [x, z];
}

export const STADIUM_AISLE_ANGLES: number[] = Array.from({ length: 12 }, (_, s) => {
  const fullSpan = (Math.PI * 2) / 12;
  return Math.PI / 2 + (s - 1) * fullSpan + fullSpan / 2;
});

function createBowlSectionsAndSeats(): {
  sections: ArenaSectionSpec[];
  seats: ArenaSeatSpec[];
} {
  const sections: ArenaSectionSpec[] = [];
  const seats: ArenaSeatSpec[] = [];
  let instanceIndex = 0;

  // 1. COURTSIDE (4 floor-level VIP sections — camera pulled back so ALL seats fit cleanly)
  const courtsideDefs: Array<{
    id: string;
    name: string;
    shortLabel: string;
    side: 'north' | 'south' | 'east' | 'west';
    angleCenter: number;
    angleSpan: number;
    positions: Array<{ row: string; seatNum: number; x: number; y: number; z: number; yaw: number }>;
    camPos: [number, number, number];
    camTarget: [number, number, number];
  }> = [
    {
      id: 'CS-S',
      name: 'Courtside South',
      shortLabel: 'CS-S',
      side: 'south',
      angleCenter: Math.PI / 2,
      angleSpan: 0.7,
      positions: Array.from({ length: 18 }, (_, i) => ({
        row: 'A',
        seatNum: i + 1,
        x: -11.9 + i * 1.4,
        y: 0.14,
        z: 10.1,
        yaw: Math.PI,
      })),
      camPos: [0, 7.6, -10.8],
      camTarget: [0, 0.5, 10.1],
    },
    {
      id: 'CS-N',
      name: 'Courtside North',
      shortLabel: 'CS-N',
      side: 'north',
      angleCenter: -Math.PI / 2,
      angleSpan: 0.7,
      positions: Array.from({ length: 18 }, (_, i) => ({
        row: 'A',
        seatNum: i + 1,
        x: 11.9 - i * 1.4,
        y: 0.14,
        z: -10.35,
        yaw: 0,
      })),
      camPos: [0, 7.6, 10.8],
      camTarget: [0, 0.5, -10.35],
    },
    {
      id: 'CS-E',
      name: 'Courtside East',
      shortLabel: 'CS-E',
      side: 'east',
      angleCenter: 0,
      angleSpan: 0.5,
      // Split into two clean 5-seat wings flanking the East hoop stanchion tunnel (|z| >= 2.2)
      positions: [-6.7, -5.55, -4.4, -3.25, -2.15, 2.15, 3.25, 4.4, 5.55, 6.7].map((z, i) => ({
        row: 'A',
        seatNum: i + 1,
        x: 16.75,
        y: 0.14,
        z,
        yaw: -Math.PI / 2,
      })),
      camPos: [-3.8, 6.8, 0],
      camTarget: [16.75, 0.5, 0],
    },
    {
      id: 'CS-W',
      name: 'Courtside West',
      shortLabel: 'CS-W',
      side: 'west',
      angleCenter: Math.PI,
      angleSpan: 0.5,
      // Split into two clean 5-seat wings flanking the West hoop stanchion tunnel (|z| >= 2.2)
      positions: [6.7, 5.55, 4.4, 3.25, 2.15, -2.15, -3.25, -4.4, -5.55, -6.7].map((z, i) => ({
        row: 'A',
        seatNum: i + 1,
        x: -16.75,
        y: 0.14,
        z,
        yaw: Math.PI / 2,
      })),
      camPos: [3.8, 6.8, 0],
      camTarget: [-16.75, 0.5, 0],
    },
  ];

  for (const def of courtsideDefs) {
    const avgX = def.positions.reduce((s, p) => s + p.x, 0) / def.positions.length;
    const avgZ = def.positions.reduce((s, p) => s + p.z, 0) / def.positions.length;
    sections.push({
      id: def.id,
      name: def.name,
      shortLabel: def.shortLabel,
      tier: 'courtside',
      tierLabel: TIER_CONFIG.courtside.label,
      basePrice: TIER_CONFIG.courtside.basePrice,
      rows: ['A'],
      seatsPerRow: def.positions.length,
      center: [avgX, 0.4, avgZ],
      cameraPos: def.camPos,
      cameraTarget: def.camTarget,
      angleCenter: def.angleCenter,
      angleSpan: def.angleSpan,
      side: def.side,
    });

    for (const p of def.positions) {
      const distFromCenter = Math.abs(p.x) < 6 ? 200 : 0;
      const price = TIER_CONFIG.courtside.basePrice + distFromCenter;
      seats.push({
        id: `${def.id}-${p.row}-${String(p.seatNum).padStart(2, '0')}`,
        sectionId: def.id,
        sectionName: def.name,
        tier: 'courtside',
        tierLabel: TIER_CONFIG.courtside.label,
        row: p.row,
        seatNumber: p.seatNum,
        price,
        position: [p.x, p.y, p.z],
        yaw: p.yaw,
        povEye: computePovEye(p.x, p.y, p.z, p.yaw),
        povLookAt: computePovLookAt(p.x, p.y + 1.26, p.z),
        instanceIndex: instanceIndex++,
      });
    }
  }

  // 2. LOWER BOWL (12 curved stadium sections: 101 - 112, 8 rows x 12 seats)
  const lowerRows = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];
  const lowerSeatsPerRow = 12;
  const numBowlSections = 12;

  for (let s = 0; s < numBowlSections; s++) {
    const sectionNum = 101 + s;
    const sectionId = `${sectionNum}`;
    const angleCenter = Math.PI / 2 + (s - 1) * ((Math.PI * 2) / numBowlSections);
    const fullSpan = (Math.PI * 2) / numBowlSections;
    const usableSpan = fullSpan * 0.84;

    const [cx, cz] = stadiumPoint(angleCenter, 23.2, 17.0);
    // Pulled-back camera so ALL 8 rows x 12 seats fit comfortably with aisle margins
    const [camX, camZ] = stadiumPoint(angleCenter, 1.8, 0.6);
    const [lookX, lookZ] = stadiumPoint(angleCenter, 23.2, 17.0);

    const isSideline = Math.abs(Math.sin(angleCenter)) > 0.65;
    const basePrice = isSideline ? 280 : 240;

    const side: ArenaSectionSpec['side'] =
      Math.abs(Math.sin(angleCenter)) > 0.75
        ? Math.sin(angleCenter) > 0
          ? 'south'
          : 'north'
        : Math.abs(Math.cos(angleCenter)) > 0.75
          ? Math.cos(angleCenter) > 0
            ? 'east'
            : 'west'
          : 'corner';

    sections.push({
      id: sectionId,
      name: `Section ${sectionNum}`,
      shortLabel: sectionId,
      tier: 'lower_bowl',
      tierLabel: TIER_CONFIG.lower_bowl.label,
      basePrice,
      rows: lowerRows,
      seatsPerRow: lowerSeatsPerRow,
      center: [cx, 3.2, cz],
      cameraPos: [camX, 11.4, camZ],
      cameraTarget: [lookX, 3.1, lookZ],
      angleCenter,
      angleSpan: usableSpan,
      side,
    });

    for (let r = 0; r < lowerRows.length; r++) {
      const rx = 19.2 + r * 1.12;
      const rz = 13.0 + r * 1.12;
      const y = 0.98 + r * 0.62;
      const rowLabel = lowerRows[r];
      const rowPrice = basePrice + (lowerRows.length - 1 - r) * 10;

      for (let k = 0; k < lowerSeatsPerRow; k++) {
        const t = k / (lowerSeatsPerRow - 1) - 0.5;
        const a = angleCenter + t * usableSpan;
        const [x, z] = stadiumPoint(a, rx, rz);
        const yaw = computeSeatYaw(x, z);

        seats.push({
          id: `${sectionId}-${rowLabel}-${String(k + 1).padStart(2, '0')}`,
          sectionId,
          sectionName: `Section ${sectionNum}`,
          tier: 'lower_bowl',
          tierLabel: TIER_CONFIG.lower_bowl.label,
          row: rowLabel,
          seatNumber: k + 1,
          price: rowPrice,
          position: [x, y, z],
          yaw,
          povEye: computePovEye(x, y, z, yaw),
          povLookAt: computePovLookAt(x, y + 1.26, z),
          instanceIndex: instanceIndex++,
        });
      }
    }
  }

  // 3. CLUB SUITES (8 private luxury suites: S201 - S208)
  const suiteRows = ['A', 'B'];
  const suiteSeatsPerRow = 6;
  const suiteXCenters = [-11.4, -3.8, 3.8, 11.4];

  const suiteConfigs: Array<{
    id: string;
    name: string;
    xCenter: number;
    zBase: number;
    zSign: number;
    side: 'north' | 'south';
    angleCenter: number;
  }> = [
    ...suiteXCenters.map((xc, idx) => ({
      id: `S20${idx + 1}`,
      name: `Suite 20${idx + 1}`,
      xCenter: xc,
      zBase: -23.6,
      zSign: -1,
      side: 'north' as const,
      angleCenter: -Math.PI / 2 + xc / 36,
    })),
    ...suiteXCenters.map((xc, idx) => ({
      id: `S20${idx + 5}`,
      name: `Suite 20${idx + 5}`,
      xCenter: -xc,
      zBase: 23.6,
      zSign: 1,
      side: 'south' as const,
      angleCenter: Math.PI / 2 - xc / 36,
    })),
  ];

  for (const suite of suiteConfigs) {
    const isCenterSuite = Math.abs(suite.xCenter) < 6;
    const basePrice = isCenterSuite ? 560 : 480;
    const camZOffset = suite.zSign * -12.6;

    sections.push({
      id: suite.id,
      name: suite.name,
      shortLabel: suite.id,
      tier: 'club_suites',
      tierLabel: TIER_CONFIG.club_suites.label,
      basePrice,
      rows: suiteRows,
      seatsPerRow: suiteSeatsPerRow,
      center: [suite.xCenter, 7.6, suite.zBase + suite.zSign * 0.8],
      cameraPos: [suite.xCenter, 8.9, suite.zBase + camZOffset],
      cameraTarget: [suite.xCenter, 7.9, suite.zBase + suite.zSign * 1.2],
      angleCenter: suite.angleCenter,
      angleSpan: 0.28,
      side: suite.side,
    });

    for (let r = 0; r < suiteRows.length; r++) {
      const rowLabel = suiteRows[r];
      const y = 7.05 + r * 0.62;
      const z = suite.zBase + suite.zSign * (r * 1.35);
      const price = basePrice + (r === 0 ? 60 : 0);

      for (let k = 0; k < suiteSeatsPerRow; k++) {
        const xOffset = (k - (suiteSeatsPerRow - 1) / 2) * 1.08;
        const x = suite.xCenter + xOffset;
        const yaw = computeSeatYaw(x * 0.25, z);

        seats.push({
          id: `${suite.id}-${rowLabel}-${String(k + 1).padStart(2, '0')}`,
          sectionId: suite.id,
          sectionName: suite.name,
          tier: 'club_suites',
          tierLabel: TIER_CONFIG.club_suites.label,
          row: rowLabel,
          seatNumber: k + 1,
          price,
          position: [x, y, z],
          yaw,
          povEye: computePovEye(x, y, z, yaw),
          povLookAt: computePovLookAt(x, y + 1.26, z),
          instanceIndex: instanceIndex++,
        });
      }
    }
  }

  // 4. UPPER LEVEL (12 steep upper-deck sections: 301 - 312, 6 rows x 13 seats)
  const upperRows = ['A', 'B', 'C', 'D', 'E', 'F'];
  const upperSeatsPerRow = 13;

  for (let s = 0; s < numBowlSections; s++) {
    const sectionNum = 301 + s;
    const sectionId = `${sectionNum}`;
    const angleCenter = Math.PI / 2 + (s - 1) * ((Math.PI * 2) / numBowlSections);
    const fullSpan = (Math.PI * 2) / numBowlSections;
    const usableSpan = fullSpan * 0.85;

    const [cx, cz] = stadiumPoint(angleCenter, 36.8, 30.8);
    // Pulled-back camera so ALL 6 rows x 13 seats fit cleanly inside viewport
    const [camX, camZ] = stadiumPoint(angleCenter, 7.5, 5.2);
    const [lookX, lookZ] = stadiumPoint(angleCenter, 36.6, 30.8);

    const isSideline = Math.abs(Math.sin(angleCenter)) > 0.65;
    const basePrice = isSideline ? 105 : 85;

    const side: ArenaSectionSpec['side'] =
      Math.abs(Math.sin(angleCenter)) > 0.75
        ? Math.sin(angleCenter) > 0
          ? 'south'
          : 'north'
        : Math.abs(Math.cos(angleCenter)) > 0.75
          ? Math.cos(angleCenter) > 0
            ? 'east'
            : 'west'
          : 'corner';

    sections.push({
      id: sectionId,
      name: `Section ${sectionNum}`,
      shortLabel: sectionId,
      tier: 'upper_level',
      tierLabel: TIER_CONFIG.upper_level.label,
      basePrice,
      rows: upperRows,
      seatsPerRow: upperSeatsPerRow,
      center: [cx, 12.6, cz],
      cameraPos: [camX, 19.6, camZ],
      cameraTarget: [lookX, 12.6, lookZ],
      angleCenter,
      angleSpan: usableSpan,
      side,
    });

    for (let r = 0; r < upperRows.length; r++) {
      const rx = 33.4 + r * 1.25;
      const rz = 27.6 + r * 1.25;
      const y = 10.65 + r * 0.85;
      const rowLabel = upperRows[r];
      const rowPrice = basePrice + (upperRows.length - 1 - r) * 8;

      for (let k = 0; k < upperSeatsPerRow; k++) {
        const t = k / (upperSeatsPerRow - 1) - 0.5;
        const a = angleCenter + t * usableSpan;
        const [x, z] = stadiumPoint(a, rx, rz);
        const yaw = computeSeatYaw(x, z);

        seats.push({
          id: `${sectionId}-${rowLabel}-${String(k + 1).padStart(2, '0')}`,
          sectionId,
          sectionName: `Section ${sectionNum}`,
          tier: 'upper_level',
          tierLabel: TIER_CONFIG.upper_level.label,
          row: rowLabel,
          seatNumber: k + 1,
          price: rowPrice,
          position: [x, y, z],
          yaw,
          povEye: computePovEye(x, y, z, yaw),
          povLookAt: computePovLookAt(x, y + 1.26, z),
          instanceIndex: instanceIndex++,
        });
      }
    }
  }

  return { sections, seats };
}

export const ARENA_LAYOUT = createBowlSectionsAndSeats();
export const ARENA_SECTIONS: ArenaSectionSpec[] = ARENA_LAYOUT.sections;
export const ARENA_SEATS: ArenaSeatSpec[] = ARENA_LAYOUT.seats;

export const SECTION_MAP = new Map<string, ArenaSectionSpec>(
  ARENA_SECTIONS.map((s) => [s.id, s]),
);

export const SEAT_MAP = new Map<string, ArenaSeatSpec>(
  ARENA_SEATS.map((s) => [s.id, s]),
);

export function getSeatsForSection(sectionId: string): ArenaSeatSpec[] {
  return ARENA_SEATS.filter((seat) => seat.sectionId === sectionId);
}

export function computeTierSummaries(
  bookedSeatIds: Set<string>,
): TierSummary[] {
  const tiers: SeatTier[] = ['courtside', 'lower_bowl', 'club_suites', 'upper_level'];
  return tiers.map((tier) => {
    const cfg = TIER_CONFIG[tier];
    const tierSeats = ARENA_SEATS.filter((s) => s.tier === tier);
    const availableSeats = tierSeats.filter((s) => !bookedSeatIds.has(s.id)).length;
    const prices = tierSeats.map((s) => s.price);
    return {
      tier,
      label: cfg.label,
      minPrice: Math.min(...prices),
      maxPrice: Math.max(...prices),
      totalSeats: tierSeats.length,
      availableSeats,
      accentHex: cfg.accentHex,
      description: cfg.description,
    };
  });
}

export function getSeedBookedSeatIds(eventId: string): string[] {
  let hash = 0;
  for (let i = 0; i < eventId.length; i++) {
    hash = (hash * 31 + eventId.charCodeAt(i)) >>> 0;
  }

  const booked: string[] = [];
  for (let i = 0; i < ARENA_SEATS.length; i++) {
    const seat = ARENA_SEATS[i];
    if (
      (seat.sectionId === 'S202' && seat.row === 'B' && seat.seatNumber >= 2 && seat.seatNumber <= 5) ||
      (seat.sectionId === '102' && seat.row === 'C' && seat.seatNumber >= 3 && seat.seatNumber <= 7)
    ) {
      continue;
    }
    const seed = (hash + i * 7919 + seat.seatNumber * 101) % 100;
    const threshold =
      seat.tier === 'courtside' ? 28 : seat.tier === 'club_suites' ? 22 : 26;
    if (seed < threshold) {
      booked.push(seat.id);
    }
  }
  return booked;
}

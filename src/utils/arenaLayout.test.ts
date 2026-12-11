import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ARENA_EVENTS,
  ARENA_SEATS,
  ARENA_SECTIONS,
  SEAT_MAP,
  SECTION_MAP,
  computeTierSummaries,
  getSeatsForSection,
  getSeedBookedSeatIds,
} from './arenaLayout';

test('arena layout generates all 4 seating tiers and 36 sections', () => {
  assert.equal(ARENA_SECTIONS.length, 36);
  const tiers = new Set(ARENA_SECTIONS.map((s) => s.tier));
  assert.deepEqual(
    [...tiers].sort(),
    ['club_suites', 'courtside', 'lower_bowl', 'upper_level'],
  );
});

test('all 1,500+ seats have unique IDs and valid parent sections', () => {
  assert.ok(ARENA_SEATS.length > 1500);
  assert.equal(SEAT_MAP.size, ARENA_SEATS.length);
  for (const seat of ARENA_SEATS) {
    assert.ok(SECTION_MAP.has(seat.sectionId), `Missing section ${seat.sectionId}`);
    assert.ok(seat.price > 0);
    assert.ok(seat.povEye[1] > seat.position[1]);
  }
});

test('showcase sections have available seats in seed data', () => {
  const booked = new Set(getSeedBookedSeatIds(ARENA_EVENTS[0].id));
  const suite202Seats = getSeatsForSection('S202').filter((s) => !booked.has(s.id));
  const sec102Seats = getSeatsForSection('102').filter((s) => !booked.has(s.id));
  assert.ok(suite202Seats.length >= 4);
  assert.ok(sec102Seats.length >= 4);
});

test('tier summaries accurately subtract booked seats', () => {
  const booked = new Set(['S202-B-02', 'S202-B-03']);
  const summaries = computeTierSummaries(booked);
  const club = summaries.find((s) => s.tier === 'club_suites');
  assert.ok(club);
  assert.equal(club.availableSeats, club.totalSeats - 2);
});

#!/usr/bin/env node
/**
 * Evaluation Seed, Reset & Timed-Refresh Script
 * Aligned with `our_docs/Context_Resources/project-essentials/1 - Evaluation Seeding Data.xlsx`.
 *
 * Usage:
 *   node scripts/seed-eval-flights.mjs                     # Seed for today (Africa/Cairo)
 *   node scripts/seed-eval-flights.mjs --date=2026-12-12   # Seed relative to evaluation date D
 *   node scripts/seed-eval-flights.mjs --reset             # Clean old test/eval records & re-seed
 *   node scripts/seed-eval-flights.mjs --logos-only        # Fill missing or example logos only
 *   node scripts/seed-eval-flights.mjs --refresh-timed     # Re-apply 10m hold (HOLD-F5) & 15m lock (U4)
 */

import { seedEnvironment } from './seed-environment.mjs';
import mongoose from 'mongoose';
import bcrypt from 'bcrypt';
import Stripe from 'stripe';

function getCairoTodayDate() {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Africa/Cairo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());
  const y = parts.find((p) => p.type === 'year')?.value;
  const m = parts.find((p) => p.type === 'month')?.value;
  const d = parts.find((p) => p.type === 'day')?.value;
  return `${y}-${m}-${d}`;
}

function addDays(dateStr, offsetDays) {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + offsetDays));
  return dt.toISOString().slice(0, 10);
}

function getTimeZoneWallClockParts(date, formatter) {
  const formattedParts = formatter.formatToParts(date);
  const getPart = (type) => formattedParts.find((p) => p.type === type)?.value ?? '0';
  let hour = Number(getPart('hour'));
  if (hour === 24) hour = 0;
  return {
    year: Number(getPart('year')),
    month: Number(getPart('month')),
    day: Number(getPart('day')),
    hour,
    minute: Number(getPart('minute')),
    second: Number(getPart('second')),
  };
}

function localToUtc(localIsoString, timeZone) {
  const [datePart, timePart] = localIsoString.split('T');
  const [year, month, day] = datePart.split('-').map(Number);
  const [hours, minutes, seconds = 0] = timePart.split(':').map(Number);
  const targetWallUtcMs = Date.UTC(year, month - 1, day, hours, minutes, seconds);

  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });

  const p1 = getTimeZoneWallClockParts(new Date(targetWallUtcMs), formatter);
  const offset1 =
    Date.UTC(p1.year, p1.month - 1, p1.day, p1.hour, p1.minute, p1.second) -
    targetWallUtcMs;

  const estimateMs = targetWallUtcMs - offset1;
  const p2 = getTimeZoneWallClockParts(new Date(estimateMs), formatter);
  const offset2 =
    Date.UTC(p2.year, p2.month - 1, p2.day, p2.hour, p2.minute, p2.second) -
    estimateMs;

  return new Date(targetWallUtcMs - offset2);
}

const EVAL_PASSWORD = process.env.EVAL_SEED_PASSWORD || 'TravelEval!2026';

const SEED_BOOKING_REFS = [
  'VY-404A1',
  'VY-102B2',
  'VY-404C3',
  'VY-909D4',
  'VY-505E5',
  'VY-606F6',
  'VY-303G7',
  'VY-505H5',
];

const LEGACY_EVAL_REFS = [
  'EVAL-FB1',
  'EVAL-FB2',
  'EVAL-FB3',
  'EVAL-FB4',
  'EVAL-FB5',
  'EVAL-FB6',
  'EVAL-FB7',
  'EVAL-HF5',
];

const SEED_FLIGHT_NUMBERS = [
  'MS101',
  'MS102',
  'MS303',
  'MS404',
  'MS505',
  'MS606',
  'MS707',
  'EK808',
  'LH909',
  'EK910',
  'EK911',
];

async function seedAirlineLogos(airlines, forceReset = false) {
  for (const iataCode of ['MS', 'EK', 'LH']) {
    const logoUrl = '/images/airlines/' + iataCode + '.svg';
    const filter = forceReset
      ? { iataCode }
      : {
          iataCode,
          $or: [
            { logoUrl: null },
            { logoUrl: /^\s*$/ },
            { logoUrl: /^https?:\/\/(?:[\w-]+\.)*example\.(?:com|org|net)(?:[/:?#]|$)/i },
          ],
        };
    const result = await airlines.updateOne(filter, { $set: { logoUrl } });
    console.log(iataCode, result.modifiedCount ? 'set ' + logoUrl : 'logo unchanged');
  }
}

async function main() {
  const args = process.argv.slice(2);
  const shouldReset = args.includes('--reset');
  const refreshTimedOnly = args.includes('--refresh-timed');
  const dateArg = args.find((a) => a.startsWith('--date='));
  const evalDate = dateArg ? dateArg.split('=')[1] : getCairoTodayDate();

  if (!/^\d{4}-\d{2}-\d{2}$/.test(evalDate)) {
    throw new Error(`Invalid --date format '${evalDate}'. Expected YYYY-MM-DD.`);
  }

  const { uri, testKey } = seedEnvironment(args.includes('--require-stripe'));
  const stripe = testKey ? new Stripe(testKey) : null;
  await mongoose.connect(uri);
  const db = mongoose.connection.db;

  const usersCol = db.collection('users');
  const airlinesCol = db.collection('airlines');
  if (args.includes('--logos-only')) {
    await seedAirlineLogos(airlinesCol, shouldReset);
    await mongoose.disconnect();
    return;
  }
  const airportsCol = db.collection('airports');
  const flightsCol = db.collection('flights');
  const bookingsCol = db.collection('flightbookings');
  const paymentsCol = db.collection('payments');
  const refundsCol = db.collection('refunds');
  const notificationsCol = db.collection('notifications');

  const now = new Date();

  // Fast path: --refresh-timed (re-applies 15m lock on U4 and 10m hold on HOLD-F5)
  if (refreshTimedOnly) {
    const lockUntil = new Date(Date.now() + 15 * 60 * 1000);
    const holdExpiresAt = new Date(Date.now() + 10 * 60 * 1000);

    const u4Res = await usersCol.updateOne(
      { email: 'youssef.hany@travelbooking.com' },
      { $set: { failedLoginAttempts: 5, lockUntil, updatedAt: now } },
    );

    const holdBooking = await bookingsCol.findOneAndUpdate(
      { bookingReference: 'VY-505H5' },
      { $set: { status: 'PENDING_PAYMENT', holdExpiresAt, updatedAt: now } },
      { returnDocument: 'after' },
    );

    if (holdBooking?.flightId) {
      await flightsCol.updateOne(
        { _id: holdBooking.flightId, 'cabins.cabinClass': 'Economy' },
        { $set: { 'cabins.$.heldSeats': 1, updatedAt: now } },
      );
    }

    console.log(
      'TIMED_REFRESH_SUCCESS:',
      JSON.stringify(
        {
          u4Matched: u4Res.matchedCount,
          u4LockUntil: lockUntil.toISOString(),
          holdF5Refreshed: Boolean(holdBooking),
          holdF5ExpiresAt: holdExpiresAt.toISOString(),
        },
        null,
        2,
      ),
    );
    await mongoose.disconnect();
    return;
  }

  // Bootstrap missing reference rows without replacing provider edits.
  const defaults = [
      { iataCode: 'CAI', name: 'Cairo International Airport', city: 'Cairo', cityId: 'cairo', country: 'Egypt', countryCode: 'EG', timeZone: 'Africa/Cairo' },
      { iataCode: 'DXB', name: 'Dubai International Airport', city: 'Dubai', cityId: 'dubai', country: 'United Arab Emirates', countryCode: 'AE', timeZone: 'Asia/Dubai' },
      { iataCode: 'LHR', name: 'Heathrow Airport', city: 'London', cityId: 'london', country: 'United Kingdom', countryCode: 'GB', timeZone: 'Europe/London' },
      { iataCode: 'JFK', name: 'John F. Kennedy International Airport', city: 'New York', cityId: 'new_york', country: 'United States', countryCode: 'US', timeZone: 'America/New_York' },
      { iataCode: 'CDG', name: 'Charles de Gaulle Airport', city: 'Paris', cityId: 'paris', country: 'France', countryCode: 'FR', timeZone: 'Europe/Paris' },
      { iataCode: 'HND', name: 'Haneda Airport', city: 'Tokyo', cityId: 'tokyo', country: 'Japan', countryCode: 'JP', timeZone: 'Asia/Tokyo' },
      { iataCode: 'RUH', name: 'King Khalid International Airport', city: 'Riyadh', cityId: 'riyadh', country: 'Saudi Arabia', countryCode: 'SA', timeZone: 'Asia/Riyadh' },
      { iataCode: 'FRA', name: 'Frankfurt Airport', city: 'Frankfurt', cityId: 'frankfurt', country: 'Germany', countryCode: 'DE', timeZone: 'Europe/Berlin' },
      { iataCode: 'LXR', name: 'Luxor Airport', city: 'Luxor', cityId: 'luxor', country: 'Egypt', countryCode: 'EG', timeZone: 'Africa/Cairo' },
    ];
  await airportsCol.bulkWrite(defaults.map(airport => ({
    updateOne: { filter: { iataCode: airport.iataCode }, update: { $setOnInsert: airport }, upsert: true },
  })));
  for (const [iataCode, name, country] of [
    ['MS', 'EgyptAir', 'Egypt'], ['EK', 'Emirates', 'United Arab Emirates'], ['LH', 'Lufthansa', 'Germany'],
  ]) {
    await airlinesCol.updateOne({ iataCode }, {
      $setOnInsert: { iataCode, name, country, isActive: true, createdAt: now },
    }, { upsert: true });
  }

  await seedAirlineLogos(airlinesCol, shouldReset);

  const airportList = await airportsCol.find({}).toArray();
  const airportsByIata = Object.fromEntries(airportList.map((a) => [a.iataCode, a]));
  for (const reqIata of ['CAI', 'LXR', 'DXB', 'RUH', 'CDG', 'JFK', 'LHR', 'FRA']) {
    if (!airportsByIata[reqIata]) {
      throw new Error(`Required official airport '${reqIata}' not found in DB.`);
    }
  }

  // 2. Load Airlines AL1 (MS), AL2 (EK), AL4 (LH) & configure official policies
  const airlineMS = await airlinesCol.findOne({ iataCode: 'MS' });
  const airlineEK = await airlinesCol.findOne({ iataCode: 'EK' });
  const airlineLH = await airlinesCol.findOne({ iataCode: 'LH' });
  if (!airlineMS || !airlineEK || !airlineLH) {
    throw new Error('Required airlines MS (AL1), EK (AL2), LH (AL4) must exist in DB.');
  }

  const al1Tiers = [
    { daysBefore: 7, hoursBefore: 168, refundPercentage: 100 },
    { daysBefore: 3, hoursBefore: 72, refundPercentage: 50 },
    { daysBefore: 1, hoursBefore: 24, refundPercentage: 20 },
  ];

  await airlinesCol.updateOne(
    { _id: airlineMS._id },
    {
      $set: {
        isActive: true,
        baggagePolicy: {
          cabinBagAllowanceKg: 8,
          checkedBagAllowanceKg: 23,
          excessBagFeePerKg: 20,
          extraBagPrice: 200,
          maxExtraBagsPerPassenger: 2,
        },
        cancellationPolicy: {
          freeCancellationHours: 168,
          refundPercentage: 100,
          tiers: al1Tiers,
        },
        updatedAt: now,
      },
    },
  );

  for (const extraAirline of [airlineEK, airlineLH]) {
    await airlinesCol.updateOne(
      { _id: extraAirline._id },
      {
        $set: {
          isActive: true,
          'baggagePolicy.extraBagPrice': 250,
          'baggagePolicy.maxExtraBagsPerPassenger': 2,
          updatedAt: now,
        },
      },
    );
  }

  // 3. Clean out legacy @voya.test / @voya-test.local QA clutter and reset seeded records if --reset
  const legacyTestUsers = await usersCol
    .find({ email: { $regex: /@(voya\.test|voya-test\.local)$/i } })
    .toArray();
  const legacyUserIds = legacyTestUsers.map((u) => u._id);

  const refsToPurge = shouldReset
    ? [...SEED_BOOKING_REFS, ...LEGACY_EVAL_REFS]
    : LEGACY_EVAL_REFS;

  const oldBookings = await bookingsCol
    .find({
      $or: [
        { bookingReference: { $in: refsToPurge } },
        ...(legacyUserIds.length ? [{ userId: { $in: legacyUserIds } }] : []),
      ],
    })
    .toArray();
  const oldBookingIds = oldBookings.map((b) => b._id);

  if (oldBookingIds.length) {
    await refundsCol.deleteMany({ bookingId: { $in: oldBookingIds } });
    await paymentsCol.deleteMany({ bookingId: { $in: oldBookingIds } });
    await bookingsCol.deleteMany({ _id: { $in: oldBookingIds } });
  }
  if (legacyUserIds.length) {
    await notificationsCol.deleteMany({ userId: { $in: legacyUserIds } });
    await usersCol.deleteMany({ _id: { $in: legacyUserIds } });
  }
  if (shouldReset) {
    await flightsCol.deleteMany({ flightNumber: { $in: SEED_FLIGHT_NUMBERS } });
  }

  // 4. Upsert realistic synthetic evaluation accounts (@travelbooking.com)
  const passwordHash = await bcrypt.hash(EVAL_PASSWORD, 12);

  const userSpecs = [
    {
      key: 'A1',
      name: 'System Administrator',
      email: 'admin@travelbooking.com',
      role: 'ADMINISTRATOR',
      isSuspended: false,
      failedLoginAttempts: 0,
      lockUntil: null,
      note: 'Admin',
    },
    {
      key: 'U1',
      name: 'Nour El-Din',
      email: 'nour.eldin@travelbooking.com',
      role: 'REGISTERED_USER',
      isSuspended: false,
      failedLoginAttempts: 0,
      lockUntil: null,
      note: 'Main traveler (FB1, FB2, FB6, NOT1)',
    },
    {
      key: 'U2',
      name: 'Salma Mansour',
      email: 'salma.mansour@travelbooking.com',
      role: 'REGISTERED_USER',
      isSuspended: false,
      failedLoginAttempts: 0,
      lockUntil: null,
      note: 'Second traveler (FB3, FB5, HOLD-F5, FB7)',
    },
    {
      key: 'U3',
      name: 'Omar Farouk',
      email: 'omar.farouk@travelbooking.com',
      role: 'REGISTERED_USER',
      isSuspended: true,
      failedLoginAttempts: 0,
      lockUntil: null,
      note: 'Suspended traveler (ACC-S03)',
    },
    {
      key: 'U4',
      name: 'Youssef Hany',
      email: 'youssef.hany@travelbooking.com',
      role: 'REGISTERED_USER',
      isSuspended: false,
      failedLoginAttempts: 5,
      lockUntil: new Date(Date.now() + 15 * 60 * 1000),
      note: 'Locked 15m traveler (ACC-S03)',
    },
    {
      key: 'U5',
      name: 'Mariam Tarek',
      email: 'mariam.tarek@travelbooking.com',
      role: 'REGISTERED_USER',
      isSuspended: false,
      failedLoginAttempts: 0,
      lockUntil: null,
      note: 'Disposable traveler (no upcoming bookings)',
    },
    {
      key: 'U6',
      name: 'Karim Adel',
      email: 'karim.adel@travelbooking.com',
      role: 'REGISTERED_USER',
      isSuspended: false,
      failedLoginAttempts: 0,
      lockUntil: null,
      note: 'Traveler for suspension (FB4 on AL4)',
    },
    {
      key: 'U7',
      name: 'Layla Hassan',
      email: 'layla.hassan@travelbooking.com',
      role: 'REGISTERED_USER',
      isSuspended: false,
      failedLoginAttempts: 0,
      lockUntil: null,
      note: 'Traveler for admin password reset',
    },
    {
      key: 'M1',
      name: 'EgyptAir Moderator',
      email: 'moderator.ms@travelbooking.com',
      role: 'AIRLINE_MODERATOR',
      airlineId: airlineMS._id,
      isSuspended: false,
      failedLoginAttempts: 0,
      lockUntil: null,
      note: 'Airline Moderator -> AL1 (MS)',
    },
    {
      key: 'M2',
      name: 'Emirates Moderator',
      email: 'moderator.ek@travelbooking.com',
      role: 'AIRLINE_MODERATOR',
      airlineId: airlineEK._id,
      isSuspended: false,
      failedLoginAttempts: 0,
      lockUntil: null,
      note: 'Airline Moderator -> AL2 (EK)',
    },
    {
      key: 'M5',
      name: 'Lufthansa Moderator',
      email: 'moderator.lh@travelbooking.com',
      role: 'AIRLINE_MODERATOR',
      airlineId: airlineLH._id,
      isSuspended: false,
      failedLoginAttempts: 0,
      lockUntil: null,
      note: 'Airline Moderator -> AL4 (LH)',
    },
  ];

  const userIds = {};
  for (const spec of userSpecs) {
    const updateDoc = {
      name: spec.name,
      email: spec.email,
      password: passwordHash,
      role: spec.role,
      termsAccepted: true,
      termsAcceptedAt: now,
      preferredCurrency: 'EGP',
      failedLoginAttempts: spec.failedLoginAttempts,
      lockUntil: spec.lockUntil,
      isSuspended: spec.isSuspended,
      isDeactivated: false,
      mustChangePassword: false,
      emailVerified: true,
      updatedAt: now,
      ...(spec.airlineId ? { airlineId: spec.airlineId } : {}),
    };

    const res = await usersCol.findOneAndUpdate(
      { email: spec.email },
      { $set: updateDoc, $setOnInsert: { createdAt: now } },
      { upsert: true, returnDocument: 'after' },
    );
    userIds[spec.key] = res._id;
  }

  if (shouldReset) {
    await notificationsCol.deleteMany({ userId: userIds.U1 });
  }

  // 5. Upsert Flights F1..F11 using IANA timezone localToUtc matching FlightsService
  function makeFlightDoc({
    airlineId,
    flightNumber,
    depIata,
    arrIata,
    depDateOffset,
    arrDateOffset = depDateOffset,
    depClock,
    arrClock,
    status = 'Scheduled',
    cabins,
  }) {
    const depAirport = airportsByIata[depIata];
    const arrAirport = airportsByIata[arrIata];
    const depDateLocal = addDays(evalDate, depDateOffset);
    const arrDateLocal = addDays(evalDate, arrDateOffset);
    const departureTimeLocal = `${depDateLocal}T${depClock}`;
    const arrivalTimeLocal = `${arrDateLocal}T${arrClock}`;
    const departureTimeUtc = localToUtc(departureTimeLocal, depAirport.timeZone);
    const arrivalTimeUtc = localToUtc(arrivalTimeLocal, arrAirport.timeZone);

    return {
      airlineId,
      flightNumber,
      departureAirportId: depAirport._id,
      arrivalAirportId: arrAirport._id,
      departureAirportIata: depIata,
      arrivalAirportIata: arrIata,
      departureDateLocal: depDateLocal,
      departureTimeLocal,
      arrivalTimeLocal,
      departureTimeUtc,
      arrivalTimeUtc,
      status,
      cabins,
      updatedAt: now,
    };
  }

  const flightSpecs = [
    {
      key: 'F1',
      doc: makeFlightDoc({
        airlineId: airlineMS._id,
        flightNumber: 'MS101',
        depIata: 'CAI',
        arrIata: 'LXR',
        depDateOffset: 5,
        depClock: '09:00:00',
        arrClock: '10:15:00',
        cabins: [
          {
            cabinClass: 'Economy',
            seatCount: 50,
            price: 1000,
            freeBaggageBags: 1,
            baggageMaxWeightKg: 23,
            bookedSeats: 0,
            heldSeats: 0,
          },
          {
            cabinClass: 'Business',
            seatCount: 12,
            price: 2000,
            freeBaggageBags: 2,
            baggageMaxWeightKg: 32,
            bookedSeats: 0,
            heldSeats: 0,
          },
        ],
      }),
    },
    {
      key: 'F2',
      doc: makeFlightDoc({
        airlineId: airlineMS._id,
        flightNumber: 'MS102',
        depIata: 'LXR',
        arrIata: 'CAI',
        depDateOffset: 9,
        depClock: '14:00:00',
        arrClock: '15:15:00',
        cabins: [
          {
            cabinClass: 'Economy',
            seatCount: 50,
            price: 1000,
            freeBaggageBags: 1,
            baggageMaxWeightKg: 23,
            bookedSeats: 0,
            heldSeats: 0,
          },
          {
            cabinClass: 'Business',
            seatCount: 12,
            price: 2000,
            freeBaggageBags: 2,
            baggageMaxWeightKg: 32,
            bookedSeats: 0,
            heldSeats: 0,
          },
        ],
      }),
    },
    {
      key: 'F3',
      doc: makeFlightDoc({
        airlineId: airlineMS._id,
        flightNumber: 'MS303',
        depIata: 'CAI',
        arrIata: 'DXB',
        depDateOffset: 6,
        depClock: '10:00:00',
        arrClock: '14:30:00',
        cabins: [
          {
            cabinClass: 'Economy',
            seatCount: 10,
            price: 4200,
            freeBaggageBags: 1,
            baggageMaxWeightKg: 23,
            bookedSeats: 9,
            heldSeats: 0,
          },
          {
            cabinClass: 'Business',
            seatCount: 8,
            price: 8500,
            freeBaggageBags: 2,
            baggageMaxWeightKg: 32,
            bookedSeats: 0,
            heldSeats: 0,
          },
        ],
      }),
    },
    {
      key: 'F4',
      doc: makeFlightDoc({
        airlineId: airlineMS._id,
        flightNumber: 'MS404',
        depIata: 'CAI',
        arrIata: 'RUH',
        depDateOffset: 5,
        depClock: '11:00:00',
        arrClock: '14:30:00',
        cabins: [
          {
            cabinClass: 'Economy',
            seatCount: 40,
            price: 1000,
            freeBaggageBags: 1,
            baggageMaxWeightKg: 23,
            bookedSeats: 2,
            heldSeats: 0,
          },
          {
            cabinClass: 'Business',
            seatCount: 10,
            price: 2000,
            freeBaggageBags: 2,
            baggageMaxWeightKg: 32,
            bookedSeats: 0,
            heldSeats: 0,
          },
        ],
      }),
    },
    {
      key: 'F5',
      doc: makeFlightDoc({
        airlineId: airlineMS._id,
        flightNumber: 'MS505',
        depIata: 'CAI',
        arrIata: 'CDG',
        depDateOffset: 7,
        depClock: '08:30:00',
        arrClock: '12:45:00',
        cabins: [
          {
            cabinClass: 'Economy',
            seatCount: 30,
            price: 1000,
            freeBaggageBags: 1,
            baggageMaxWeightKg: 23,
            bookedSeats: 1,
            heldSeats: 1,
          },
          {
            cabinClass: 'Business',
            seatCount: 8,
            price: 2500,
            freeBaggageBags: 2,
            baggageMaxWeightKg: 32,
            bookedSeats: 0,
            heldSeats: 0,
          },
        ],
      }),
    },
    {
      key: 'F6',
      doc: makeFlightDoc({
        airlineId: airlineMS._id,
        flightNumber: 'MS606',
        depIata: 'CAI',
        arrIata: 'DXB',
        depDateOffset: -10,
        depClock: '08:00:00',
        arrClock: '12:30:00',
        status: 'Departed',
        cabins: [
          {
            cabinClass: 'Economy',
            seatCount: 40,
            price: 1000,
            freeBaggageBags: 1,
            baggageMaxWeightKg: 23,
            bookedSeats: 1,
            heldSeats: 0,
          },
        ],
      }),
    },
    {
      key: 'F7',
      doc: makeFlightDoc({
        airlineId: airlineMS._id,
        flightNumber: 'MS707',
        depIata: 'CAI',
        arrIata: 'JFK',
        depDateOffset: 12,
        depClock: '09:30:00',
        arrClock: '14:30:00',
        cabins: [
          {
            cabinClass: 'Economy',
            seatCount: 60,
            price: 12500,
            freeBaggageBags: 2,
            baggageMaxWeightKg: 23,
            bookedSeats: 0,
            heldSeats: 0,
          },
          {
            cabinClass: 'Business',
            seatCount: 16,
            price: 32000,
            freeBaggageBags: 2,
            baggageMaxWeightKg: 32,
            bookedSeats: 0,
            heldSeats: 0,
          },
        ],
      }),
    },
    {
      key: 'F8',
      doc: makeFlightDoc({
        airlineId: airlineEK._id,
        flightNumber: 'EK808',
        depIata: 'DXB',
        arrIata: 'LHR',
        depDateOffset: 6,
        depClock: '07:45:00',
        arrClock: '12:15:00',
        cabins: [
          {
            cabinClass: 'Economy',
            seatCount: 45,
            price: 8900,
            freeBaggageBags: 1,
            baggageMaxWeightKg: 23,
            bookedSeats: 0,
            heldSeats: 0,
          },
        ],
      }),
    },
    {
      key: 'F9',
      doc: makeFlightDoc({
        airlineId: airlineLH._id,
        flightNumber: 'LH909',
        depIata: 'FRA',
        arrIata: 'CAI',
        depDateOffset: 6,
        depClock: '13:00:00',
        arrClock: '18:10:00',
        cabins: [
          {
            cabinClass: 'Economy',
            seatCount: 40,
            price: 2200,
            freeBaggageBags: 1,
            baggageMaxWeightKg: 23,
            bookedSeats: 1,
            heldSeats: 0,
          },
        ],
      }),
    },
    {
      key: 'F10',
      doc: makeFlightDoc({
        airlineId: airlineEK._id,
        flightNumber: 'EK910',
        depIata: 'LHR',
        arrIata: 'CAI',
        depDateOffset: 5,
        depClock: '10:00:00',
        arrClock: '16:50:00',
        cabins: [
          {
            cabinClass: 'Economy',
            seatCount: 40,
            price: 6400,
            freeBaggageBags: 1,
            baggageMaxWeightKg: 23,
            bookedSeats: 0,
            heldSeats: 0,
          },
        ],
      }),
    },
    {
      key: 'F11',
      doc: makeFlightDoc({
        airlineId: airlineEK._id,
        flightNumber: 'EK911',
        depIata: 'CAI',
        arrIata: 'LHR',
        depDateOffset: 8,
        depClock: '11:15:00',
        arrClock: '14:40:00',
        cabins: [
          {
            cabinClass: 'Economy',
            seatCount: 40,
            price: 6400,
            freeBaggageBags: 1,
            baggageMaxWeightKg: 23,
            bookedSeats: 0,
            heldSeats: 0,
          },
        ],
      }),
    },
  ];

  const flightDocs = {};
  for (const spec of flightSpecs) {
    await flightsCol.deleteMany({
      airlineId: spec.doc.airlineId,
      flightNumber: spec.doc.flightNumber,
      departureDateLocal: { $ne: spec.doc.departureDateLocal },
    });

    const res = await flightsCol.findOneAndUpdate(
      {
        airlineId: spec.doc.airlineId,
        flightNumber: spec.doc.flightNumber,
        departureDateLocal: spec.doc.departureDateLocal,
      },
      { $set: spec.doc, $setOnInsert: { createdAt: now } },
      { upsert: true, returnDocument: 'after' },
    );
    flightDocs[spec.key] = res;
  }

  // 6. Upsert FlightBookings FB1..FB7 + HOLD-F5 + Stripe/Local Payment & Refund records
  const basePolicySnapshot = {
    cabinBagAllowanceKg: 8,
    checkedBagAllowanceKg: 23,
    excessBagFeePerKg: 20,
    extraBagPrice: 200,
    maxExtraBagsPerPassenger: 2,
    freeCancellationHours: 168,
    refundPercentage: 100,
    tiers: al1Tiers,
    acceptedAt: now,
  };

  function makePriceBreakdown(fare = 1000) {
    return {
      baseFarePerPassenger: fare,
      passengerCount: 1,
      adultCount: 1,
      childCount: 0,
      infantCount: 0,
      infantFarePerPassenger: fare * 0.1,
      infantTotal: 0,
      baseTotal: fare,
      extraBaggageKg: 0,
      extraBagsCount: 0,
      extraBaggageFee: 0,
      totalPrice: fare,
      currency: 'EGP',
    };
  }

  function makePassenger(firstName, lastName, passportNumber) {
    return [
      {
        firstName,
        lastName,
        passportNumber,
        dateOfBirth: '1997-05-14',
        nationality: 'EG',
        passengerType: 'adult',
        extraBagsCount: 0,
        extraBaggageKg: 0,
      },
    ];
  }

  const bookingSpecs = [
    {
      key: 'FB1',
      paidAmount: 1000,
      paymentMode: 'succeeded',
      doc: {
        userId: userIds.U1,
        flightId: flightDocs.F4._id,
        cabinClass: 'Economy',
        passengerCount: 1,
        adultCount: 1,
        childCount: 0,
        infantCount: 0,
        passengers: makePassenger('Nour', 'El-Din', 'A11001101'),
        extraBaggageKg: 0,
        extraBagsCount: 0,
        priceBreakdown: makePriceBreakdown(1000),
        policySnapshot: basePolicySnapshot,
        status: 'CONFIRMED',
        bookingReference: 'VY-404A1',
        eTicketCode: 'ETK-VY404A1',
        updatedAt: now,
      },
    },
    {
      key: 'FB2',
      paidAmount: 1000,
      paymentMode: 'refunded',
      doc: {
        userId: userIds.U1,
        flightId: flightDocs.F2._id,
        cabinClass: 'Economy',
        passengerCount: 1,
        adultCount: 1,
        childCount: 0,
        infantCount: 0,
        passengers: makePassenger('Nour', 'El-Din', 'A11001101'),
        extraBaggageKg: 0,
        extraBagsCount: 0,
        priceBreakdown: makePriceBreakdown(1000),
        policySnapshot: basePolicySnapshot,
        status: 'CANCELLED',
        bookingReference: 'VY-102B2',
        eTicketCode: 'ETK-VY102B2',
        cancelledAt: new Date(Date.now() - 2 * 24 * 3600 * 1000),
        refundAmount: 1000,
        cancellationReason: 'Customer requested cancellation within free tier',
        updatedAt: now,
      },
    },
    {
      key: 'FB3',
      paidAmount: 1000,
      paymentMode: 'succeeded',
      doc: {
        userId: userIds.U2,
        flightId: flightDocs.F4._id,
        cabinClass: 'Economy',
        passengerCount: 1,
        adultCount: 1,
        childCount: 0,
        infantCount: 0,
        passengers: makePassenger('Salma', 'Mansour', 'B22002202'),
        extraBaggageKg: 0,
        extraBagsCount: 0,
        priceBreakdown: makePriceBreakdown(1000),
        policySnapshot: basePolicySnapshot,
        status: 'CONFIRMED',
        bookingReference: 'VY-404C3',
        eTicketCode: 'ETK-VY404C3',
        updatedAt: now,
      },
    },
    {
      key: 'FB4',
      paidAmount: 2200,
      paymentMode: 'succeeded',
      doc: {
        userId: userIds.U6,
        flightId: flightDocs.F9._id,
        cabinClass: 'Economy',
        passengerCount: 1,
        adultCount: 1,
        childCount: 0,
        infantCount: 0,
        passengers: makePassenger('Karim', 'Adel', 'C66006606'),
        extraBaggageKg: 0,
        extraBagsCount: 0,
        priceBreakdown: makePriceBreakdown(2200),
        policySnapshot: basePolicySnapshot,
        status: 'CONFIRMED',
        bookingReference: 'VY-909D4',
        eTicketCode: 'ETK-VY909D4',
        updatedAt: now,
      },
    },
    {
      key: 'FB5',
      paidAmount: 1000,
      paymentMode: 'succeeded',
      doc: {
        userId: userIds.U2,
        flightId: flightDocs.F5._id,
        cabinClass: 'Economy',
        passengerCount: 1,
        adultCount: 1,
        childCount: 0,
        infantCount: 0,
        passengers: makePassenger('Salma', 'Mansour', 'B22002202'),
        extraBaggageKg: 0,
        extraBagsCount: 0,
        priceBreakdown: makePriceBreakdown(1000),
        policySnapshot: basePolicySnapshot,
        status: 'CONFIRMED',
        bookingReference: 'VY-505E5',
        eTicketCode: 'ETK-VY505E5',
        updatedAt: now,
      },
    },
    {
      key: 'HOLD-F5',
      paidAmount: 0,
      paymentMode: null,
      doc: {
        userId: userIds.U2,
        flightId: flightDocs.F5._id,
        cabinClass: 'Economy',
        passengerCount: 1,
        adultCount: 1,
        childCount: 0,
        infantCount: 0,
        passengers: makePassenger('Salma', 'Mansour', 'B22002202'),
        extraBaggageKg: 0,
        extraBagsCount: 0,
        priceBreakdown: makePriceBreakdown(1000),
        policySnapshot: basePolicySnapshot,
        status: 'PENDING_PAYMENT',
        holdExpiresAt: new Date(Date.now() + 10 * 60 * 1000),
        bookingReference: 'VY-505H5',
        updatedAt: now,
      },
    },
    {
      key: 'FB6',
      paidAmount: 1000,
      paymentMode: 'succeeded',
      doc: {
        userId: userIds.U1,
        flightId: flightDocs.F6._id,
        cabinClass: 'Economy',
        passengerCount: 1,
        adultCount: 1,
        childCount: 0,
        infantCount: 0,
        passengers: makePassenger('Nour', 'El-Din', 'A11001101'),
        extraBaggageKg: 0,
        extraBagsCount: 0,
        priceBreakdown: makePriceBreakdown(1000),
        policySnapshot: basePolicySnapshot,
        status: 'COMPLETED',
        bookingReference: 'VY-606F6',
        eTicketCode: 'ETK-VY606F6',
        updatedAt: now,
      },
    },
    {
      key: 'FB7',
      paidAmount: 4200,
      paymentMode: 'cancelled_expired',
      doc: {
        userId: userIds.U2,
        flightId: flightDocs.F3._id,
        cabinClass: 'Economy',
        passengerCount: 1,
        adultCount: 1,
        childCount: 0,
        infantCount: 0,
        passengers: [],
        extraBaggageKg: 0,
        extraBagsCount: 0,
        priceBreakdown: makePriceBreakdown(4200),
        policySnapshot: basePolicySnapshot,
        status: 'EXPIRED',
        holdExpiresAt: new Date(Date.now() - 25 * 60 * 1000),
        bookingReference: 'VY-303G7',
        updatedAt: now,
      },
    },
  ];

  let stripePaymentsCreated = 0;
  let stripeRefundsCreated = 0;

  const bookingDocs = {};
  for (const spec of bookingSpecs) {
    const res = await bookingsCol.findOneAndUpdate(
      { bookingReference: spec.doc.bookingReference },
      { $set: spec.doc, $setOnInsert: { createdAt: now } },
      { upsert: true, returnDocument: 'after' },
    );
    bookingDocs[spec.key] = res;

    if (!spec.paymentMode) continue;

    const existingPayment = await paymentsCol.findOne({
      bookingType: 'flight',
      bookingId: res._id,
    });

    let stripePaymentIntentId = existingPayment?.stripePaymentIntentId;
    let stripeRefundId;

    if (stripe && !stripePaymentIntentId) {
      if (spec.paymentMode === 'succeeded' || spec.paymentMode === 'refunded') {
        const pi = await stripe.paymentIntents.create({
          amount: Math.round(spec.paidAmount * 100),
          currency: 'egp',
          confirm: true,
          payment_method: 'pm_card_visa',
          automatic_payment_methods: { enabled: true, allow_redirects: 'never' },
          metadata: {
            bookingType: 'flight',
            bookingId: String(res._id),
            bookingReference: spec.doc.bookingReference,
          },
        }, { idempotencyKey: 'eval-flight-' + res._id });
        if (pi.livemode || pi.status !== 'succeeded' || pi.amount_received !== Math.round(spec.paidAmount * 100)) {
          throw new Error('Unverified test charge for ' + spec.doc.bookingReference);
        }
        stripePaymentIntentId = pi.id;
        stripePaymentsCreated += 1;

        if (spec.paymentMode === 'refunded') {
          const r = await stripe.refunds.create({ payment_intent: pi.id },
            { idempotencyKey: 'eval-flight-refund-' + res._id });
          if (r.status !== 'succeeded') throw new Error('Test refund has not settled for ' + spec.doc.bookingReference);
          stripeRefundId = r.id;
          stripeRefundsCreated += 1;
        }
      } else if (spec.paymentMode === 'cancelled_expired') {
        const pi = await stripe.paymentIntents.create({
          amount: Math.round(spec.paidAmount * 100),
          currency: 'egp',
          automatic_payment_methods: { enabled: true, allow_redirects: 'never' },
          metadata: {
            bookingType: 'flight',
            bookingId: String(res._id),
            bookingReference: spec.doc.bookingReference,
          },
        }, { idempotencyKey: 'eval-flight-expired-' + res._id });
        await stripe.paymentIntents.cancel(pi.id, {}, { idempotencyKey: 'eval-flight-void-' + res._id });
        stripePaymentIntentId = pi.id;
        stripePaymentsCreated += 1;
      }
    }

    const paymentStatus =
      spec.paymentMode === 'cancelled_expired' ? 'failed' : spec.paymentMode;

    const paymentSet = {
      userId: spec.doc.userId,
      bookingType: 'flight',
      bookingId: res._id,
      amount: spec.paidAmount,
      currency: 'EGP',
      status: paymentStatus,
      attempts: 1,
      updatedAt: now,
      ...(paymentStatus === 'succeeded' || paymentStatus === 'refunded'
        ? { paidAt: now }
        : { failureReason: 'Seat hold expired before payment completion' }),
      ...(stripePaymentIntentId ? { stripePaymentIntentId } : {}),
    };

    const paymentDoc = await paymentsCol.findOneAndUpdate(
      { bookingType: 'flight', bookingId: res._id },
      { $set: paymentSet, $setOnInsert: { createdAt: now } },
      { upsert: true, returnDocument: 'after' },
    );

    if (spec.paymentMode === 'refunded') {
      await refundsCol.findOneAndUpdate(
        { bookingType: 'flight', bookingId: res._id },
        {
          $set: {
            paymentId: paymentDoc._id,
            bookingId: res._id,
            bookingType: 'flight',
            userId: spec.doc.userId,
            amount: spec.paidAmount,
            currency: 'EGP',
            refundPercent: 100,
            status: 'succeeded',
            policyApplied: { freeCancellationHours: 168, refundPercentage: 100, tiers: al1Tiers },
            ...(stripeRefundId ? { stripeRefundId } : {}),
            updatedAt: now,
          },
          $setOnInsert: { createdAt: now },
        },
        { upsert: true },
      );
    }
  }

  // 7. Seed NOT1: 3 unread notifications for U1 (GEN-01)
  const notificationSpecs = [
    {
      entityType: 'FlightBooking',
      entityId: String(bookingDocs.FB1._id),
      type: 'BOOKING_CONFIRMED',
      title: 'Flight booking confirmed',
      message: `Your EgyptAir flight MS404 (CAI -> RUH on ${addDays(evalDate, 5)}) booking VY-404A1 is confirmed. E-ticket ETK-VY404A1 is ready.`,
      linkUrl: `/bookings/flights/${bookingDocs.FB1._id.toString()}`,
    },
    {
      entityType: 'FlightBooking',
      entityId: String(bookingDocs.FB2._id),
      type: 'CANCELLATION_REFUND',
      title: 'Flight refund processed',
      message: `Booking VY-102B2 on MS102 was cancelled under the 7-day 100% policy tier. Refund of 1,000 EGP has been processed.`,
      linkUrl: `/bookings/flights/${bookingDocs.FB2._id.toString()}`,
    },
    {
      entityType: 'Flight',
      entityId: String(flightDocs.F1._id),
      type: 'FLIGHT_SCHEDULE_CHANGE',
      title: 'Flight schedule updated',
      message: `EgyptAir MS101 (CAI -> LXR on ${addDays(evalDate, 5)}) departure is scheduled for 09:00 Africa/Cairo.`,
      linkUrl: '/bookings/flights',
    },
  ];

  for (const n of notificationSpecs) {
    await notificationsCol.findOneAndUpdate(
      { userId: userIds.U1, type: n.type, entityId: n.entityId },
      {
        $set: {
          userId: userIds.U1,
          type: n.type,
          title: n.title,
          message: n.message,
          entityType: n.entityType,
          entityId: n.entityId,
          linkUrl: n.linkUrl,
          isRead: false,
          readAt: null,
          updatedAt: now,
        },
        $setOnInsert: { createdAt: now },
      },
      { upsert: true },
    );
  }

  const summary = {
    evalDate,
    legacyTestUsersRemoved: legacyUserIds.length,
    usersSeeded: Object.keys(userIds).length,
    flightsSeeded: Object.keys(flightDocs).length,
    bookingsSeeded: Object.keys(bookingDocs).length,
    u1UnreadNotifications: await notificationsCol.countDocuments({
      userId: userIds.U1,
      isRead: false,
    }),
    stripeMode: stripe
      ? `live-test-key (created ${stripePaymentsCreated} PIs, ${stripeRefundsCreated} refunds)`
      : 'local-only (STRIPE_SECRET_KEY not set in .env)',
    f7UtcVerification: {
      departureLocal: flightDocs.F7.departureTimeLocal,
      departureUtc: flightDocs.F7.departureTimeUtc,
      arrivalLocal: flightDocs.F7.arrivalTimeLocal,
      arrivalUtc: flightDocs.F7.arrivalTimeUtc,
    },
  };

  console.log('EVAL_SEED_SUCCESS:', JSON.stringify(summary, null, 2));
  console.log('\nEVALUATOR_ACCOUNTS (Password for all: ' + EVAL_PASSWORD + '):');
  for (const s of userSpecs) {
    console.log(`  ${s.key.padEnd(3)} | ${s.email.padEnd(34)} | ${s.name.padEnd(20)} | ${s.note}`);
  }

  await mongoose.disconnect();
}

main().catch((err) => {
  console.error('EVAL_SEED_ERROR:', err);
  process.exit(1);
});

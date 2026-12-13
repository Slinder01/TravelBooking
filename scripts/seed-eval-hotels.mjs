#!/usr/bin/env node
/**
 * Evaluation Hotels Seed & Reset Script (H1, H2, H4, R1-R8, HB1-HB6, RV1, M3, M4)
 * Aligned with `our_docs/Context_Resources/project-essentials/1 - Evaluation Seeding Data.xlsx`.
 *
 * Usage:
 *   node scripts/seed-eval-hotels.mjs                     # Seed for today (Africa/Cairo)
 *   node scripts/seed-eval-hotels.mjs --date=2026-12-12   # Seed relative to evaluation date D
 *   node scripts/seed-eval-hotels.mjs --reset             # Wipe & re-seed evaluation hotel data
 */

import { seedEnvironment } from './seed-environment.mjs';
import mongoose from 'mongoose';
import Stripe from 'stripe';
import bcrypt from 'bcrypt';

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

function addDaysDate(dateStr, offsetDays) {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + offsetDays, 0, 0, 0, 0));
}

const EVAL_PASSWORD = process.env.EVAL_SEED_PASSWORD || 'TravelEval!2026';

const SEED_HOTEL_NAMES = [
  'Nile Heritage Grand Hotel',
  'Zamalek Boutique Residence',
  'Karnak Riverside Sanctuary',
];

async function seedHotelPayment(db, stripe, booking, now) {
  const payments = db.collection('payments');
  const filter = { bookingType: 'hotel', bookingId: booking._id };
  const prior = await payments.findOne(filter);
  const amount = Math.round(booking.totalPrice * 100);
  const metadata = { bookingType: 'hotel', bookingId: String(booking._id), bookingReference: booking.bookingReference };
  const intent = prior?.stripePaymentIntentId
    ? await stripe.paymentIntents.retrieve(prior.stripePaymentIntentId, { expand: ['latest_charge'] })
    : await stripe.paymentIntents.create({
        amount, currency: 'egp', confirm: true, payment_method: 'pm_card_visa', metadata,
        automatic_payment_methods: { enabled: true, allow_redirects: 'never' },
        expand: ['latest_charge'],
      }, { idempotencyKey: 'eval-hotel-' + booking._id });
  if (intent.livemode || intent.status !== 'succeeded' || intent.amount_received !== amount ||
      intent.currency !== 'egp' || intent.metadata.bookingId !== metadata.bookingId ||
      intent.latest_charge?.amount_refunded) {
    throw new Error('Unable to verify an unrefunded test payment for ' + booking.bookingReference);
  }
  const payment = await payments.findOneAndUpdate(filter, {
    $set: { ...filter, userId: booking.userId, amount: booking.totalPrice, currency: 'EGP',
      status: 'succeeded', stripePaymentIntentId: intent.id, paidAt: new Date(intent.created * 1000),
      attempts: 1, updatedAt: now },
    $setOnInsert: { createdAt: now },
  }, { upsert: true, returnDocument: 'after' });
  await db.collection('bookings').updateOne({ _id: booking._id }, { $set: { paymentId: payment._id } });
  await db.collection('policyacceptances').updateOne({ ...filter, userId: booking.userId }, {
    $setOnInsert: { policySnapshot: { cancellationPolicy: booking.cancellationPolicy }, acceptedAt: now },
  }, { upsert: true });
  console.log(booking.bookingReference + ' verified in Stripe test mode');
}

async function main() {
  const args = process.argv.slice(2);
  const shouldReset = args.includes('--reset');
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
  const hotelsCol = db.collection('hotels');
  const roomsCol = db.collection('rooms');
  const availCol = db.collection('roomavailabilities');
  const bookingsCol = db.collection('bookings');
  const reviewsCol = db.collection('reviews');

  const now = new Date();
  const passwordHash = await bcrypt.hash(EVAL_PASSWORD, 12);

  // 1. Ensure U1, U2, U5, U6, U7 exist and upsert M3 & M4 hotel moderators
  const u1 = await usersCol.findOne({ email: 'nour.eldin@travelbooking.com' });
  const u2 = await usersCol.findOne({ email: 'salma.mansour@travelbooking.com' });
  const u5 = await usersCol.findOne({ email: 'mariam.tarek@travelbooking.com' });
  const u6 = await usersCol.findOne({ email: 'karim.adel@travelbooking.com' });
  const u7 = await usersCol.findOne({ email: 'layla.hassan@travelbooking.com' });

  if (!u1 || !u2 || !u5 || !u6 || !u7) {
    throw new Error(
      'Core travelers (U1/U2/U5/U6/U7) not found. Run `node scripts/seed-eval-flights.mjs` first.',
    );
  }

  const m3 = await usersCol.findOneAndUpdate(
    { email: 'moderator.h1@travelbooking.com' },
    {
      $set: {
        name: 'Nile Heritage Moderator',
        email: 'moderator.h1@travelbooking.com',
        password: passwordHash,
        role: 'HOTEL_MODERATOR',
        termsAccepted: true,
        termsAcceptedAt: now,
        preferredCurrency: 'EGP',
        failedLoginAttempts: 0,
        lockUntil: null,
        isSuspended: false,
        isDeactivated: false,
        mustChangePassword: false,
        emailVerified: true,
        updatedAt: now,
      },
      $setOnInsert: { createdAt: now },
    },
    { upsert: true, returnDocument: 'after' },
  );

  const m4 = await usersCol.findOneAndUpdate(
    { email: 'moderator.h2@travelbooking.com' },
    {
      $set: {
        name: 'Zamalek Residence Moderator',
        email: 'moderator.h2@travelbooking.com',
        password: passwordHash,
        role: 'HOTEL_MODERATOR',
        termsAccepted: true,
        termsAcceptedAt: now,
        preferredCurrency: 'EGP',
        failedLoginAttempts: 0,
        lockUntil: null,
        isSuspended: false,
        isDeactivated: false,
        mustChangePassword: false,
        emailVerified: true,
        updatedAt: now,
      },
      $setOnInsert: { createdAt: now },
    },
    { upsert: true, returnDocument: 'after' },
  );

  // 2. Clean previously seeded evaluation hotels if --reset
  const existingHotels = await hotelsCol
    .find({ name: { $in: SEED_HOTEL_NAMES } })
    .toArray();
  const existingHotelIds = existingHotels.map((h) => h._id);
  if (shouldReset && existingHotelIds.length) {
    const oldBookings = await bookingsCol
      .find({ hotelId: { $in: existingHotelIds } })
      .project({ _id: 1 })
      .toArray();
    const oldBookingIds = oldBookings.map((b) => b._id);
    if (oldBookingIds.length) {
      await db.collection('payments').deleteMany({
        bookingType: 'hotel',
        bookingId: { $in: oldBookingIds },
      });
      await db.collection('refunds').deleteMany({
        bookingType: 'hotel',
        bookingId: { $in: oldBookingIds },
      });
      await db.collection('policyacceptances').deleteMany({
        bookingType: 'hotel',
        bookingId: { $in: oldBookingIds },
      });
    }
    await availCol.deleteMany({ hotelId: { $in: existingHotelIds } });
    await bookingsCol.deleteMany({ hotelId: { $in: existingHotelIds } });
    await reviewsCol.deleteMany({ hotelId: { $in: existingHotelIds } });
    await roomsCol.deleteMany({ hotelId: { $in: existingHotelIds } });
    await hotelsCol.deleteMany({ _id: { $in: existingHotelIds } });
  }

  const h1Tiers = [
    { daysBefore: 7, hoursBefore: 168, refundPercentage: 100 },
    { daysBefore: 3, hoursBefore: 72, refundPercentage: 50 },
    { daysBefore: 1, hoursBefore: 24, refundPercentage: 20 },
  ];

  // 3. Upsert H1, H2, H4
  const h1 = await hotelsCol.findOneAndUpdate(
    { name: 'Nile Heritage Grand Hotel' },
    {
      $set: {
        name: 'Nile Heritage Grand Hotel',
        description:
          'Landmark waterfront sanctuary along the Nile Corniche in central Cairo with panoramic river suites, rooftop pool, full-service spa, and direct access to Giza and downtown.',
        city: 'Cairo',
        cityId: 'cairo',
        country: 'Egypt',
        address: '1122 Corniche El Nil, Garden City, Cairo',
        starRating: 5,
        amenities: ['Wi-Fi', 'Outdoor Pool', 'Spa', 'Breakfast Included', 'Airport Shuttle', 'Fitness Center'],
        images: [
          'https://images.unsplash.com/photo-1621293954908-907159247fc8?auto=format&fit=crop&w=1200&q=80',
          'https://images.unsplash.com/photo-1719601398909-9da7a2dc5d20?auto=format&fit=crop&w=1200&q=80',
          'https://images.unsplash.com/photo-1679058616742-4ef31525c01c?auto=format&fit=crop&w=1200&q=80',
        ],
        checkInTime: '14:00',
        checkOutTime: '12:00',
        policies: {
          cancellationTiers: h1Tiers,
          freeCancellationHours: 168,
          refundPercentage: 100,
        },
        moderatorId: m3._id,
        isActive: true,
        updatedAt: now,
      },
      $setOnInsert: { createdAt: now },
    },
    { upsert: true, returnDocument: 'after' },
  );

  const h2 = await hotelsCol.findOneAndUpdate(
    { name: 'Zamalek Boutique Residence' },
    {
      $set: {
        name: 'Zamalek Boutique Residence',
        description:
          'Quiet architectural residence on Gezira Island offering sunlit suites, artisan coffee lounge, and walkable access to Cairo galleries and dining.',
        city: 'Cairo',
        cityId: 'cairo',
        country: 'Egypt',
        address: '18 Hassan Sabry St, Zamalek, Cairo',
        starRating: 4,
        amenities: ['Wi-Fi', 'Terrace Lounge', 'Concierge', 'Air Conditioning'],
        images: [
          'https://images.unsplash.com/photo-1761971976519-7e27a35c9c49?auto=format&fit=crop&w=1200&q=80',
          'https://images.unsplash.com/photo-1768144092684-c1a5dd6c7aad?auto=format&fit=crop&w=1200&q=80',
          'https://images.unsplash.com/photo-1782890790046-2aefb0b503cb?auto=format&fit=crop&w=1200&q=80',
        ],
        checkInTime: '14:00',
        checkOutTime: '12:00',
        policies: {
          cancellationTiers: h1Tiers,
          freeCancellationHours: 168,
          refundPercentage: 100,
        },
        moderatorId: m4._id,
        isActive: true,
        updatedAt: now,
      },
      $setOnInsert: { createdAt: now },
    },
    { upsert: true, returnDocument: 'after' },
  );

  const h4 = await hotelsCol.findOneAndUpdate(
    { name: 'Karnak Riverside Sanctuary' },
    {
      $set: {
        name: 'Karnak Riverside Sanctuary',
        description:
          'Tranquil Nile-bank retreat in Luxor overlooking the West Bank hills, featuring shaded courtyard gardens and private felucca departures.',
        city: 'Luxor',
        cityId: 'luxor',
        country: 'Egypt',
        address: 'Khaled Ibn El Walid St, East Bank, Luxor',
        starRating: 5,
        amenities: ['Wi-Fi', 'Nile View Pool', 'Garden Courtyard', 'Private Dock'],
        images: [
          'https://images.unsplash.com/photo-1664947333254-afb25ccd98d8?auto=format&fit=crop&w=1200&q=80',
          'https://images.unsplash.com/photo-1679522708482-2eeaaf6e98b4?auto=format&fit=crop&w=1200&q=80',
          'https://images.unsplash.com/photo-1679685301558-503443bc0c0f?auto=format&fit=crop&w=1200&q=80',
        ],
        checkInTime: '14:00',
        checkOutTime: '12:00',
        policies: {
          cancellationTiers: h1Tiers,
          freeCancellationHours: 168,
          refundPercentage: 100,
        },
        moderatorId: null,
        isActive: true,
        updatedAt: now,
      },
      $setOnInsert: { createdAt: now },
    },
    { upsert: true, returnDocument: 'after' },
  );

  await usersCol.updateOne({ _id: m3._id }, { $set: { hotelId: h1._id } });
  await usersCol.updateOne({ _id: m4._id }, { $set: { hotelId: h2._id } });

  // 4. Upsert Rooms R1..R8 (H1), 2 rooms on H2, 2 rooms on H4
  const roomSpecs = [
    { key: 'R1', hotelId: h1._id, roomNumber: '101', type: 'Deluxe Nile Room', pricePerNight: 1000, maxOccupancy: 2, description: 'King bed with Nile view balcony and rainfall shower.', images: ['https://images.unsplash.com/photo-1618773928121-c32242e63f39?auto=format&fit=crop&w=900&q=80'] },
    { key: 'R2', hotelId: h1._id, roomNumber: '102', type: 'Executive Balcony Suite', pricePerNight: 1500, maxOccupancy: 2, description: 'Separate lounge, river-facing balcony, and breakfast included.', images: ['https://images.unsplash.com/photo-1578683010236-d716f9a3f461?auto=format&fit=crop&w=900&q=80'] },
    { key: 'R3', hotelId: h1._id, roomNumber: '103', type: 'Garden View King', pricePerNight: 1200, maxOccupancy: 2, description: 'Overlooks the palm courtyard with quiet soundproofing.', images: ['https://images.unsplash.com/photo-1611892440504-42a792e24d32?auto=format&fit=crop&w=900&q=80'] },
    { key: 'R4', hotelId: h1._id, roomNumber: '104', type: 'Superior City Room', pricePerNight: 1100, maxOccupancy: 2, description: 'Spacious double room with workspace and city skyline view.', images: ['https://images.unsplash.com/photo-1629140727571-9b5c6f6267b4?auto=format&fit=crop&w=900&q=80'] },
    { key: 'R5', hotelId: h1._id, roomNumber: '105', type: 'Terrace Double', pricePerNight: 1300, maxOccupancy: 2, description: 'Private terrace room (scheduled maintenance D+5 to D+8).', images: ['https://images.unsplash.com/photo-1590381105924-c72589b9ef3f?auto=format&fit=crop&w=900&q=80'] },
    { key: 'R6', hotelId: h1._id, roomNumber: '106', type: 'Panoramic Suite', pricePerNight: 2000, maxOccupancy: 2, description: 'Corner suite with floor-to-ceiling Nile views.', images: ['https://images.unsplash.com/photo-1562438668-bcf0ca6578f0?auto=format&fit=crop&w=900&q=80'] },
    { key: 'R7', hotelId: h1._id, roomNumber: '107', type: 'Royal Corner Suite', pricePerNight: 2000, maxOccupancy: 2, description: 'Expansive suite with dining area and private check-in.', images: ['https://images.unsplash.com/photo-1781572725438-ac8c41476752?auto=format&fit=crop&w=900&q=80'] },
    { key: 'R8', hotelId: h1._id, roomNumber: '108', type: 'Classic Courtyard Room', pricePerNight: 900, maxOccupancy: 2, description: 'Refined classic room with courtyard terrace.', images: ['https://images.unsplash.com/photo-1630587148265-761cbd139043?auto=format&fit=crop&w=900&q=80'] },
    { key: 'H2R1', hotelId: h2._id, roomNumber: '201', type: 'Zamalek Studio King', pricePerNight: 800, maxOccupancy: 2, description: 'Bright minimalist studio overlooking Zamalek trees.', images: ['https://images.unsplash.com/photo-1731336250970-dc942b5e0746?auto=format&fit=crop&w=900&q=80'] },
    { key: 'H2R2', hotelId: h2._id, roomNumber: '202', type: 'Island Terrace Room', pricePerNight: 800, maxOccupancy: 2, description: 'Quiet double room with sunlit balcony.', images: ['https://images.unsplash.com/photo-1742039953129-e4edcc82d319?auto=format&fit=crop&w=900&q=80'] },
    { key: 'H4R1', hotelId: h4._id, roomNumber: '301', type: 'Nile Bank Pavilion', pricePerNight: 1150, maxOccupancy: 2, description: 'Direct view of the Nile and Theban hills at sunset.', images: ['https://images.unsplash.com/photo-1685592437742-3b56edb46b15?auto=format&fit=crop&w=900&q=80'] },
    { key: 'H4R2', hotelId: h4._id, roomNumber: '302', type: 'Temple View Suite', pricePerNight: 1800, maxOccupancy: 2, description: 'Generous suite with private veranda and garden access.', images: ['https://images.unsplash.com/photo-1731336478850-6bce7235e320?auto=format&fit=crop&w=900&q=80'] },
  ];

  const roomDocs = {};
  for (const r of roomSpecs) {
    const doc = await roomsCol.findOneAndUpdate(
      { hotelId: r.hotelId, roomNumber: r.roomNumber },
      {
        $set: {
          hotelId: r.hotelId,
          roomNumber: r.roomNumber,
          name: `Room ${r.roomNumber} — ${r.type}`,
          type: r.type,
          roomType: r.type,
          description: r.description,
          pricePerNight: r.pricePerNight,
          maxOccupancy: r.maxOccupancy,
          capacity: r.maxOccupancy,
          images: r.images,
          isAvailable: true,
          updatedAt: now,
        },
        $setOnInsert: { createdAt: now },
      },
      { upsert: true, returnDocument: 'after' },
    );
    roomDocs[r.key] = doc;
  }

  // 5. Seed RoomAvailability for D+1 to D+30 (with R5 blocked D+5..D+8)
  const availOps = [];
  for (const [key, room] of Object.entries(roomDocs)) {
    for (let offset = 1; offset <= 30; offset += 1) {
      const date = addDaysDate(evalDate, offset);
      const isBlocked = key === 'R5' && offset >= 5 && offset <= 8;
      availOps.push({
        updateOne: {
          filter: { hotelId: room.hotelId, roomId: room._id, date },
          update: {
            $set: {
              hotelId: room.hotelId,
              roomId: room._id,
              date,
              availableCount: isBlocked ? 0 : 1,
              price: room.pricePerNight,
              isBlocked,
              updatedAt: now,
            },
            $setOnInsert: { createdAt: now },
          },
          upsert: true,
        },
      });
    }
  }
  await availCol.bulkWrite(availOps);

  // 6. Seed Hotel Bookings HB1..HB6 (canonical GEN-11 uppercase statuses + ObjectId userId)
  const bookingSpecs = [
    { key: 'HB1', userId: u1._id, hotelId: h1._id, roomId: roomDocs.R7._id, checkInDate: addDaysDate(evalDate, -8), checkOutDate: addDaysDate(evalDate, -6), status: 'COMPLETED' },
    { key: 'HB2', userId: u1._id, hotelId: h1._id, roomId: roomDocs.R1._id, checkInDate: addDaysDate(evalDate, 20), checkOutDate: addDaysDate(evalDate, 22), status: 'CONFIRMED' },
    { key: 'HB3', userId: u2._id, hotelId: h1._id, roomId: roomDocs.R2._id, checkInDate: addDaysDate(evalDate, 10), checkOutDate: addDaysDate(evalDate, 12), status: 'EXPIRED', holdExpiresAt: new Date(now.getTime() - 20 * 60 * 1000) },
    { key: 'HB4', userId: u2._id, hotelId: h1._id, roomId: roomDocs.R8._id, checkInDate: addDaysDate(evalDate, 5), checkOutDate: addDaysDate(evalDate, 6), status: 'CONFIRMED' },
    { key: 'HB5', userId: u2._id, hotelId: h1._id, roomId: roomDocs.R4._id, checkInDate: addDaysDate(evalDate, 6), checkOutDate: addDaysDate(evalDate, 7), status: 'CONFIRMED' },
    { key: 'HB6', userId: u1._id, hotelId: h1._id, roomId: roomDocs.R3._id, checkInDate: addDaysDate(evalDate, 14), checkOutDate: addDaysDate(evalDate, 15), status: 'CANCELLED' },
  ];

  for (const b of bookingSpecs) {
    const room = Object.values(roomDocs).find(r => r._id.equals(b.roomId));
    const totalPrice = room.pricePerNight * ((b.checkOutDate - b.checkInDate) / 86400000);
    const reference = 'BK-' + evalDate.replaceAll('-', '') + '-' + b.key;
    const previous = await bookingsCol.findOne({ bookingReference: reference });
    if (b.status === 'CONFIRMED' && previous?.status.toUpperCase() === 'CANCELLED') {
      console.warn(b.key + ' was already cancelled. Preserving its refund history.');
      continue;
    }
    const booking = await bookingsCol.findOneAndUpdate(
      b.status === 'EXPIRED'
        ? { userId: b.userId, roomId: b.roomId, checkInDate: b.checkInDate, status: 'EXPIRED' }
        : { bookingReference: reference },
      {
        $set: {
          userId: b.userId,
          hotelId: b.hotelId,
          roomId: b.roomId,
          checkInDate: b.checkInDate,
          checkOutDate: b.checkOutDate,
          status: b.status,
          rooms: [{ roomId: b.roomId, roomNumber: room.roomNumber, pricePerNight: room.pricePerNight,
            adults: 1, children: 0, childAges: [], totalPrice }],
          guests: 1, totalPrice, currency: 'EGP',
          cancellationPolicy: h1Tiers.map(t => ({ hoursBefore: t.hoursBefore, refundPercent: t.refundPercentage })),
          ...(b.holdExpiresAt ? { holdExpiresAt: b.holdExpiresAt } : {}),
          ...(b.status !== 'EXPIRED' && { bookingReference: reference }),
          updatedAt: now,
        },
        $setOnInsert: { createdAt: now },
      },
      { upsert: true, returnDocument: 'after' },
    );
    if (stripe && (b.status === 'CONFIRMED' || b.status === 'COMPLETED')) {
      await seedHotelPayment(db, stripe, booking, now);
    }
  }

  // Reconcile actual reservations, including holds and non-fixture bookings.
  for await (const booking of bookingsCol.find({
    hotelId: { $in: [h1, h2, h4].flatMap(h => [h._id, String(h._id)]) },
    $or: [
      { status: { $in: ['confirmed', 'CONFIRMED'] } },
      { status: 'PENDING_PAYMENT', holdExpiresAt: { $gt: now } },
    ],
  })) {
    await availCol.updateMany({
      roomId: { $in: [booking.roomId, ...(booking.rooms || []).map(r => r.roomId)]
        .filter(id => mongoose.isObjectIdOrHexString(id))
        .map(id => new mongoose.Types.ObjectId(id)) },
      date: { $gte: booking.checkInDate, $lt: booking.checkOutDate },
    }, { $set: { availableCount: 0 } });
  }

  // 7. Seed RV1: 11 reviews on H1 (including U5) with varied dates & realistic feedback
  const reviewSpecs = [
    { userId: u5._id, rating: 5, daysAgo: 3, comment: 'Impeccable Nile views from the balcony and genuinely warm hospitality throughout our stay.' },
    { userId: u2._id, rating: 5, daysAgo: 5, comment: 'Spotless rooms, fast check-in, and one of the best breakfast spreads in Cairo.' },
    { userId: u6._id, rating: 4, daysAgo: 8, comment: 'Great central Garden City location and quiet rooms despite being near the Corniche.' },
    { userId: u7._id, rating: 5, daysAgo: 11, comment: 'The rooftop pool at sunset is unforgettable. Seamless airport shuttle service too.' },
    { userId: u1._id, rating: 4, daysAgo: 15, comment: 'Comfortable beds and attentive concierge staff who arranged our museum tickets.' },
    { userId: u2._id, rating: 5, daysAgo: 19, comment: 'Returned for a second business trip and the consistency in service was remarkable.' },
    { userId: u6._id, rating: 4, daysAgo: 23, comment: 'Very spacious suite with reliable high-speed Wi-Fi for remote work.' },
    { userId: u7._id, rating: 5, daysAgo: 28, comment: 'Calm atmosphere, refined interiors, and super smooth check-out process.' },
    { userId: u5._id, rating: 4, daysAgo: 33, comment: 'Lovely spa facilities and peaceful courtyard terrace for morning coffee.' },
    { userId: u2._id, rating: 5, daysAgo: 39, comment: 'Exceeded expectations in every detail—highly recommend the Nile-facing suites.' },
    { userId: u6._id, rating: 5, daysAgo: 45, comment: 'Classic Cairo elegance with modern comfort. Would gladly stay here again.' },
  ];

  for (const r of reviewSpecs) {
    const createdAt = new Date(Date.now() - r.daysAgo * 24 * 3600 * 1000);
    await reviewsCol.updateOne(
      { hotelId: h1._id, userId: r.userId, comment: r.comment },
      { $setOnInsert: { rating: r.rating, createdAt, updatedAt: createdAt } },
      { upsert: true },
    );
  }

  const [stats] = await reviewsCol.aggregate([
    { $match: { hotelId: { $in: [h1._id, String(h1._id)] }, isHidden: { $ne: true } } },
    { $group: { _id: null, averageRating: { $avg: '$rating' }, reviewCount: { $sum: 1 } } },
  ]).toArray();
  const avgRating = Number((stats?.averageRating ?? 0).toFixed(1));
  await hotelsCol.updateOne(
    { _id: h1._id },
    { $set: { averageRating: avgRating, reviewCount: stats?.reviewCount ?? 0 } },
  );

  console.log(
    'HOTELS_SEED_SUCCESS:',
    JSON.stringify(
      {
        evalDate,
        hotelsSeeded: 3,
        roomsSeeded: Object.keys(roomDocs).length,
        availabilityDaysSeeded: availOps.length,
        bookingsSeeded: bookingSpecs.length,
        h1ReviewsSeeded: reviewSpecs.length,
        h1AverageRating: avgRating,
        moderators: [
          { id: 'M3', email: 'moderator.h1@travelbooking.com', hotel: h1.name },
          { id: 'M4', email: 'moderator.h2@travelbooking.com', hotel: h2.name },
        ],
      },
      null,
      2,
    ),
  );

  await mongoose.disconnect();
}

main().catch((err) => {
  console.error('HOTELS_SEED_ERROR:', err);
  process.exit(1);
});

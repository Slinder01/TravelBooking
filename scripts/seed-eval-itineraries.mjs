#!/usr/bin/env node
/**
 * Evaluation Itineraries Seed & Reset Script (I1-I7 + I3c)
 * Aligned with `our_docs/Context_Resources/project-essentials/1 - Evaluation Seeding Data.xlsx`.
 *
 * Usage:
 *   node scripts/seed-eval-itineraries.mjs                     # Seed for today (Africa/Cairo)
 *   node scripts/seed-eval-itineraries.mjs --date=2026-12-12   # Seed relative to evaluation date D
 *   node scripts/seed-eval-itineraries.mjs --reset             # Wipe & re-seed evaluation itineraries
 */

import { seedEnvironment } from './seed-environment.mjs';
import mongoose from 'mongoose';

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

const SEED_TITLES = [
  'Cairo & Luxor Heritage Escape',
  'Nile Explorer: Five Days Across Egypt',
  'Grand 60-Day Mediterranean & Nile Circuit',
  'Grand 60-Day Mediterranean & Nile Circuit (Copy)',
  'Cairo Weekend Budget Plan',
  'Cairo Mixed-Currency Discovery',
  'Luxor Riverside Retreat',
  'Alexandria & Cairo Coastal Loop',
];

async function main() {
  const args = process.argv.slice(2);
  const shouldReset = args.includes('--reset');
  const dateArg = args.find((a) => a.startsWith('--date='));
  const evalDate = dateArg ? dateArg.split('=')[1] : getCairoTodayDate();

  if (!/^\d{4}-\d{2}-\d{2}$/.test(evalDate)) {
    throw new Error(`Invalid --date format '${evalDate}'. Expected YYYY-MM-DD.`);
  }

  const { uri } = seedEnvironment();
  await mongoose.connect(uri);
  const db = mongoose.connection.db;

  const usersCol = db.collection('users');
  const itinerariesCol = db.collection('itineraries');

  const u1 = await usersCol.findOne({ email: 'nour.eldin@travelbooking.com' });
  const u2 = await usersCol.findOne({ email: 'salma.mansour@travelbooking.com' });
  const u5 = await usersCol.findOne({ email: 'mariam.tarek@travelbooking.com' });

  if (!u1 || !u2 || !u5) {
    throw new Error('Core travelers U1/U2/U5 not found. Run seed-eval-flights.mjs first.');
  }

  if (shouldReset) {
    await itinerariesCol.deleteMany({ title: { $in: SEED_TITLES } });
  }

  const now = new Date();
  const oid = () => new mongoose.Types.ObjectId();

  // Dedicated unique verified Unsplash photos per itinerary activity (zero reuse across platform)
  const ITIN_PHOTOS = {
    i1Giza: 'https://images.unsplash.com/photo-1568322445389-f64ac2515020?auto=format&fit=crop&w=1200&q=80',
    i1HistoricCairo: 'https://images.unsplash.com/photo-1774425329075-1785ac82550c?auto=format&fit=crop&w=1200&q=80',
    i1Karnak: 'https://images.unsplash.com/photo-1584719763904-2799b453ba8d?auto=format&fit=crop&w=1200&q=80',
    i2NileBoat: 'https://images.unsplash.com/photo-1626692880062-35c360fb6afc?auto=format&fit=crop&w=1200&q=80',
    i2CairoPanorama: 'https://images.unsplash.com/photo-1764686622931-eafb6bf8997d?auto=format&fit=crop&w=1200&q=80',
    i2LuxorColumns: 'https://images.unsplash.com/photo-1689876405589-666038511bf9?auto=format&fit=crop&w=1200&q=80',
    i2SanctuaryPool: 'https://images.unsplash.com/photo-1663192365267-bc14704f5855?auto=format&fit=crop&w=1200&q=80',
    i3NileFerries: 'https://images.unsplash.com/photo-1561778498-2d8ef2ade19e?auto=format&fit=crop&w=1200&q=80',
    i6LuxorOasis: 'https://images.unsplash.com/photo-1753488819968-756a12153bae?auto=format&fit=crop&w=1200&q=80',
    i7CoastalArchitecture: 'https://images.unsplash.com/photo-1623674587543-9c7564de99d1?auto=format&fit=crop&w=1200&q=80',
  };

  // I1: U1, Private, Egypt, start D+5, 4 days: Cairo, Cairo, Luxor, Luxor
  const i1Doc = {
    ownerId: u1._id,
    title: 'Cairo & Luxor Heritage Escape',
    country: 'Egypt',
    startDate: addDaysDate(evalDate, 5),
    visibility: 'private',
    isHidden: false,
    ownerDeactivated: false,
    days: [
      {
        _id: oid(),
        dayNumber: 1,
        date: addDaysDate(evalDate, 5),
        city: 'cairo',
        activities: [
          {
            _id: oid(),
            title: 'Giza Pyramids and Sphinx',
            description: 'Morning visit to the Giza plateau and Great Sphinx.',
            startTime: '09:00',
            location: 'Giza Plateau, Cairo',
            images: [{ _id: oid(), url: ITIN_PHOTOS.i1Giza, filename: 'giza-cairo.jpg' }],
          },
        ],
        budgets: [{ _id: oid(), category: 'activities', amount: 600, currency: 'EGP', note: 'Plateau tickets' }],
      },
      {
        _id: oid(),
        dayNumber: 2,
        date: addDaysDate(evalDate, 6),
        city: 'cairo',
        activities: [
          {
            _id: oid(),
            title: 'Historic Cairo & Khan el-Khalili',
            description: 'Afternoon walk through El-Moez Street and artisan souks.',
            startTime: '14:00',
            location: 'Islamic Cairo',
            images: [{ _id: oid(), url: ITIN_PHOTOS.i1HistoricCairo, filename: 'historic-cairo.jpg' }],
          },
        ],
        budgets: [{ _id: oid(), category: 'food', amount: 450, currency: 'EGP', note: 'Traditional dinner' }],
      },
      {
        _id: oid(),
        dayNumber: 3,
        date: addDaysDate(evalDate, 7),
        city: 'luxor',
        activities: [
          {
            _id: oid(),
            title: 'Karnak Temple Complex',
            description: 'Explore the Great Hypostyle Hall and Sacred Lake.',
            startTime: '10:00',
            location: 'East Bank, Luxor',
            images: [{ _id: oid(), url: ITIN_PHOTOS.i1Karnak, filename: 'luxor-eastbank.jpg' }],
          },
        ],
        budgets: [{ _id: oid(), category: 'accommodation', amount: 1150, currency: 'EGP', note: 'Riverside hotel' }],
      },
      {
        _id: oid(),
        dayNumber: 4,
        date: addDaysDate(evalDate, 8),
        city: 'luxor',
        activities: [
          {
            _id: oid(),
            title: 'Sunset Felucca on the Nile',
            description: 'Golden-hour sail along the West Bank.',
            startTime: '16:30',
            location: 'Luxor Corniche',
            images: [],
          },
        ],
        budgets: [{ _id: oid(), category: 'local_transport', amount: 250, currency: 'EGP', note: 'Felucca charter' }],
      },
    ],
    transportCosts: [
      { _id: oid(), fromCity: 'cairo', toCity: 'luxor', mode: 'flight', amount: 1000, currency: 'EGP' },
    ],
    updatedAt: now,
  };

  // I2: U1, Public, title contains "Nile", Egypt, 5 days, images + budget + transport
  const i2Doc = {
    ownerId: u1._id,
    title: 'Nile Explorer: Five Days Across Egypt',
    country: 'Egypt',
    startDate: addDaysDate(evalDate, 10),
    visibility: 'public',
    isHidden: false,
    ownerDeactivated: false,
    days: [
      {
        _id: oid(),
        dayNumber: 1,
        date: addDaysDate(evalDate, 10),
        city: 'Cairo',
        activities: [
          {
            _id: oid(),
            title: 'Nile Corniche & Cairo Tower Sunset',
            description: 'Panoramic sunset over Zamalek and the Nile bridges.',
            startTime: '17:00',
            location: 'Gezira Island, Cairo',
            images: [{ _id: oid(), url: ITIN_PHOTOS.i2NileBoat, filename: 'nile-sunset.jpg' }],
          },
        ],
        budgets: [{ _id: oid(), category: 'accommodation', amount: 1500, currency: 'EGP', note: 'Nile view suite' }],
      },
      {
        _id: oid(),
        dayNumber: 2,
        date: addDaysDate(evalDate, 11),
        city: 'Cairo',
        activities: [
          {
            _id: oid(),
            title: 'Egyptian Museum & Zamalek Galleries',
            description: 'Morning curated tour followed by riverside lunch.',
            startTime: '10:00',
            location: 'Tahrir & Zamalek',
            images: [{ _id: oid(), url: ITIN_PHOTOS.i2CairoPanorama, filename: 'cairo-skyline.jpg' }],
          },
        ],
        budgets: [{ _id: oid(), category: 'food', amount: 650, currency: 'EGP', note: 'Lunch and coffee' }],
      },
      {
        _id: oid(),
        dayNumber: 3,
        date: addDaysDate(evalDate, 12),
        city: 'Luxor',
        activities: [
          {
            _id: oid(),
            title: 'Luxor Temple Evening Walk',
            description: 'Illuminated colonnade along the Nile avenue.',
            startTime: '18:30',
            location: 'East Bank, Luxor',
            images: [{ _id: oid(), url: ITIN_PHOTOS.i2LuxorColumns, filename: 'luxor-sanctuary.jpg' }],
          },
        ],
        budgets: [{ _id: oid(), category: 'activities', amount: 500, currency: 'EGP', note: 'Temple entry' }],
      },
      {
        _id: oid(),
        dayNumber: 4,
        date: addDaysDate(evalDate, 13),
        city: 'Luxor',
        activities: [
          {
            _id: oid(),
            title: 'Valley of the Kings & Hatshepsut Temple',
            description: 'Early West Bank excursion before midday heat.',
            startTime: '07:30',
            location: 'West Bank, Luxor',
            images: [],
          },
        ],
        budgets: [{ _id: oid(), category: 'local_transport', amount: 400, currency: 'EGP', note: 'Private driver' }],
      },
      {
        _id: oid(),
        dayNumber: 5,
        date: addDaysDate(evalDate, 14),
        city: 'Luxor',
        activities: [
          {
            _id: oid(),
            title: 'Morning Pool & Departure',
            description: 'Relaxed breakfast overlooking the Nile before return flight.',
            startTime: '09:30',
            location: 'Karnak Riverside Sanctuary',
            images: [{ _id: oid(), url: ITIN_PHOTOS.i2SanctuaryPool, filename: 'sanctuary-suite.jpg' }],
          },
        ],
        budgets: [{ _id: oid(), category: 'food', amount: 350, currency: 'EGP', note: 'Farewell brunch' }],
      },
    ],
    transportCosts: [
      { _id: oid(), fromCity: 'Cairo', toCity: 'Luxor', mode: 'flight', amount: 1000, currency: 'EGP' },
      { _id: oid(), fromCity: 'Luxor', toCity: 'Cairo', mode: 'flight', amount: 1000, currency: 'EGP' },
    ],
    updatedAt: now,
  };

  // I3: U1 Public itinerary with exactly 60 days grouped into realistic multi-day city legs
  const sixtyDays = Array.from({ length: 60 }, (_, idx) => {
    const city =
      idx < 20 ? 'Cairo' : idx < 35 ? 'Alexandria' : idx < 50 ? 'Luxor' : 'Aswan';
    return {
      _id: oid(),
      dayNumber: idx + 1,
      date: addDaysDate(evalDate, 15 + idx),
      city,
      activities:
        idx === 0
          ? [
              {
                _id: oid(),
                title: 'Opening Day Nile Orientation',
                description: 'Kickoff along the Nile Corniche.',
                startTime: '10:00',
                location: 'Cairo',
                images: [{ _id: oid(), url: ITIN_PHOTOS.i3NileFerries, filename: 'circuit-start.jpg' }],
              },
            ]
          : [],
      budgets: [],
    };
  });

  const i3Doc = {
    ownerId: u1._id,
    title: 'Grand 60-Day Mediterranean & Nile Circuit',
    country: 'Egypt',
    startDate: addDaysDate(evalDate, 15),
    visibility: 'public',
    isHidden: false,
    ownerDeactivated: false,
    days: sixtyDays,
    transportCosts: [],
    updatedAt: now,
  };

  // I4: U1 Private budget itinerary -> exact total 4,500 EGP (500 + 2000 + 300 + 700 + 1000)
  const i4Doc = {
    ownerId: u1._id,
    title: 'Cairo Weekend Budget Plan',
    country: 'Egypt',
    startDate: addDaysDate(evalDate, 6),
    visibility: 'private',
    isHidden: false,
    ownerDeactivated: false,
    days: [
      {
        _id: oid(),
        dayNumber: 1,
        date: addDaysDate(evalDate, 6),
        city: 'Cairo',
        activities: [
          {
            _id: oid(),
            title: 'Grand Egyptian Museum Guided Entry',
            description: 'Curated archaeological tour.',
            startTime: '10:00',
            location: 'Giza, Cairo',
            images: [],
          },
        ],
        budgets: [
          { _id: oid(), category: 'food', amount: 500, currency: 'EGP', note: 'Meals' },
          { _id: oid(), category: 'accommodation', amount: 2000, currency: 'EGP', note: '2 nights stay' },
          { _id: oid(), category: 'local_transport', amount: 300, currency: 'EGP', note: 'City rides' },
          { _id: oid(), category: 'activities', amount: 700, currency: 'EGP', note: 'Museum entry' },
        ],
      },
    ],
    transportCosts: [
      { _id: oid(), fromCity: 'Cairo', toCity: 'Luxor', mode: 'train', amount: 1000, currency: 'EGP' },
    ],
    updatedAt: now,
  };

  // I5: U1 Private mixed-currency itinerary (1,000 EGP food + 50 USD activity)
  const i5Doc = {
    ownerId: u1._id,
    title: 'Cairo Mixed-Currency Discovery',
    country: 'Egypt',
    startDate: addDaysDate(evalDate, 8),
    visibility: 'private',
    isHidden: false,
    ownerDeactivated: false,
    days: [
      {
        _id: oid(),
        dayNumber: 1,
        date: addDaysDate(evalDate, 8),
        city: 'Cairo',
        activities: [
          {
            _id: oid(),
            title: 'Private Nile Dinner Cruise',
            description: 'Evening culinary cruise.',
            startTime: '19:30',
            location: 'Garden City Pier',
            images: [],
          },
        ],
        budgets: [
          { _id: oid(), category: 'food', amount: 1000, currency: 'EGP', note: 'Local dining' },
          { _id: oid(), category: 'activities', amount: 50, currency: 'USD', note: 'International booking fee' },
        ],
      },
    ],
    transportCosts: [],
    updatedAt: now,
  };

  // I6: U5 Public itinerary (hidden after U5 deactivation)
  const i6Doc = {
    ownerId: u5._id,
    title: 'Luxor Riverside Retreat',
    country: 'Egypt',
    startDate: addDaysDate(evalDate, 12),
    visibility: 'public',
    isHidden: false,
    ownerDeactivated: false,
    days: [
      {
        _id: oid(),
        dayNumber: 1,
        date: addDaysDate(evalDate, 12),
        city: 'Luxor',
        activities: [
          {
            _id: oid(),
            title: 'Palm Courtyard Morning & Nile Walk',
            description: 'Slow riverside morning in Luxor.',
            startTime: '09:00',
            location: 'Luxor East Bank',
            images: [{ _id: oid(), url: ITIN_PHOTOS.i6LuxorOasis, filename: 'luxor-retreat.jpg' }],
          },
        ],
        budgets: [{ _id: oid(), category: 'accommodation', amount: 1150, currency: 'EGP', note: 'Boutique stay' }],
      },
    ],
    transportCosts: [],
    updatedAt: now,
  };

  // I7: U2 Public itinerary (for ADM-S04 report REP4)
  const i7Doc = {
    ownerId: u2._id,
    title: 'Alexandria & Cairo Coastal Loop',
    country: 'Egypt',
    startDate: addDaysDate(evalDate, 14),
    visibility: 'public',
    isHidden: false,
    ownerDeactivated: false,
    days: [
      {
        _id: oid(),
        dayNumber: 1,
        date: addDaysDate(evalDate, 14),
        city: 'Cairo',
        activities: [
          {
            _id: oid(),
            title: 'Zamalek Morning Walk & Architecture Tour',
            description: 'Explore Gezira Island heritage buildings.',
            startTime: '10:30',
            location: 'Zamalek, Cairo',
            images: [{ _id: oid(), url: ITIN_PHOTOS.i7CoastalArchitecture, filename: 'cairo-loop.jpg' }],
          },
        ],
        budgets: [{ _id: oid(), category: 'food', amount: 400, currency: 'EGP', note: 'Cafe stops' }],
      },
    ],
    transportCosts: [],
    updatedAt: now,
  };

  const docs = [i1Doc, i2Doc, i3Doc, i4Doc, i5Doc, i6Doc, i7Doc];
  const saved = {};
  for (const doc of docs) {
    const res = await itinerariesCol.findOneAndUpdate(
      { ownerId: { $in: [doc.ownerId, String(doc.ownerId)] }, title: doc.title },
      { $set: doc, $setOnInsert: { createdAt: now } },
      { upsert: true, returnDocument: 'after' },
    );
    saved[doc.title] = res;
  }

  // I3c: U2 clone of I3
  const i3Saved = saved['Grand 60-Day Mediterranean & Nile Circuit'];
  await itinerariesCol.findOneAndUpdate(
    { ownerId: { $in: [u2._id, String(u2._id)] }, title: 'Grand 60-Day Mediterranean & Nile Circuit (Copy)' },
    {
      $set: {
        ownerId: u2._id,
        title: 'Grand 60-Day Mediterranean & Nile Circuit (Copy)',
        country: 'Egypt',
        startDate: addDaysDate(evalDate, 15),
        visibility: 'private',
        isHidden: false,
        ownerDeactivated: false,
        days: sixtyDays.map((d) => ({ ...d, _id: oid() })),
        transportCosts: [],
        clonedFrom: {
          itineraryId: i3Saved._id,
          originalTitle: i3Saved.title,
          authorId: u1._id,
        },
        updatedAt: now,
      },
      $setOnInsert: { createdAt: now },
    },
    { upsert: true },
  );

  // Prime the same daily base used by FxService. Never invent exchange rates.
  const rates = db.collection('fxrates');
  const savedRates = await rates.findOne({ _id: 'USD' });
  if (!savedRates || new Date(savedRates.fetchedAt).toISOString().slice(0, 10) !== new Date().toISOString().slice(0, 10)) {
    try {
      const response = await fetch('https://api.fxratesapi.com/latest?base=USD', { signal: AbortSignal.timeout(8000) });
      const data = await response.json();
      if (!response.ok || !data.success || !data.rates?.EGP) throw new Error('Rates unavailable');
      await rates.updateOne({ _id: 'USD' }, { $set: {
        rates: { ...data.rates, USD: 1 }, fetchedAt: Date.now(),
        rateDate: new Date(data.date ?? Date.now()).toISOString().slice(0, 10),
      } }, { upsert: true });
    } catch {
      console.warn(savedRates ? 'Using cached FX rates.' : 'FX unavailable. Retry before testing currency conversion.');
    }
  }

  const publicCount = await itinerariesCol.countDocuments({
    visibility: 'public',
    isHidden: { $ne: true },
    ownerDeactivated: { $ne: true },
  });
  const totalCount = await itinerariesCol.countDocuments();

  console.log(
    'ITINERARIES_SEED_SUCCESS:',
    JSON.stringify({ evalDate, totalItineraries: totalCount, publicItineraries: publicCount }, null, 2),
  );
  await mongoose.disconnect();
}

main().catch((err) => {
  console.error('ITINERARIES_SEED_ERROR:', err);
  process.exit(1);
});

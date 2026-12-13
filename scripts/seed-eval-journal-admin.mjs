#!/usr/bin/env node
/**
 * Evaluation Journal & Admin Audit Log Seed Script (P1-P15, C1-C3, L1, LOG1)
 * Aligned with `our_docs/Context_Resources/project-essentials/1 - Evaluation Seeding Data.xlsx`.
 *
 * Usage:
 *   node scripts/seed-eval-journal-admin.mjs --reset
 */

import { seedEnvironment } from './seed-environment.mjs';
import mongoose from 'mongoose';

// Dedicated unique verified Unsplash photos per journal post (16 distinct photos, zero reuse)
const POST_PHOTOS = {
  p1CairoCourtyard: 'https://images.unsplash.com/photo-1774425329088-36801b6f09be?auto=format&fit=crop&w=1200&q=80',
  p2NileSailboat: 'https://images.unsplash.com/photo-1719658928410-5d210a7acfd0?auto=format&fit=crop&w=1200&q=80',
  p2NilePalms: 'https://images.unsplash.com/photo-1629229370300-207a44ac54cd?auto=format&fit=crop&w=1200&q=80',
  p3CairoFood: 'https://images.unsplash.com/photo-1779592639268-acee1edc1133?auto=format&fit=crop&w=1200&q=80',
  p4LuxorBalloons: 'https://images.unsplash.com/photo-1738829235767-83963c09647c?auto=format&fit=crop&w=1200&q=80',
  p5SphinxPromenade: 'https://images.unsplash.com/photo-1693654547147-24d94b4ed4ea?auto=format&fit=crop&w=1200&q=80',
  p6LuxorSandstone: 'https://images.unsplash.com/photo-1557640047-75c97a5f1ea4?auto=format&fit=crop&w=1200&q=80',
  p7LuxorMonument: 'https://images.unsplash.com/photo-1710886324980-997f7742f16c?auto=format&fit=crop&w=1200&q=80',
  p8KarnakHall: 'https://images.unsplash.com/photo-1762858341012-3664a9b434c4?auto=format&fit=crop&w=1200&q=80',
  p9FeluccaSail: 'https://images.unsplash.com/photo-1648139209977-61e0e6ed68b9?auto=format&fit=crop&w=1200&q=80',
  p10LuxorStatues: 'https://images.unsplash.com/photo-1603639204058-a3a4120adef5?auto=format&fit=crop&w=1200&q=80',
  p11LuxorValleyRoute: 'https://images.unsplash.com/photo-1648139210454-23c95b91409f?auto=format&fit=crop&w=1200&q=80',
  p12LuxorCafeTable: 'https://images.unsplash.com/photo-1697126248475-a537cc5cce28?auto=format&fit=crop&w=1200&q=80',
  p13MedinetTomb: 'https://images.unsplash.com/photo-1632944398987-494eebe663be?auto=format&fit=crop&w=1200&q=80',
  p14WinterBalloons: 'https://images.unsplash.com/photo-1577971335032-c880d1261f4b?auto=format&fit=crop&w=1200&q=80',
  p15GardenCityHeritage: 'https://images.unsplash.com/photo-1544815521-80841127c00f?auto=format&fit=crop&w=1200&q=80',
};

async function main() {
  const shouldReset = process.argv.includes('--reset');
  const { uri } = seedEnvironment();
  await mongoose.connect(uri);
  const db = mongoose.connection.db;

  const usersCol = db.collection('users');
  const postsCol = db.collection('posts');
  const commentsCol = db.collection('comments');
  const likesCol = db.collection('likes');
  const reportsCol = db.collection('reports');
  const auditCol = db.collection('auditlogs');

  const a1 = await usersCol.findOne({ email: 'admin@travelbooking.com' });
  const u1 = await usersCol.findOne({ email: 'nour.eldin@travelbooking.com' });
  const u2 = await usersCol.findOne({ email: 'salma.mansour@travelbooking.com' });
  const u5 = await usersCol.findOne({ email: 'mariam.tarek@travelbooking.com' });
  const u6 = await usersCol.findOne({ email: 'karim.adel@travelbooking.com' });
  const u7 = await usersCol.findOne({ email: 'layla.hassan@travelbooking.com' });

  if (!a1 || !u1 || !u2 || !u5 || !u6 || !u7) {
    throw new Error('Core users not found. Run seed-eval-flights.mjs first.');
  }

  const oid = () => new mongoose.Types.ObjectId();
  const daysAgo = (n) => new Date(Date.now() - n * 24 * 3600 * 1000);

  const evaluation = 'voya-journal-2026';
  if (shouldReset) {
    for (const collection of [likesCol, commentsCol, postsCol, auditCol, reportsCol]) {
      await collection.deleteMany({ evaluation });
    }
  }

  const authorsPool = [u1, u2, u5, u6, u7];

  const postSpecs = [
    // P1: U1 Draft with 2 tags and 1 image
    {
      key: 'P1',
      author: u1._id,
      title: 'Hidden Courtyards of Historic Cairo (Draft Notes)',
      body: 'Working draft collecting my favorite quiet stone courtyards, morning tea stops, and walking routes between Bab Zuweila and El-Moez Street.',
      tags: ['cairo', 'architecture'],
      images: [{ _id: oid(), url: POST_PHOTOS.p1CairoCourtyard, filename: 'cairo-courtyard.jpg' }],
      status: 'draft',
      publishedAt: null,
      daysOld: 1,
      likeUsers: [],
      comments: [],
    },
    // P2: U1 Published, tags egypt + nile, 2 images, C1 & L1 by U2, C2 by U5
    {
      key: 'P2',
      author: u1._id,
      title: 'Slow Mornings Along the Nile in Cairo',
      body: 'Crossing from Garden City to Zamalek just after sunrise changes how you experience Cairo. The water is glass-still, rowing crews glide past the bridges, and cafes along Gezira Island open their shutters to warm river air.\n\nSpend your first morning walking the Corniche without a schedule before heading south to Upper Egypt.',
      tags: ['egypt', 'nile'],
      images: [
        { _id: oid(), url: POST_PHOTOS.p2NileSailboat, filename: 'nile-cairo-1.jpg' },
        { _id: oid(), url: POST_PHOTOS.p2NilePalms, filename: 'nile-cairo-2.jpg' },
      ],
      status: 'published',
      publishedAt: daysAgo(2),
      daysOld: 2,
      likeUsers: [u2._id], // L1
      comments: [
        { author: u2._id, content: 'Crossing to Zamalek early morning is genuinely the best tip for first-time visitors.', daysOld: 1 }, // C1
        { author: u5._id, content: 'Saved this for my upcoming Cairo weekend—do you recommend any specific coffee spot near the bridge?', daysOld: 1 }, // C2
      ],
    },
    // P3: U2 Published
    {
      key: 'P3',
      author: u2._id,
      title: 'A Culinary Walk Through Zamalek & Downtown Cairo',
      body: 'From crisp morning falafel and freshly pressed sugarcane juice to candlelit rooftop mezzes overlooking the Nile, Cairo rewards travelers who eat on foot.',
      tags: ['cairo', 'food', 'egypt'],
      images: [{ _id: oid(), url: POST_PHOTOS.p3CairoFood, filename: 'zamalek-stay.jpg' }],
      status: 'published',
      publishedAt: daysAgo(4),
      daysOld: 4,
      likeUsers: [u1._id, u6._id],
      comments: [{ author: u1._id, content: 'Loved the downtown coffee recommendations!', daysOld: 3 }],
    },
    // P4-P14: 11 published Luxor posts by different users with distinct scores + P13/P14 tie on score (2) with different dates
    {
      key: 'P4',
      author: u1._id,
      title: 'Luxor at Dawn: Hot Air Balloons Over the West Bank',
      body: 'Lifting off above the Nile Valley at first light reveals the emerald ribbon of farmland meeting golden desert cliffs and the Ramesseum below.',
      tags: ['luxor', 'egypt', 'sunrise'],
      images: [{ _id: oid(), url: POST_PHOTOS.p4LuxorBalloons, filename: 'luxor-dawn.jpg' }],
      status: 'published',
      publishedAt: daysAgo(5),
      daysOld: 5,
      likeUsers: [u1._id, u2._id, u5._id, u6._id, u7._id], // score 8
      comments: [
        { author: u2._id, content: 'Best sunrise in Egypt.', daysOld: 4 },
        { author: u6._id, content: 'Booked my flight to LXR after reading this.', daysOld: 4 },
        { author: u7._id, content: 'How early was the pickup from East Bank?', daysOld: 3 },
      ],
    },
    {
      key: 'P5',
      author: u2._id,
      title: 'Walking the Avenue of Sphinxes in Luxor After Dark',
      body: 'When the midday tour buses depart, Luxor Temple glows warm amber against the night sky. Walking the restored sphinx promenade feels timeless.',
      tags: ['luxor', 'temples'],
      images: [{ _id: oid(), url: POST_PHOTOS.p5SphinxPromenade, filename: 'luxor-evening.jpg' }],
      status: 'published',
      publishedAt: daysAgo(6),
      daysOld: 6,
      likeUsers: [u1._id, u5._id, u6._id, u7._id], // score 7
      comments: [
        { author: u1._id, content: 'Night visits are so much calmer than midday.', daysOld: 5 },
        { author: u5._id, content: 'Great photography tips here.', daysOld: 5 },
        { author: u7._id, content: 'Adding Luxor Temple at dusk to my itinerary.', daysOld: 4 },
      ],
    },
    {
      key: 'P6',
      author: u6._id,
      title: 'Luxor East Bank vs West Bank: Where to Stay',
      body: 'East Bank gives you immediate access to Karnak, Luxor Temple, and riverside dining; West Bank offers peaceful palm gardens and instant sunrise access to the royal tombs.',
      tags: ['luxor', 'hotels'],
      images: [{ _id: oid(), url: POST_PHOTOS.p6LuxorSandstone, filename: 'luxor-banks.jpg' }],
      status: 'published',
      publishedAt: daysAgo(7),
      daysOld: 7,
      likeUsers: [u1._id, u2._id, u5._id, u7._id], // score 6
      comments: [
        { author: u2._id, content: 'Splitting two nights on each bank worked wonders for us.', daysOld: 6 },
        { author: u1._id, content: 'The ferry crossing takes five minutes and costs almost nothing.', daysOld: 6 }, // C3 (MOD1)
      ],
    },
    {
      key: 'P7',
      author: u7._id,
      title: 'Three Unhurried Days in Luxor Without Rushing',
      body: 'Most travelers try to pack Luxor into a single hectic day trip. Giving yourself three full days turns ancient monuments into a genuinely restorative trip.',
      tags: ['luxor', 'slowtravel'],
      images: [{ _id: oid(), url: POST_PHOTOS.p7LuxorMonument, filename: 'luxor-3days.jpg' }],
      status: 'published',
      publishedAt: daysAgo(9),
      daysOld: 9,
      likeUsers: [u1._id, u2._id, u5._id, u6._id], // score 5
      comments: [{ author: u6._id, content: 'Completely agree—three days is the sweet spot.', daysOld: 8 }],
    },
    {
      key: 'P8',
      author: u5._id,
      title: 'Karnak Temple Photography Guide for Luxor Travelers',
      body: 'Arrive at opening bell to catch clean diagonal shafts of light across the 134 sandstone columns of the Great Hypostyle Hall.',
      tags: ['luxor', 'photography'],
      images: [{ _id: oid(), url: POST_PHOTOS.p8KarnakHall, filename: 'luxor-karnak.jpg' }],
      status: 'published',
      publishedAt: daysAgo(11),
      daysOld: 11,
      likeUsers: [u1._id, u2._id, u6._id], // score 4
      comments: [{ author: u7._id, content: 'The 06:30 light inside Karnak is unreal.', daysOld: 10 }],
    },
    {
      key: 'P9',
      author: u1._id,
      title: 'Sailing a Traditional Felucca Around Luxor Islands',
      body: 'No engine noise—just canvas sails catching the warm afternoon breeze past Banana Island and the quiet reeds of the Upper Nile.',
      tags: ['luxor', 'nile'],
      images: [{ _id: oid(), url: POST_PHOTOS.p9FeluccaSail, filename: 'luxor-felucca.jpg' }],
      status: 'published',
      publishedAt: daysAgo(13),
      daysOld: 13,
      likeUsers: [u2._id, u6._id, u7._id], // score 3
      comments: [],
    },
    {
      key: 'P10',
      author: u2._id,
      title: 'Luxor Museums Beyond the Valley of the Kings',
      body: 'Do not skip the Luxor Museum on the Corniche—its curated lighting and quiet galleries rival the largest museums in the world.',
      tags: ['luxor', 'culture'],
      images: [{ _id: oid(), url: POST_PHOTOS.p10LuxorStatues, filename: 'luxor-museum.jpg' }],
      status: 'published',
      publishedAt: daysAgo(15),
      daysOld: 15,
      likeUsers: [u1._id, u5._id, u6._id, u7._id, u2._id], // score 9 (top ranked!)
      comments: [
        { author: u1._id, content: 'Easily the most underrated stop in Luxor.', daysOld: 14 },
        { author: u5._id, content: 'Air-conditioned and peaceful in the afternoon!', daysOld: 14 },
        { author: u6._id, content: 'Thank you for highlighting this gem.', daysOld: 13 },
        { author: u7._id, content: 'Spent two full hours here.', daysOld: 13 },
      ],
    },
    {
      key: 'P11',
      author: u6._id,
      title: 'Overnight Sleeper Train vs Flight from Cairo to Luxor',
      body: 'Comparing the 1h 15m EgyptAir hop against the classic overnight Nile Valley train—timing, baggage comfort, and cost in EGP.',
      tags: ['luxor', 'transport'],
      images: [{ _id: oid(), url: POST_PHOTOS.p11LuxorValleyRoute, filename: 'cairo-luxor-route.jpg' }],
      status: 'published',
      publishedAt: daysAgo(17),
      daysOld: 17,
      likeUsers: [u1._id], // score 1
      comments: [],
    },
    {
      key: 'P12',
      author: u7._id,
      title: 'Quiet Garden Cafes & Tea Terraces in Luxor',
      body: 'Where to unwind with hibiscus tea and Nile breezes after a morning exploring Deir el-Bahari and Medinet Habu.',
      tags: ['luxor', 'food'],
      images: [{ _id: oid(), url: POST_PHOTOS.p12LuxorCafeTable, filename: 'luxor-cafes.jpg' }],
      status: 'published',
      publishedAt: daysAgo(19),
      daysOld: 19,
      likeUsers: [], // score 0
      comments: [],
    },
    // P13 & P14: Same engagement score (2), DIFFERENT publishedAt dates for tie-breaking!
    {
      key: 'P13',
      author: u1._id,
      title: 'Luxor West Bank Cycling Route Through Medinet Habu',
      body: 'Flat shaded country roads connect the Colossi of Memnon, Ramesseum, and Medinet Habu for an effortless half-day bicycle loop.',
      tags: ['luxor', 'cycling'],
      images: [{ _id: oid(), url: POST_PHOTOS.p13MedinetTomb, filename: 'luxor-cycling.jpg' }],
      status: 'published',
      publishedAt: daysAgo(10), // Newer tie-break winner
      daysOld: 10,
      likeUsers: [u2._id, u6._id], // score = 2
      comments: [],
    },
    {
      key: 'P14',
      author: u2._id,
      title: 'Packing Essentials for Winter Travel in Luxor',
      body: 'Crisp desert mornings and warm sunlit afternoons call for breathable linen layers, a light evening jacket, and comfortable walking shoes.',
      tags: ['luxor', 'packing'],
      images: [{ _id: oid(), url: POST_PHOTOS.p14WinterBalloons, filename: 'luxor-packing.jpg' }],
      status: 'published',
      publishedAt: daysAgo(22), // Older tie-break
      daysOld: 22,
      likeUsers: [u1._id], // score = 2 (1 like + 1 comment)
      comments: [{ author: u5._id, content: 'A light scarf for early mornings is a must.', daysOld: 21 }],
    },
    // P15: U5 disposable published post (ACC-S07)
    {
      key: 'P15',
      author: u5._id,
      title: 'Weekend Architectural Notes From Garden City',
      body: 'Curving colonial balconies, shaded bougainvillea lanes, and calm riverside corners just steps from central Cairo.',
      tags: ['cairo', 'design'],
      images: [{ _id: oid(), url: POST_PHOTOS.p15GardenCityHeritage, filename: 'garden-city.jpg' }],
      status: 'published',
      publishedAt: daysAgo(3),
      daysOld: 3,
      likeUsers: [u1._id],
      comments: [],
    },
  ];

  const savedPosts = {};
  let totalComments = 0;
  let totalLikes = 0;

  for (const spec of postSpecs) {
    const createdAt = daysAgo(spec.daysOld);
    const postDoc = await postsCol.findOneAndUpdate(
      { author: spec.author, title: spec.title },
      {
        $set: {
          evaluation,
          author: spec.author,
          title: spec.title,
          body: spec.body,
          tags: spec.tags,
          images: spec.images,
          status: spec.status,
          isHidden: false,
          likeCount: spec.likeUsers.length,
          commentCount: spec.comments.length,
          ...(spec.publishedAt ? { publishedAt: spec.publishedAt } : {}),
          updatedAt: createdAt,
        },
        $setOnInsert: { createdAt },
      },
      { upsert: true, returnDocument: 'after' },
    );
    savedPosts[spec.key] = postDoc;

    for (const uId of spec.likeUsers) {
      await likesCol.updateOne(
        { post: postDoc._id, user: uId },
        { $setOnInsert: { evaluation, post: postDoc._id, user: uId, createdAt } },
        { upsert: true },
      );
      totalLikes += 1;
    }

    for (const c of spec.comments) {
      const cDate = daysAgo(c.daysOld);
      await commentsCol.updateOne({
        post: postDoc._id, author: c.author, content: c.content,
      }, { $set: {
        evaluation,
        post: postDoc._id,
        author: c.author,
        content: c.content,
        isHidden: false,
        createdAt: cDate,
        updatedAt: cDate,
      } }, { upsert: true });
      totalComments += 1;
    }
  }

  const comment = await commentsCol.findOne({ post: savedPosts.P2._id, author: u5._id, evaluation });
  const review = await db.collection('reviews').findOne({ userId: u5._id, comment: /^Impeccable Nile views/ });
  const itinerary = await db.collection('itineraries').findOne({ title: 'Alexandria & Cairo Coastal Loop' });
  const targets = [
    ['post', savedPosts.P5, u1, 'Misleading travel information'],
    ['comment', comment, u2, 'Unrelated comment'],
    ['review', review, u6, 'Inaccurate description'],
    ['itinerary', itinerary, u7, 'Outdated route information'],
  ];
  for (const [type, target, reporter, reason] of targets) {
    if (!target) {
      console.warn('Missing report target. Run the hotel and itinerary seeds first.', type);
      continue;
    }
    await reportsCol.updateOne(
      { type, targetId: target._id, reporterId: reporter._id },
      { $setOnInsert: { reason, evaluation, status: 'open', createdAt: new Date(), updatedAt: new Date() } },
      { upsert: true },
    );
  }

  // LOG1: Seed 4 prior Admin AuditLog entries
  const auditEntries = [
    {
      actorUserId: a1._id,
      action: 'MODERATOR_CREATED',
      targetType: 'User',
      targetId: String(u6._id),
      metadata: { role: 'AIRLINE_MODERATOR', note: 'Assigned airline partner onboarding' },
      createdAt: daysAgo(9),
    },
    {
      actorUserId: a1._id,
      action: 'ACCOUNT_SUSPENDED',
      targetType: 'User',
      targetId: String(authorsPool[2]._id),
      metadata: { reason: 'Routine policy verification check' },
      createdAt: daysAgo(6),
    },
    {
      actorUserId: a1._id,
      action: 'ACCOUNT_REACTIVATED',
      targetType: 'User',
      targetId: String(authorsPool[2]._id),
      metadata: { reason: 'Verification completed' },
      createdAt: daysAgo(5),
    },
    {
      actorUserId: a1._id,
      action: 'PROVIDER_VERIFIED',
      targetType: 'Hotel',
      targetId: String(savedPosts.P2._id),
      metadata: { provider: 'Nile Heritage Grand Hotel' },
      createdAt: daysAgo(2),
    },
  ];
  for (const entry of auditEntries) {
    await auditCol.updateOne({ evaluation, action: entry.action },
      { $set: { ...entry, evaluation } }, { upsert: true });
  }

  console.log(
    'JOURNAL_ADMIN_SEED_SUCCESS:',
    JSON.stringify(
      {
        postsSeeded: Object.keys(savedPosts).length,
        publishedPosts: postSpecs.filter((p) => p.status === 'published').length,
        draftPosts: postSpecs.filter((p) => p.status === 'draft').length,
        commentsSeeded: totalComments,
        likesSeeded: totalLikes,
        auditLogsSeeded: auditEntries.length,
      },
      null,
      2,
    ),
  );
  await mongoose.disconnect();
}

main().catch((err) => {
  console.error('JOURNAL_ADMIN_SEED_ERROR:', err);
  process.exit(1);
});

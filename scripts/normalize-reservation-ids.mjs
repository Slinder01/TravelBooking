// Dry run unless --apply is supplied. Uses an explicitly selected database only.
import mongoose from 'mongoose';

const uri = process.env.MONGO_URI || process.env.MONGODB_URI;
if (!uri) throw new Error('Set MONGO_URI to the database to check.');
const apply = process.argv.includes('--apply');
await mongoose.connect(uri);
try {
  const db = mongoose.connection.db;
  for (const [collection, fields] of [
    ['bookings', ['userId', 'roomId', 'hotelId']],
    ['itineraries', ['ownerId']],
  ]) {
    const rows = db.collection(collection);
    for (const field of fields) {
      const filter = { [field]: { $type: 'string', $regex: /^[0-9a-f]{24}$/i } };
      const matches = await rows.countDocuments(filter);
      console.log(collection, field, matches, apply ? 'converting' : 'would convert');
      if (apply && matches) {
        await rows.updateMany(filter, [{ $set: { [field]: { $toObjectId: '$' + field } } }]);
      }
    }
  }
} finally {
  await mongoose.disconnect();
}

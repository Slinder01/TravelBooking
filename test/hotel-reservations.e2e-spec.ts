import { createConnection, Schema, Types } from 'mongoose';
import { PaymentSchema } from '../src/payments/schemas/payment.schema';
import { RefundSchema } from '../src/payments/schemas/refund.schema';
import { PaymentsService } from '../src/payments/payments.service';
import { RefundsService } from '../src/payments/refunds.service';
import { BookingService } from '../src/bookings/booking.service';
import { BookingSchema } from '../src/hotels/schemas/booking.schema';
import { HotelSchema } from '../src/hotels/schemas/hotel.schema';
import { RoomSchema } from '../src/hotels/schemas/room.schema';
import { RoomAvailabilitySchema } from '../src/hotels/schemas/room-availability.schema';
import { ReviewSchema } from '../src/hotels/schemas/review.schema';

// A loopback replica set is opt-in. Never use the application's MONGODB_URI for these tests.
const port = Number(process.env.TEST_MONGO_PORT);
const local = port > 0 && port <= 65535 && Number.isInteger(port) ? describe : describe.skip;

local('Hotel inventory transactions', () => {
  const db = createConnection();
  const bookings = db.model('Booking', BookingSchema);
  const nights = db.model('RoomAvailability', RoomAvailabilitySchema);
  const hotels = db.model('Hotel', HotelSchema);
  const rooms = db.model('Room', RoomSchema);
  const reviews = db.model('Review', ReviewSchema);
  const service = new BookingService(bookings, nights, reviews, hotels, rooms);
  const hotelId = new Types.ObjectId();
  const user = String(new Types.ObjectId());
  const first = new Types.ObjectId();
  const second = new Types.ObjectId();
  const stay = { hotelId: String(hotelId), checkInDate: '2099-05-01', checkOutDate: '2099-05-03' };
  const request = { ...stay, roomId: String(first), adults: 2 };
  const inventory = () => nights.find({ roomId: first }).then(rows => rows.map(r => r.availableCount));

  beforeAll(async () => {
    await db.openUri('mongodb://127.0.0.1:' + port + '/hotel_test_' + new Types.ObjectId());
    await hotels.collection.insertOne({ _id: hotelId, isActive: true, policies: { cancellationTiers: [] } });
    await rooms.insertMany([first, second].map((_id, index) => ({
      _id, hotelId, roomNumber: String(index + 1), type: 'Double', pricePerNight: 1000, maxOccupancy: 2,
    })));
    await nights.insertMany([first, second].flatMap(roomId => [1, 2].map(day => ({
      hotelId, roomId, date: new Date(Date.UTC(2099, 4, day)), price: 1000, availableCount: 1,
      isBlocked: roomId === second && day === 2,
    }))));
  });

  afterAll(async () => {
    if (db.readyState === 1 && /^hotel_test_[a-f0-9]{24}$/.test(db.name)) await db.dropDatabase();
    await db.close();
  });

  it('rolls back all nights when the last room is blocked', async () => {
    await expect(service.createBooking(user, { ...stay, rooms: [first, second].map(id => ({
      roomId: String(id), adults: 1,
    })) })).rejects.toThrow('unavailable');
    expect(await inventory()).toEqual([1, 1]);
    expect(await bookings.countDocuments()).toBe(0);
  });

  it('never confirms an unpaid reservation and releases an expired hold', async () => {
    await expect(service.createBooking(user, { ...request, adults: 3 })).rejects.toThrow('guests');
    const hold = await service.createBooking(user, request);
    expect(hold).toMatchObject({ status: 'PENDING_PAYMENT', guests: 2, totalPrice: 2000 });
    expect(await inventory()).toEqual([0, 0]);
    await bookings.updateOne({ _id: hold._id }, { holdExpiresAt: new Date(0) });
    await service.sweep();
    expect(await inventory()).toEqual([1, 1]);
    expect((await bookings.findById(hold._id))?.status).toBe('EXPIRED');
  });

  it('recovers an interrupted payment and records only one refund across two cancellations', async () => {
    db.model('User', new Schema({ name: String, email: String }));
    const payments = db.model('Payment', PaymentSchema);
    const refunds = db.model('Refund', RefundSchema);
    await Promise.all([payments.init(), refunds.init()]);
    const hold = await service.createBooking(user, request);
    await bookings.updateOne({ _id: hold._id }, { cancellationPolicy: [{ hoursBefore: 72, refundPercent: 50 }] });
    const matching = await service.listAllBookings({ page: 1, limit: 10, status: 'pending_payment',
      from: '2099-05-01', to: '2099-05-01' });
    expect(matching.total).toBe(1);
    const payment = await payments.create({
      bookingType: 'hotel', bookingId: hold._id, userId: user, status: 'processing',
      stripePaymentIntentId: 'pi_local', amount: 2000, currency: 'EGP',
    });
    await payments.collection.updateOne({ _id: payment._id }, { $set: { updatedAt: new Date(0) } });
    const settlement = new PaymentsService(payments, refunds, null!, db, null!);
    const cancellations = new RefundsService(refunds, payments, settlement, null!, service);
    let issued = 0;
    Object.assign(settlement, { stripe: {
      paymentIntents: { retrieve: async () => ({ status: 'succeeded', amount_received: 200000, currency: 'egp' }) },
      refunds: { create: async () => { issued++; return { id: 're_local', status: 'succeeded' }; } },
    } });
    const cancel = () => cancellations.processCancellation('hotel', String(hold._id),
      { id: user, email: 'local@example.test', role: 'TRAVELER' });
    await expect(cancel()).rejects.toThrow('verified');
    await Promise.all([settlement.reconcilePayments(), settlement.reconcilePayments()]);
    expect((await bookings.findById(hold._id))?.status).toBe('CONFIRMED');
    expect((await payments.findById(payment._id))?.status).toBe('succeeded');
    await expect(service.cancelBooking(String(hold._id), user, async () => {
      throw new Error('refund write failed');
    })).rejects.toThrow('refund write failed');
    expect(await inventory()).toEqual([0, 0]);
    const results = await Promise.allSettled([cancel(), cancel()]);
    expect(results.filter(result => result.status === 'fulfilled')).toHaveLength(1);
    expect(issued).toBe(1);
    expect(await refunds.find({ paymentId: payment._id })).toMatchObject([{ status: 'succeeded', amount: 1000 }]);
    expect(await inventory()).toEqual([1, 1]);
  });

  it('admits one cancellation and one replacement across concurrent requests', async () => {
    const hold = await service.createBooking(user, request);
    await bookings.updateOne({ _id: hold._id }, { status: 'CONFIRMED' });
    const cancel = () => service.cancelBooking(String(hold._id), user);
    const cancelled = await Promise.allSettled([cancel(), cancel()]);
    expect(cancelled.filter(r => r.status === 'fulfilled')).toHaveLength(1);
    expect(await inventory()).toEqual([1, 1]);
    const reserve = () => service.createBooking(String(new Types.ObjectId()), request);
    const results = await Promise.allSettled([reserve(), reserve()]);
    expect(results.filter(r => r.status === 'fulfilled')).toHaveLength(1);
    expect(await inventory()).toEqual([0, 0]);
  });
});

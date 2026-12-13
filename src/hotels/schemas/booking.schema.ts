import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Schema as MongoSchema, Types } from 'mongoose';

@Schema({ timestamps: true })
export class Booking extends Document {
  @Prop({ type: MongoSchema.Types.ObjectId, ref: 'User', required: true })
  userId: Types.ObjectId;

  @Prop({ type: MongoSchema.Types.ObjectId, ref: 'Hotel', required: true })
  hotelId: Types.ObjectId;

  @Prop({ type: MongoSchema.Types.ObjectId, ref: 'Room', required: true })
  roomId: Types.ObjectId;

  @Prop({ required: true })
  checkInDate: Date;

  @Prop({ required: true })
  checkOutDate: Date;

  @Prop({ type: [{
    _id: false, roomId: { type: MongoSchema.Types.ObjectId, ref: 'Room', required: true },
    roomNumber: String, adults: Number, children: Number, childAges: [Number],
    pricePerNight: Number, totalPrice: Number,
  }], default: undefined })
  rooms?: Array<{
    roomId: Types.ObjectId; roomNumber: string; adults: number; children: number;
    childAges: number[]; pricePerNight: number; totalPrice: number;
  }>;

  @Prop({ type: MongoSchema.Types.ObjectId, ref: 'Payment' })
  paymentId?: Types.ObjectId;

  @Prop() totalPrice?: number;
  @Prop() currency?: string;
  @Prop() guests?: number;
  @Prop() holdExpiresAt?: Date;
  @Prop({ unique: true, sparse: true }) bookingReference?: string;
  @Prop({ type: [{ _id: false, hoursBefore: Number, refundPercent: Number }] })
  cancellationPolicy: { hoursBefore: number; refundPercent: number }[];

  @Prop({ required: true, default: 'PENDING_PAYMENT' })
  status: string;
}

export const BookingSchema = SchemaFactory.createForClass(Booking);
BookingSchema.index({ status: 1, holdExpiresAt: 1 });
BookingSchema.index({ hotelId: 1, checkInDate: 1, checkOutDate: 1 });

import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Types } from 'mongoose';

export type PaymentStatus =
  | 'pending'
  | 'processing'
  | 'succeeded'
  | 'failed'
  | 'refund_pending'
  | 'refund_failed'
  | 'refunded';

export type PaymentPurpose = 'booking' | 'flight_change';

@Schema({ timestamps: true })
export class Payment {
  @Prop({ type: Types.ObjectId, ref: 'User', required: true, index: true }) userId: Types.ObjectId;
  @Prop({ enum: ['flight', 'hotel'], required: true }) bookingType: 'flight' | 'hotel';
  @Prop({ type: Types.ObjectId, required: true, index: true }) bookingId: Types.ObjectId;
  @Prop({ type: String, enum: ['booking', 'flight_change'], default: 'booking' })
  purpose: PaymentPurpose;
  @Prop({ required: true }) amount: number;            // major units
  @Prop({ required: true }) currency: string;          // upper case
  @Prop({
    enum: ['pending', 'processing', 'succeeded', 'failed', 'refund_pending', 'refund_failed', 'refunded'],
    default: 'pending',
  })
  status: PaymentStatus;
  @Prop({ unique: true, sparse: true }) stripePaymentIntentId: string;
  @Prop() failureReason?: string;
  @Prop() paidAt?: Date;
  @Prop({ default: 1 }) attempts: number;
}
export const PaymentSchema = SchemaFactory.createForClass(Payment);

PaymentSchema.index(
  { bookingType: 1, bookingId: 1 },
  {
    unique: true,
    partialFilterExpression: { status: { $in: ['pending', 'processing'] } },
  },
);
PaymentSchema.index({ status: 1, paidAt: 1 });

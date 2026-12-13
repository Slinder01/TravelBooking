import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types, Schema as MongooseSchema } from 'mongoose';

export type ReviewDocument = HydratedDocument<Review>;

@Schema({ _id: false })
export class ModeratorReply {
  @Prop({ required: true, trim: true, maxlength: 1000 })
  text: string;

  @Prop({ type: MongooseSchema.Types.ObjectId, ref: 'User', required: true })
  moderatorId: Types.ObjectId;

  @Prop({ required: true, trim: true })
  moderatorName: string;

  @Prop({ type: Date, required: true })
  repliedAt: Date;

  @Prop({ type: Date })
  updatedAt?: Date;
}

export const ModeratorReplySchema = SchemaFactory.createForClass(ModeratorReply);

@Schema({ timestamps: true })
export class Review {
  @Prop({ type: MongooseSchema.Types.ObjectId, ref: 'User', required: true })
  userId: Types.ObjectId;

  @Prop({ type: MongooseSchema.Types.ObjectId, ref: 'Hotel', required: true })
  hotelId: Types.ObjectId;

  @Prop({ type: MongooseSchema.Types.ObjectId, ref: 'Booking', unique: true, sparse: true })
  bookingId?: Types.ObjectId;

  @Prop({ default: false }) isHidden: boolean;

  @Prop({ required: true, min: 1, max: 5 })
  rating: number;

  @Prop({ trim: true, maxlength: 1000, default: '' })
  comment: string;

  @Prop({ type: ModeratorReplySchema, default: null })
  moderatorReply?: ModeratorReply | null;
}

export const ReviewSchema = SchemaFactory.createForClass(Review);
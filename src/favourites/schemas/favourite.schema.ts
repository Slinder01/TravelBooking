import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Schema as MongooseSchema, Types } from 'mongoose';

export const FAVOURITE_ITEM_TYPES = ['hotel', 'itinerary'] as const;
export type FavouriteItemType = (typeof FAVOURITE_ITEM_TYPES)[number];

export type FavouriteDocument = HydratedDocument<Favourite>;

@Schema({ timestamps: { createdAt: true, updatedAt: false } })
export class Favourite {
  @Prop({
    type: MongooseSchema.Types.ObjectId,
    ref: 'User',
    required: true,
    index: true,
  })
  userId: Types.ObjectId;

  @Prop({
    type: String,
    enum: FAVOURITE_ITEM_TYPES,
    required: true,
  })
  itemType: FavouriteItemType;

  @Prop({
    type: MongooseSchema.Types.ObjectId,
    required: true,
  })
  itemId: Types.ObjectId;

  createdAt: Date;
}

export const FavouriteSchema = SchemaFactory.createForClass(Favourite);
FavouriteSchema.index({ userId: 1, itemType: 1, itemId: 1 }, { unique: true });
FavouriteSchema.index({ userId: 1, createdAt: -1 });

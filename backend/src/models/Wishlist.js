import mongoose from 'mongoose';

const wishlistSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Wishlist user reference is required'],
      unique: true,
    },
    products: {
      type: [
        {
          type: mongoose.Schema.Types.ObjectId,
          ref: 'Product',
          required: true,
        },
      ],
      default: [],
      validate: {
        validator(products) {
          const ids = products.map((id) => id?.toString());
          return new Set(ids).size === ids.length;
        },
        message: 'Duplicate products are not allowed in the wishlist',
      },
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret) {
        ret.id = ret._id.toString();
        delete ret._id;
        delete ret.__v;
        return ret;
      },
    },
  }
);

export const Wishlist = mongoose.model('Wishlist', wishlistSchema);

import mongoose from 'mongoose';

export const PRODUCT_CATEGORIES = Object.freeze([
  'Headphones',
  'Earbuds',
  'Smartwatches',
  'Speakers',
  'Accessories',
  'Backpacks',
]);

const productImageSchema = new mongoose.Schema(
  {
    url: {
      type: String,
      required: [true, 'Image URL is required'],
      trim: true,
      match: [/^https?:\/\/.+/, 'Image URL must be a valid http(s) URL'],
    },
    publicId: {
      type: String,
      trim: true,
      default: '',
    },
    alt: {
      type: String,
      trim: true,
      maxlength: [140, 'Image alt text cannot exceed 140 characters'],
      default: '',
    },
  },
  { _id: false }
);

const productSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Product name is required'],
      trim: true,
      minlength: [2, 'Product name must be at least 2 characters'],
      maxlength: [140, 'Product name cannot exceed 140 characters'],
    },
    slug: {
      type: String,
      required: [true, 'Product slug is required'],
      unique: true,
      lowercase: true,
      trim: true,
      match: [/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Slug must be URL-safe lowercase alphanumeric with hyphens'],
    },
    description: {
      type: String,
      required: [true, 'Product description is required'],
      trim: true,
      minlength: [10, 'Description must be at least 10 characters'],
      maxlength: [3000, 'Description cannot exceed 3000 characters'],
    },
    category: {
      type: String,
      required: [true, 'Product category is required'],
      enum: {
        values: PRODUCT_CATEGORIES,
        message:
          'Category must be one of: Headphones, Earbuds, Smartwatches, Speakers, Accessories, Backpacks',
      },
      index: true,
    },
    /**
     * Monetary value stored strictly in integer paise (INR * 100)
     * to avoid floating-point errors and match Razorpay order amounts directly.
     * Example: ₹12,999.00 -> 1299900
     */
    pricePaise: {
      type: Number,
      required: [true, 'Product price in paise is required'],
      min: [0, 'Price cannot be negative'],
      validate: {
        validator: Number.isInteger,
        message: 'pricePaise must be an integer representing paise',
      },
      index: true,
    },
    stock: {
      type: Number,
      required: [true, 'Product stock is required'],
      default: 0,
      min: [0, 'Stock cannot be negative'],
      validate: {
        validator: Number.isInteger,
        message: 'Stock must be a non-negative integer',
      },
    },
    images: {
      type: [productImageSchema],
      default: [],
      validate: {
        validator: (arr) => arr.length <= 8,
        message: 'A product can have at most 8 images',
      },
    },
    owner: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Product owner reference is required'],
      index: true,
    },
    featured: {
      type: Boolean,
      default: false,
      index: true,
    },
    isActive: {
      type: Boolean,
      default: true,
      index: true,
    },
  },
  {
    timestamps: true,
    toJSON: {
      virtuals: true,
      transform(_doc, ret) {
        ret.id = ret._id.toString();
        delete ret._id;
        delete ret.__v;
        return ret;
      },
    },
  }
);

productSchema.virtual('priceRupees').get(function getPriceRupees() {
  return Number.isInteger(this.pricePaise) ? (this.pricePaise / 100).toFixed(2) : null;
});

productSchema.index({ name: 'text', description: 'text' });
productSchema.index({ category: 1, pricePaise: 1, isActive: 1 });
productSchema.index({ owner: 1, createdAt: -1 });
productSchema.index({ featured: 1, isActive: 1 });

export const Product = mongoose.model('Product', productSchema);

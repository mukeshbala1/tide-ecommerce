import mongoose from 'mongoose';

export const PAYMENT_STATUSES = Object.freeze(['pending', 'paid', 'failed', 'refunded']);
export const CHECKOUT_CREATION_STATES = Object.freeze([
  'initializing',
  'ready',
  'ambiguous',
  'failed',
]);
export const ORDER_STATUSES = Object.freeze([
  'pending',
  'confirmed',
  'processing',
  'shipped',
  'delivered',
  'cancelled',
]);

const orderItemSchema = new mongoose.Schema(
  {
    product: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Product',
      required: [true, 'Order item product reference is required'],
    },
    owner: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Order item seller/owner reference is required'],
    },
    nameSnapshot: {
      type: String,
      required: [true, 'Product name snapshot is required'],
      trim: true,
      maxlength: 140,
    },
    imageSnapshot: {
      type: String,
      trim: true,
      default: '',
    },
    unitPricePaise: {
      type: Number,
      required: [true, 'Unit price in paise is required'],
      min: [0, 'Unit price cannot be negative'],
      validate: {
        validator: Number.isInteger,
        message: 'unitPricePaise must be an integer',
      },
    },
    quantity: {
      type: Number,
      required: [true, 'Quantity is required'],
      min: [1, 'Quantity must be at least 1'],
      max: [99, 'Quantity cannot exceed 99'],
      validate: {
        validator: Number.isInteger,
        message: 'Quantity must be an integer',
      },
    },
    lineTotalPaise: {
      type: Number,
      required: [true, 'Line total in paise is required'],
      min: [0, 'Line total cannot be negative'],
      validate: {
        validator: Number.isInteger,
        message: 'lineTotalPaise must be an integer',
      },
    },
  },
  { _id: false }
);

const shippingAddressSchema = new mongoose.Schema(
  {
    fullName: { type: String, required: true, trim: true, maxlength: 100 },
    phone: { type: String, required: true, trim: true, maxlength: 20 },
    line1: { type: String, required: true, trim: true, maxlength: 200 },
    line2: { type: String, trim: true, maxlength: 200, default: '' },
    city: { type: String, required: true, trim: true, maxlength: 80 },
    state: { type: String, required: true, trim: true, maxlength: 80 },
    postalCode: { type: String, required: true, trim: true, maxlength: 20 },
  },
  { _id: false }
);

const paymentDetailsSchema = new mongoose.Schema(
  {
    provider: {
      type: String,
      enum: ['razorpay'],
      default: 'razorpay',
    },
    razorpayOrderId: {
      type: String,
      trim: true,
    },
    razorpayPaymentId: {
      type: String,
      trim: true,
    },
    signatureVerified: {
      type: Boolean,
      default: false,
    },
    gatewayCaptureVerified: {
      type: Boolean,
      default: false,
    },
    verificationSource: {
      type: String,
      enum: ['', 'hmac_signature', 'razorpay_api_reconcile'],
      default: '',
    },
    verifiedAt: {
      type: Date,
      default: null,
    },
    capturedAmountPaise: {
      type: Number,
      default: null,
    },
    method: {
      type: String,
      trim: true,
      default: '',
    },
    failureReason: {
      type: String,
      trim: true,
      maxlength: 300,
      default: '',
    },
    refundVerifiedAt: {
      type: Date,
      default: null,
    },
  },
  { _id: false }
);

const orderSchema = new mongoose.Schema(
  {
    orderNumber: {
      type: String,
      required: [true, 'Order number is required'],
      unique: true,
      trim: true,
      uppercase: true,
      match: [/^TIDE-[A-Z0-9-]+$/, 'Order number must follow the TIDE-* format'],
    },
    checkoutAttemptId: {
      type: String,
      trim: true,
      maxlength: 80,
      default: undefined,
    },
    checkoutCreationState: {
      type: String,
      enum: CHECKOUT_CREATION_STATES,
      default: 'ready',
      index: true,
    },
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Customer reference is required'],
      index: true,
    },
    items: {
      type: [orderItemSchema],
      required: true,
      validate: {
        validator: (items) => Array.isArray(items) && items.length > 0,
        message: 'Order must contain at least one item',
      },
    },
    currency: {
      type: String,
      enum: ['INR'],
      default: 'INR',
    },
    /**
     * Authoritative server-calculated order total in integer paise.
     */
    totalAmountPaise: {
      type: Number,
      required: [true, 'Total amount in paise is required'],
      min: [0, 'Total amount cannot be negative'],
      validate: {
        validator: Number.isInteger,
        message: 'totalAmountPaise must be an integer',
      },
    },
    shippingAddress: {
      type: shippingAddressSchema,
      required: [true, 'Shipping address is required'],
    },
    payment: {
      type: paymentDetailsSchema,
      required: true,
      default: () => ({ provider: 'razorpay', signatureVerified: false }),
    },
    paymentStatus: {
      type: String,
      enum: PAYMENT_STATUSES,
      default: 'pending',
      index: true,
    },
    orderStatus: {
      type: String,
      enum: ORDER_STATUSES,
      default: 'pending',
      index: true,
    },
    inventoryDeducted: {
      type: Boolean,
      default: false,
    },
    cartCleared: {
      type: Boolean,
      default: false,
    },
    fulfillmentIssue: {
      type: String,
      trim: true,
      maxlength: 200,
      default: '',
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

// Keep line totals and order totals strictly consistent before validation.
// Uses synchronous throw instead of callback `next` for Mongoose 8 & 9 compatibility.
orderSchema.pre('validate', function enforceOrderTotals() {
  if (Array.isArray(this.items) && this.items.length > 0) {
    let sum = 0;
    for (const item of this.items) {
      if (Number.isInteger(item.unitPricePaise) && Number.isInteger(item.quantity)) {
        const expectedLine = item.unitPricePaise * item.quantity;
        if (item.lineTotalPaise === undefined || item.lineTotalPaise === null) {
          item.lineTotalPaise = expectedLine;
        } else if (item.lineTotalPaise !== expectedLine) {
          throw new Error(
            'Order item lineTotalPaise does not match unitPricePaise * quantity'
          );
        }
        sum += expectedLine;
      }
    }
    if (this.totalAmountPaise !== sum) {
      throw new Error('Order totalAmountPaise must equal the sum of item line totals');
    }
  }
});

orderSchema.virtual('totalAmountRupees').get(function getTotalRupees() {
  return Number.isInteger(this.totalAmountPaise)
    ? (this.totalAmountPaise / 100).toFixed(2)
    : null;
});

orderSchema.index({ user: 1, createdAt: -1 });
orderSchema.index({ 'items.owner': 1, createdAt: -1 });
orderSchema.index({ paymentStatus: 1, orderStatus: 1, createdAt: -1 });
orderSchema.index({ 'payment.razorpayOrderId': 1 }, { unique: true, sparse: true });
orderSchema.index({ 'payment.razorpayPaymentId': 1 }, { unique: true, sparse: true });
orderSchema.index({ user: 1, checkoutAttemptId: 1 }, { unique: true, sparse: true });

export const Order = mongoose.model('Order', orderSchema);

import mongoose from 'mongoose';

/**
 * Lightweight single-document write-lock guard used inside MongoDB replica-set
 * transactions to serialize sensitive cross-document invariants (such as preventing
 * simultaneous demotions of the final active administrator accounts).
 */
const systemGuardSchema = new mongoose.Schema(
  {
    _id: {
      type: String,
      required: true,
    },
    version: {
      type: Number,
      default: 0,
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

export const SystemGuard = mongoose.model('SystemGuard', systemGuardSchema);

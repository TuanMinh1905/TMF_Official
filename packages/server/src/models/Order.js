import mongoose from 'mongoose';

const shippingAddressSchema = new mongoose.Schema(
  {
    city: { type: String, default: '' },
    ward: { type: String, default: '' },
    address: { type: String, default: '' },
    note: { type: String, default: '' },
  },
  { _id: false },
);

const orderSchema = new mongoose.Schema(
  {
    orderNumber: { type: String, unique: true },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    items: [
      {
        productId: mongoose.Schema.Types.ObjectId,
        name: String,
        size: String,
        color: String,
        shape: String,
        qty: Number,
        price: Number,
      },
    ],
    customerName: String,
    customerEmail: String,
    customerPhone: String,
    shippingAddress: { type: shippingAddressSchema, default: () => ({}) },
    paymentMethod: { type: String, enum: ['COD', 'transfer'], default: 'COD' },
    couponCode: { type: String, default: '' },
    subtotal: { type: Number, default: 0 },
    shippingFee: { type: Number, default: 0 },
    discount: { type: Number, default: 0 },
    totalAmount: { type: Number, required: true },
    status: {
      type: String,
      enum: ['pending', 'processing', 'shipping', 'completed', 'cancelled'],
      default: 'pending',
    },
    emailSent: { type: Boolean, default: false },
    emailSentAt: { type: Date, default: null },
  },
  { timestamps: true },
);

export default mongoose.model('Order', orderSchema);

import mongoose from 'mongoose';

const productSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    type: {
      type: String,
      required: true,
      enum: [
        'Áo thun',
        'Áo sơ mi',
        'Quần',
        'Áo khoác',
        'Phụ kiện',
        'Ao thun',
        'Ao so mi',
        'Quan',
        'Ao khoac',
        'Phu kien',
      ],
    },
    gender: { type: String, default: 'Unisex' },
    shape: {
      type: String,
      required: true,
      enum: ['tee', 'polo', 'jeans', 'hoodie', 'bag', 'shirt', 'cardigan'],
    },
    color: { type: String, required: true },
    colors: [String],
    price: { type: Number, required: true, min: 0 },
    oldPrice: Number,
    tag: { type: String, default: '' },
    description: { type: String, default: '' },
    sizes: { type: [String], default: ['S', 'M', 'L', 'XL'] },
    stock: { type: Map, of: Number, default: {} },
    totalStock: { type: Number, default: 0 },
    inStock: { type: Boolean, default: true },
  },
  { timestamps: true },
);

productSchema.pre('save', function syncStock(next) {
  let total = 0;
  if (this.stock && typeof this.stock.values === 'function') {
    for (const qty of this.stock.values()) {
      total += Math.max(0, Number(qty) || 0);
    }
  } else if (this.stock && typeof this.stock === 'object') {
    for (const qty of Object.values(this.stock)) {
      total += Math.max(0, Number(qty) || 0);
    }
  }
  this.totalStock = total;
  this.inStock = total > 0;
  next();
});

export default mongoose.model('Product', productSchema);

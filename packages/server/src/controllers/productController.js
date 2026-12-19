import Product from '../models/Product.js';

function normalizeSizes(sizes, shape) {
  if (Array.isArray(sizes) && sizes.length > 0) {
    return sizes.map((s) => String(s).trim()).filter(Boolean);
  }
  return shape === 'bag' ? ['One size'] : ['S', 'M', 'L', 'XL'];
}

function normalizeStockMap(stockInput, sizes) {
  const result = {};
  if (stockInput && typeof stockInput === 'object') {
    for (const size of sizes) {
      const val = Number(stockInput[size]);
      result[size] = Number.isFinite(val) ? Math.max(0, Math.floor(val)) : 0;
    }
    for (const [k, v] of Object.entries(stockInput)) {
      if (!(k in result)) {
        const val = Number(v);
        result[k] = Number.isFinite(val) ? Math.max(0, Math.floor(val)) : 0;
      }
    }
    return result;
  }
  for (const size of sizes) {
    result[size] = 10;
  }
  return result;
}

export async function getProducts(req, res, next) {
  try {
    const { type, gender, search, sort, tag } = req.query;
    const filter = {};
    if (type) filter.type = type;
    if (gender) filter.gender = gender;
    if (tag === 'sale') filter.oldPrice = { $exists: true, $ne: null };
    else if (tag) filter.tag = tag;
    if (search) filter.name = { $regex: search, $options: 'i' };

    let sortOption = { createdAt: -1 };
    if (sort === 'price_asc') sortOption = { price: 1 };
    else if (sort === 'price_desc') sortOption = { price: -1 };

    const products = await Product.find(filter).sort(sortOption);
    res.json({ success: true, data: products });
  } catch (err) {
    next(err);
  }
}

export async function getProductById(req, res, next) {
  try {
    const product = await Product.findById(req.params.id);
    if (!product) {
      return res.status(404).json({ success: false, message: 'Khong tim thay san pham' });
    }
    res.json({ success: true, data: product });
  } catch (err) {
    next(err);
  }
}

export async function createProduct(req, res, next) {
  try {
    const {
      name,
      type,
      gender = 'Unisex',
      shape = 'tee',
      color = '#E6D6C3',
      colors,
      price,
      oldPrice,
      tag = '',
      description = '',
      sizes,
      stock,
    } = req.body;

    if (!name || !type || price === undefined) {
      return res.status(400).json({
        success: false,
        message: 'Vui long nhap ten, danh muc va gia san pham',
      });
    }

    const numPrice = Number(price);
    if (!Number.isFinite(numPrice) || numPrice < 0) {
      return res.status(400).json({ success: false, message: 'Gia san pham khong hop le' });
    }

    const cleanSizes = normalizeSizes(sizes, shape);
    const cleanStock = normalizeStockMap(stock, cleanSizes);
    const cleanColors = Array.isArray(colors) && colors.length > 0 ? colors : [color];

    const product = new Product({
      name: String(name).trim(),
      type,
      gender,
      shape,
      color,
      colors: cleanColors,
      price: numPrice,
      oldPrice: oldPrice !== undefined && oldPrice !== null && oldPrice !== '' ? Number(oldPrice) : undefined,
      tag: String(tag || '').trim(),
      description: String(description || '').trim(),
      sizes: cleanSizes,
      stock: cleanStock,
    });

    await product.save();
    res.status(201).json({ success: true, data: product });
  } catch (err) {
    next(err);
  }
}

export async function updateProduct(req, res, next) {
  try {
    const product = await Product.findById(req.params.id);
    if (!product) {
      return res.status(404).json({ success: false, message: 'Khong tim thay san pham' });
    }

    const updatableFields = ['name', 'type', 'gender', 'shape', 'color', 'colors', 'tag', 'description'];
    for (const field of updatableFields) {
      if (req.body[field] !== undefined) {
        product[field] = req.body[field];
      }
    }

    if (req.body.price !== undefined) {
      const numPrice = Number(req.body.price);
      if (!Number.isFinite(numPrice) || numPrice < 0) {
        return res.status(400).json({ success: false, message: 'Gia san pham khong hop le' });
      }
      product.price = numPrice;
    }

    if (req.body.oldPrice !== undefined) {
      product.oldPrice =
        req.body.oldPrice === null || req.body.oldPrice === '' ? undefined : Number(req.body.oldPrice);
    }

    if (req.body.sizes !== undefined) {
      product.sizes = normalizeSizes(req.body.sizes, product.shape);
    }

    if (req.body.stock && typeof req.body.stock === 'object') {
      const nextStock = normalizeStockMap(req.body.stock, product.sizes);
      product.stock = new Map(Object.entries(nextStock));
      product.markModified('stock');
    }

    await product.save();
    res.json({ success: true, data: product });
  } catch (err) {
    next(err);
  }
}

export async function deleteProduct(req, res, next) {
  try {
    const deleted = await Product.findByIdAndDelete(req.params.id);
    if (!deleted) {
      return res.status(404).json({ success: false, message: 'Khong tim thay san pham' });
    }
    res.json({ success: true, message: 'Da xoa san pham', data: deleted });
  } catch (err) {
    next(err);
  }
}

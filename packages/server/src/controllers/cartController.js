import Cart from '../models/Cart.js';
import Product from '../models/Product.js';

function getAvailableStock(product, size) {
  if (!product?.stock) return 0;
  if (typeof product.stock.get === 'function') {
    return Math.max(0, Number(product.stock.get(size)) || 0);
  }
  return Math.max(0, Number(product.stock[size]) || 0);
}

export async function getCart(req, res, next) {
  try {
    let cart = await Cart.findOne({ sessionId: req.params.sessionId });
    if (!cart) cart = { sessionId: req.params.sessionId, items: [] };
    res.json({ success: true, data: cart });
  } catch (err) {
    next(err);
  }
}

export async function addToCart(req, res, next) {
  try {
    const { sessionId, productId, size, color, qty = 1 } = req.body;
    if (!sessionId || !productId || !size) {
      return res.status(400).json({
        success: false,
        message: 'Thieu thong tin sessionId, productId hoac size',
      });
    }

    const addQty = Math.max(1, Math.floor(Number(qty) || 1));
    const product = await Product.findById(productId);
    if (!product) {
      return res.status(404).json({ success: false, message: 'San pham khong ton tai' });
    }

    const available = getAvailableStock(product, size);
    if (available <= 0) {
      return res.status(400).json({
        success: false,
        message: `San pham ${product.name} (Size ${size}) da het hang`,
      });
    }

    let cart = await Cart.findOne({ sessionId });
    if (!cart) cart = new Cart({ sessionId, items: [] });

    const targetColor = color || product.color;
    const existing = cart.items.find(
      (i) => i.productId.toString() === productId && i.size === size && (i.color || product.color) === targetColor,
    );

    const sameSizeInCart = cart.items
      .filter((i) => i.productId.toString() === productId && i.size === size)
      .reduce((sum, i) => sum + i.qty, 0);

    if (sameSizeInCart + addQty > available) {
      return res.status(400).json({
        success: false,
        message: `San pham ${product.name} (Size ${size}) chi con ${available} san pham`,
      });
    }

    if (existing) {
      existing.qty += addQty;
      existing.price = product.price;
    } else {
      cart.items.push({
        productId,
        name: product.name,
        size,
        color: targetColor,
        shape: product.shape,
        qty: addQty,
        price: product.price,
      });
    }

    await cart.save();
    res.json({ success: true, data: cart });
  } catch (err) {
    next(err);
  }
}

export async function updateCartItem(req, res, next) {
  try {
    const { sessionId, itemId } = req.params;
    const qty = Math.floor(Number(req.body.qty));
    const cart = await Cart.findOne({ sessionId });
    if (!cart) {
      return res.status(404).json({ success: false, message: 'Gio hang khong ton tai' });
    }

    const item = cart.items.id(itemId);
    if (!item) {
      return res.status(404).json({ success: false, message: 'San pham khong co trong gio' });
    }

    if (qty <= 0) {
      cart.items.pull(itemId);
    } else {
      const product = await Product.findById(item.productId);
      if (!product) {
        return res.status(404).json({ success: false, message: 'San pham khong con ton tai' });
      }
      const available = getAvailableStock(product, item.size);
      const otherSameSize = cart.items
        .filter((i) => i._id.toString() !== itemId && i.productId.toString() === item.productId.toString() && i.size === item.size)
        .reduce((sum, i) => sum + i.qty, 0);

      if (otherSameSize + qty > available) {
        return res.status(400).json({
          success: false,
          message: `San pham ${product.name} (Size ${item.size}) chi con ${available} san pham`,
        });
      }
      item.qty = qty;
      item.price = product.price;
    }

    await cart.save();
    res.json({ success: true, data: cart });
  } catch (err) {
    next(err);
  }
}

export async function removeCartItem(req, res, next) {
  try {
    const { sessionId, itemId } = req.params;
    const cart = await Cart.findOne({ sessionId });
    if (!cart) {
      return res.status(404).json({ success: false, message: 'Gio hang khong ton tai' });
    }
    cart.items.pull(itemId);
    await cart.save();
    res.json({ success: true, data: cart });
  } catch (err) {
    next(err);
  }
}

export async function clearCart(req, res, next) {
  try {
    await Cart.findOneAndDelete({ sessionId: req.params.sessionId });
    res.json({ success: true, message: 'Da xoa gio hang' });
  } catch (err) {
    next(err);
  }
}

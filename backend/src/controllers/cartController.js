import { Cart, Product } from '../models/index.js';
import { ApiError } from '../utils/ApiError.js';
import { sendSuccess } from '../utils/response.js';

const MAX_ITEM_QTY = 99;

/**
 * Formats a persisted Cart strictly using live database product prices (integer paise).
 * Never reserves or deducts inventory; flags inactive, deleted, or under-stocked lines.
 */
function formatCartResponse(cartDoc, productMap) {
  const rawItems = cartDoc?.items || [];
  const items = [];
  let subtotalPaise = 0;
  let totalQuantity = 0;
  let hasUnavailableItems = false;
  let hasStockIssues = false;

  for (const entry of rawItems) {
    const idStr = entry.product.toString();
    const quantity = entry.quantity;
    totalQuantity += quantity;

    const product = productMap.get(idStr);
    if (!product) {
      hasUnavailableItems = true;
      items.push({
        productId: idStr,
        quantity,
        available: false,
        issue: 'removed',
        unitPricePaise: 0,
        unitPriceRupees: '0.00',
        lineTotalPaise: 0,
        lineTotalRupees: '0.00',
        stock: 0,
        product: null,
      });
      continue;
    }

    const isActive = Boolean(product.isActive);
    const stock = product.stock ?? 0;
    const outOfStock = isActive && stock === 0;
    const exceedsStock = isActive && stock > 0 && quantity > stock;

    if (!isActive) hasUnavailableItems = true;
    if (outOfStock || exceedsStock) hasStockIssues = true;

    const lineTotalPaise = isActive ? product.pricePaise * quantity : 0;
    if (isActive && !outOfStock) {
      subtotalPaise += lineTotalPaise;
    }

    items.push({
      productId: idStr,
      quantity,
      available: isActive,
      inStock: isActive && stock > 0,
      issue: !isActive
        ? 'inactive'
        : outOfStock
        ? 'out_of_stock'
        : exceedsStock
        ? 'exceeds_stock'
        : null,
      unitPricePaise: product.pricePaise,
      unitPriceRupees: (product.pricePaise / 100).toFixed(2),
      lineTotalPaise,
      lineTotalRupees: (lineTotalPaise / 100).toFixed(2),
      stock,
      product: {
        id: product._id.toString(),
        name: product.name,
        slug: product.slug,
        category: product.category,
        pricePaise: product.pricePaise,
        priceRupees: (product.pricePaise / 100).toFixed(2),
        stock,
        images: product.images || [],
        featured: Boolean(product.featured),
        isActive,
      },
    });
  }

  return {
    items,
    itemCount: items.length,
    totalQuantity,
    subtotalPaise,
    subtotalRupees: (subtotalPaise / 100).toFixed(2),
    currency: 'INR',
    hasUnavailableItems,
    hasStockIssues,
    canCheckout: items.length > 0 && !hasUnavailableItems && !hasStockIssues,
  };
}

async function loadCartPayload(userId) {
  const cart = await Cart.findOne({ user: userId }).lean();
  const ids = (cart?.items || []).map((i) => i.product);

  const products = ids.length
    ? await Product.find({ _id: { $in: ids } })
        .select('name slug category pricePaise stock images featured isActive')
        .lean()
    : [];

  const productMap = new Map(products.map((p) => [p._id.toString(), p]));
  return formatCartResponse(cart, productMap);
}

/**
 * GET /api/cart — returns authenticated user's cart with live DB prices and stock checks.
 */
export async function getCart(req, res) {
  const data = await loadCartPayload(req.user._id);
  return sendSuccess(res, 200, data);
}

/**
 * POST /api/cart/items — safely adds or increments a product in the user's cart.
 * Uses conditional atomic MongoDB updates so concurrent requests never create duplicate
 * product line items or silently exceed available stock / max 99 quantity.
 */
export async function addCartItem(req, res) {
  const { productId, quantity } = req.body;
  const userId = req.user._id;

  const product = await Product.findOne({ _id: productId, isActive: true }).lean();
  if (!product) {
    throw new ApiError(404, 'Product not found or no longer available', 'PRODUCT_NOT_FOUND');
  }

  const maxAllowed = Math.min(product.stock, MAX_ITEM_QTY);
  if (product.stock <= 0) {
    throw new ApiError(409, 'This product is currently out of stock', 'OUT_OF_STOCK');
  }
  if (quantity > maxAllowed) {
    throw new ApiError(
      409,
      `Only ${maxAllowed} unit${maxAllowed === 1 ? '' : 's'} available to add`,
      'INSUFFICIENT_STOCK'
    );
  }

  // Ensure cart document exists atomically (handles concurrent first-time requests)
  try {
    await Cart.updateOne(
      { user: userId },
      { $setOnInsert: { user: userId, items: [] } },
      { upsert: true }
    );
  } catch (err) {
    if (err?.code !== 11000) throw err;
  }

  // Step 1: Try atomic increment if product is already in cart AND resulting qty <= maxAllowed
  const incResult = await Cart.updateOne(
    {
      user: userId,
      items: {
        $elemMatch: {
          product: product._id,
          quantity: { $lte: maxAllowed - quantity },
        },
      },
    },
    { $inc: { 'items.$.quantity': quantity } }
  );

  if (incResult.matchedCount === 0) {
    // Step 2: Try atomic push ONLY if product is not already present in items
    const pushResult = await Cart.updateOne(
      {
        user: userId,
        'items.product': { $ne: product._id },
      },
      {
        $push: {
          items: { product: product._id, quantity },
        },
      }
    );

    if (pushResult.matchedCount === 0) {
      // Product exists already, and incrementing would exceed stock or MAX_ITEM_QTY.
      // Re-try atomic increment once in case of a tiny concurrent race edge, else return 409.
      const existingCart = await Cart.findOne(
        { user: userId, 'items.product': product._id },
        { 'items.$': 1 }
      ).lean();
      const currentQty = existingCart?.items?.[0]?.quantity ?? 0;

      if (currentQty + quantity <= maxAllowed) {
        const retry = await Cart.updateOne(
          {
            user: userId,
            items: {
              $elemMatch: {
                product: product._id,
                quantity: { $lte: maxAllowed - quantity },
              },
            },
          },
          { $inc: { 'items.$.quantity': quantity } }
        );
        if (retry.matchedCount === 0) {
          throw new ApiError(
            409,
            `Maximum available quantity (${maxAllowed}) reached for this item`,
            'INSUFFICIENT_STOCK'
          );
        }
      } else {
        throw new ApiError(
          409,
          `Cannot add ${quantity} more. Only ${Math.max(0, maxAllowed - currentQty)} additional unit${
            maxAllowed - currentQty === 1 ? '' : 's'
          } available (${currentQty} already in cart).`,
          'INSUFFICIENT_STOCK'
        );
      }
    }
  }

  const data = await loadCartPayload(userId);
  return sendSuccess(res, 200, data, 'Added to cart');
}

/**
 * PATCH /api/cart/items/:productId — sets an explicit validated quantity (1..min(stock, 99)).
 */
export async function updateCartItem(req, res) {
  const { productId } = req.params;
  const { quantity } = req.body;
  const userId = req.user._id;

  const product = await Product.findOne({ _id: productId, isActive: true }).lean();
  if (!product) {
    throw new ApiError(
      404,
      'This product is no longer available. Please remove it from your cart.',
      'PRODUCT_NOT_FOUND'
    );
  }

  if (product.stock <= 0) {
    throw new ApiError(409, 'This product is currently out of stock', 'OUT_OF_STOCK');
  }

  const maxAllowed = Math.min(product.stock, MAX_ITEM_QTY);
  if (quantity > maxAllowed) {
    throw new ApiError(
      409,
      `Only ${maxAllowed} unit${maxAllowed === 1 ? '' : 's'} currently available`,
      'INSUFFICIENT_STOCK'
    );
  }

  const updated = await Cart.updateOne(
    { user: userId, 'items.product': product._id },
    { $set: { 'items.$.quantity': quantity } }
  );

  if (updated.matchedCount === 0) {
    throw new ApiError(404, 'Product is not in your cart', 'CART_ITEM_NOT_FOUND');
  }

  const data = await loadCartPayload(userId);
  return sendSuccess(res, 200, data, 'Cart updated');
}

/**
 * DELETE /api/cart/items/:productId — removes a single line item (works even if inactive/deleted).
 */
export async function removeCartItem(req, res) {
  const { productId } = req.params;
  await Cart.updateOne(
    { user: req.user._id },
    { $pull: { items: { product: productId } } }
  );

  const data = await loadCartPayload(req.user._id);
  return sendSuccess(res, 200, data, 'Item removed from cart');
}

/**
 * DELETE /api/cart — clears all items from the authenticated user's cart.
 */
export async function clearCart(req, res) {
  await Cart.updateOne({ user: req.user._id }, { $set: { items: [] } });
  const data = await loadCartPayload(req.user._id);
  return sendSuccess(res, 200, data, 'Cart cleared');
}

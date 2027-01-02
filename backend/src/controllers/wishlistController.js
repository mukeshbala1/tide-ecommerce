import { Product, Wishlist } from '../models/index.js';
import { ApiError } from '../utils/ApiError.js';
import { sendSuccess } from '../utils/response.js';

function formatWishlistResponse(wishlistDoc, productMap) {
  const rawIds = wishlistDoc?.products || [];
  const items = [];
  let unavailableCount = 0;

  for (const rawId of rawIds) {
    const idStr = rawId.toString();
    const product = productMap.get(idStr);

    if (!product) {
      unavailableCount += 1;
      items.push({
        productId: idStr,
        available: false,
        reason: 'removed',
        product: null,
      });
      continue;
    }

    const isActive = Boolean(product.isActive);
    const inStock = (product.stock ?? 0) > 0;
    if (!isActive) unavailableCount += 1;

    items.push({
      productId: idStr,
      available: isActive,
      inStock: isActive && inStock,
      reason: !isActive ? 'inactive' : !inStock ? 'out_of_stock' : null,
      product: {
        id: product._id.toString(),
        name: product.name,
        slug: product.slug,
        category: product.category,
        pricePaise: product.pricePaise,
        priceRupees: (product.pricePaise / 100).toFixed(2),
        stock: product.stock,
        images: product.images || [],
        featured: Boolean(product.featured),
        isActive,
      },
    });
  }

  return {
    items,
    itemCount: items.length,
    availableCount: items.length - unavailableCount,
    unavailableCount,
    productIds: items.map((item) => item.productId),
  };
}

async function loadWishlistPayload(userId) {
  const wishlist = await Wishlist.findOne({ user: userId }).lean();
  const ids = wishlist?.products || [];

  const products = ids.length
    ? await Product.find({ _id: { $in: ids } })
        .select('name slug category pricePaise stock images featured isActive')
        .lean()
    : [];

  const productMap = new Map(products.map((p) => [p._id.toString(), p]));
  return formatWishlistResponse(wishlist, productMap);
}

/**
 * GET /api/wishlist — returns authenticated user's persisted wishlist.
 */
export async function getWishlist(req, res) {
  const data = await loadWishlistPayload(req.user._id);
  return sendSuccess(res, 200, data);
}

/**
 * POST /api/wishlist/items/:productId — atomically adds an active product without duplicates.
 */
export async function addWishlistItem(req, res) {
  const { productId } = req.params;

  const product = await Product.findOne({ _id: productId, isActive: true }).lean();
  if (!product) {
    throw new ApiError(404, 'Product not found or no longer available', 'PRODUCT_NOT_FOUND');
  }

  try {
    await Wishlist.findOneAndUpdate(
      { user: req.user._id },
      { $addToSet: { products: product._id } },
      { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true }
    );
  } catch (err) {
    // Handle concurrent first-time upsert collision safely
    if (err?.code === 11000) {
      await Wishlist.updateOne(
        { user: req.user._id },
        { $addToSet: { products: product._id } }
      );
    } else {
      throw err;
    }
  }

  const data = await loadWishlistPayload(req.user._id);
  return sendSuccess(res, 200, data, 'Product saved to wishlist');
}

/**
 * DELETE /api/wishlist/items/:productId — removes product even if it became inactive/deleted.
 */
export async function removeWishlistItem(req, res) {
  const { productId } = req.params;

  await Wishlist.updateOne(
    { user: req.user._id },
    { $pull: { products: productId } }
  );

  const data = await loadWishlistPayload(req.user._id);
  return sendSuccess(res, 200, data, 'Product removed from wishlist');
}

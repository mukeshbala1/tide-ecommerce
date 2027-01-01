import { verifyUploadedProductImages } from '../config/cloudinary.js';
import { Product } from '../models/index.js';
import { ApiError } from '../utils/ApiError.js';
import { sendSuccess } from '../utils/response.js';
import { escapeRegex, slugify } from '../utils/slug.js';

const SORT_MAP = {
  newest: { createdAt: -1 },
  price_asc: { pricePaise: 1, createdAt: -1 },
  price_desc: { pricePaise: -1, createdAt: -1 },
  name_asc: { name: 1 },
  name_desc: { name: -1 },
};

function toProductDto(doc) {
  const json = typeof doc.toJSON === 'function' ? doc.toJSON() : { ...doc };
  if (json.owner && typeof json.owner === 'object' && json.owner._id) {
    json.owner = {
      id: json.owner._id.toString(),
      name: json.owner.name,
      role: json.owner.role,
    };
  }
  return json;
}

export function createProductController(config) {
  /**
   * GET /api/products
   * Public catalog search/filter/sort/pagination. Inactive products are NEVER exposed publicly.
   * Price filters (`minPrice`, `maxPrice`) are accepted in RUPEES and converted to integer paise.
   */
  async function listProducts(req, res) {
    const {
      q,
      category,
      minPrice,
      maxPrice,
      featured,
      inStock,
      sort,
      page,
      limit,
    } = req.query;

    const filter = { isActive: true };

    if (category) {
      filter.category = category;
    }

    if (minPrice !== undefined || maxPrice !== undefined) {
      filter.pricePaise = {};
      if (minPrice !== undefined) filter.pricePaise.$gte = Math.round(minPrice * 100);
      if (maxPrice !== undefined) filter.pricePaise.$lte = Math.round(maxPrice * 100);
    }

    if (featured === 'true') filter.featured = true;
    if (featured === 'false') filter.featured = false;

    if (inStock === 'true') filter.stock = { $gt: 0 };
    if (inStock === 'false') filter.stock = 0;

    if (q) {
      const safePattern = new RegExp(escapeRegex(q), 'i');
      filter.$or = [
        { name: safePattern },
        { description: safePattern },
        { category: safePattern },
      ];
    }

    const skip = (page - 1) * limit;
    const sortSpec = SORT_MAP[sort] || SORT_MAP.newest;

    const [items, total] = await Promise.all([
      Product.find(filter)
        .populate('owner', 'name role')
        .sort(sortSpec)
        .skip(skip)
        .limit(limit),
      Product.countDocuments(filter),
    ]);

    return sendSuccess(res, 200, {
      products: items.map(toProductDto),
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
      priceFilterUnit: 'INR_RUPEES',
    });
  }

  /**
   * GET /api/products/mine/list
   * Auth: sales (own products) | admin (all products including inactive).
   */
  async function listMyProducts(req, res) {
    const {
      q,
      category,
      sort = 'newest',
      page = 1,
      limit = 20,
      includeInactive = 'true',
    } = req.query;

    const filter = req.user.role === 'admin' ? {} : { owner: req.user._id };

    if (includeInactive !== 'true') {
      filter.isActive = true;
    }
    if (category) {
      filter.category = category;
    }
    if (q) {
      const safePattern = new RegExp(escapeRegex(q), 'i');
      filter.$or = [{ name: safePattern }, { description: safePattern }];
    }

    const skip = (page - 1) * limit;
    const sortSpec = SORT_MAP[sort] || SORT_MAP.newest;

    const [items, total] = await Promise.all([
      Product.find(filter)
        .populate('owner', 'name role')
        .sort(sortSpec)
        .skip(skip)
        .limit(limit),
      Product.countDocuments(filter),
    ]);

    return sendSuccess(res, 200, {
      products: items.map(toProductDto),
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    });
  }

  /**
   * GET /api/products/:id
   * Publicly returns active product details only; inactive products return 404.
   */
  async function getProductById(req, res) {
    const product = await Product.findOne({
      _id: req.params.id,
      isActive: true,
    }).populate('owner', 'name role');

    if (!product) {
      throw new ApiError(404, 'Product not found', 'PRODUCT_NOT_FOUND');
    }

    return sendSuccess(res, 200, {
      product: toProductDto(product),
    });
  }

  /**
   * POST /api/products
   * Auth: sales | admin.
   * Ownership is strictly assigned from req.user._id.
   * Only admin can set `featured: true` on creation.
   */
  async function createProduct(req, res) {
    const { name, slug, description, category, pricePaise, stock, images, featured } = req.body;

    if (featured === true && req.user.role !== 'admin') {
      throw new ApiError(
        403,
        'Only administrators can mark products as featured',
        'FORBIDDEN_PRIVILEGED_FIELD'
      );
    }

    if (images && images.length > 0) {
      await verifyUploadedProductImages(images, { config, user: req.user });
    }

    const resolvedSlug = slug || slugify(name);
    if (!resolvedSlug || resolvedSlug.length < 2) {
      throw new ApiError(400, 'Could not derive a valid slug from product name', 'INVALID_SLUG');
    }

    const existingSlug = await Product.findOne({ slug: resolvedSlug }).lean();
    if (existingSlug) {
      throw new ApiError(
        409,
        'A product with this slug already exists',
        'DUPLICATE_SLUG'
      );
    }

    const product = await Product.create({
      name,
      slug: resolvedSlug,
      description,
      category,
      pricePaise,
      stock,
      images: images || [],
      owner: req.user._id,
      featured: req.user.role === 'admin' ? Boolean(featured) : false,
      isActive: true,
    });

    await product.populate('owner', 'name role');

    return sendSuccess(
      res,
      201,
      { product: toProductDto(product) },
      'Product created successfully'
    );
  }

  /**
   * PATCH /api/products/:id
   * Auth: admin (any product) | sales (owner only via requireProductOwnership).
   */
  async function updateProduct(req, res) {
    const product = req.targetProduct;
    const updates = req.body;

    if (updates.featured !== undefined && req.user.role !== 'admin') {
      throw new ApiError(
        403,
        'Only administrators can change featured status',
        'FORBIDDEN_PRIVILEGED_FIELD'
      );
    }

    if (updates.isActive !== undefined && req.user.role !== 'admin') {
      throw new ApiError(
        403,
        'Only administrators can restore or toggle active status directly',
        'FORBIDDEN_PRIVILEGED_FIELD'
      );
    }

    if (updates.slug && updates.slug !== product.slug) {
      const duplicate = await Product.findOne({
        slug: updates.slug,
        _id: { $ne: product._id },
      }).lean();
      if (duplicate) {
        throw new ApiError(
          409,
          'A product with this slug already exists',
          'DUPLICATE_SLUG'
        );
      }
      product.slug = updates.slug;
    }

    if (updates.images !== undefined) {
      const existingPublicIds = new Set(
        (product.images || []).map((img) => img.publicId).filter(Boolean)
      );
      await verifyUploadedProductImages(updates.images, {
        config,
        user: req.user,
        existingPublicIds,
      });
      product.images = updates.images;
    }

    if (updates.name !== undefined) product.name = updates.name;
    if (updates.description !== undefined) product.description = updates.description;
    if (updates.category !== undefined) product.category = updates.category;
    if (updates.pricePaise !== undefined) product.pricePaise = updates.pricePaise;
    if (updates.stock !== undefined) product.stock = updates.stock;
    if (req.user.role === 'admin') {
      if (updates.featured !== undefined) product.featured = updates.featured;
      if (updates.isActive !== undefined) product.isActive = updates.isActive;
    }

    await product.save();
    await product.populate('owner', 'name role');

    return sendSuccess(
      res,
      200,
      { product: toProductDto(product) },
      'Product updated successfully'
    );
  }

  /**
   * DELETE /api/products/:id
   * Auth: admin (any) | sales (owner only via requireProductOwnership).
   * Soft deletes (`isActive = false`) to preserve historical order references.
   */
  async function deleteProduct(req, res) {
    const product = req.targetProduct;
    product.isActive = false;
    product.featured = false;
    await product.save();

    return sendSuccess(
      res,
      200,
      {
        id: product._id.toString(),
        isActive: product.isActive,
        deletedStrategy: 'soft',
      },
      'Product removed successfully'
    );
  }

  return {
    listProducts,
    listMyProducts,
    getProductById,
    createProduct,
    updateProduct,
    deleteProduct,
  };
}

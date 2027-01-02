import { Order, Product, User } from '../models/index.js';
import { ORDER_STATUSES } from '../models/Order.js';
import { sendSuccess } from '../utils/response.js';
import { toSellerOrderDto } from './orderController.js';
import { toOrderDto } from './paymentController.js';

const LOW_STOCK_THRESHOLD = 10;

/**
 * GET /api/stats/admin — Admin only.
 * Pure MongoDB aggregations over real persisted records using integer paise.
 * Recognized paid revenue strictly excludes unpaid, failed, and refunded orders,
 * and separates captured orders awaiting fulfillment reconciliation.
 */
export async function getAdminStats(_req, res) {
  const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);

  const [
    userFacet,
    productFacet,
    orderFacet,
    revenueTrendRows,
    recentOrdersRaw,
    lowStockProductsRaw,
  ] = await Promise.all([
    User.aggregate([
      {
        $group: {
          _id: null,
          total: { $sum: 1 },
          active: { $sum: { $cond: ['$isActive', 1, 0] } },
          admins: { $sum: { $cond: [{ $eq: ['$role', 'admin'] }, 1, 0] } },
          sales: { $sum: { $cond: [{ $eq: ['$role', 'sales'] }, 1, 0] } },
          customers: { $sum: { $cond: [{ $eq: ['$role', 'user'] }, 1, 0] } },
        },
      },
    ]),
    Product.aggregate([
      {
        $group: {
          _id: null,
          total: { $sum: 1 },
          active: { $sum: { $cond: ['$isActive', 1, 0] } },
          inactive: { $sum: { $cond: ['$isActive', 0, 1] } },
          lowStock: {
            $sum: {
              $cond: [
                {
                  $and: [
                    '$isActive',
                    { $gt: ['$stock', 0] },
                    { $lte: ['$stock', LOW_STOCK_THRESHOLD] },
                  ],
                },
                1,
                0,
              ],
            },
          },
          outOfStock: {
            $sum: {
              $cond: [
                { $and: ['$isActive', { $eq: ['$stock', 0] }] },
                1,
                0,
              ],
            },
          },
        },
      },
    ]),
    Order.aggregate([
      {
        $group: {
          _id: null,
          total: { $sum: 1 },
          paid: { $sum: { $cond: [{ $eq: ['$paymentStatus', 'paid'] }, 1, 0] } },
          pendingPay: {
            $sum: { $cond: [{ $eq: ['$paymentStatus', 'pending'] }, 1, 0] },
          },
          failedPay: {
            $sum: { $cond: [{ $eq: ['$paymentStatus', 'failed'] }, 1, 0] },
          },
          refundedPay: {
            $sum: { $cond: [{ $eq: ['$paymentStatus', 'refunded'] }, 1, 0] },
          },
          stPending: {
            $sum: { $cond: [{ $eq: ['$orderStatus', 'pending'] }, 1, 0] },
          },
          stConfirmed: {
            $sum: { $cond: [{ $eq: ['$orderStatus', 'confirmed'] }, 1, 0] },
          },
          stProcessing: {
            $sum: { $cond: [{ $eq: ['$orderStatus', 'processing'] }, 1, 0] },
          },
          stShipped: {
            $sum: { $cond: [{ $eq: ['$orderStatus', 'shipped'] }, 1, 0] },
          },
          stDelivered: {
            $sum: { $cond: [{ $eq: ['$orderStatus', 'delivered'] }, 1, 0] },
          },
          stCancelled: {
            $sum: { $cond: [{ $eq: ['$orderStatus', 'cancelled'] }, 1, 0] },
          },
          reconciliationRequired: {
            $sum: {
              $cond: [
                {
                  $and: [
                    { $eq: ['$paymentStatus', 'paid'] },
                    { $ne: ['$fulfillmentIssue', ''] },
                  ],
                },
                1,
                0,
              ],
            },
          },
          verifiedPaidPaise: {
            $sum: {
              $cond: [
                {
                  $and: [
                    { $eq: ['$paymentStatus', 'paid'] },
                    { $eq: ['$payment.signatureVerified', true] },
                  ],
                },
                '$totalAmountPaise',
                0,
              ],
            },
          },
          fulfilledPaidPaise: {
            $sum: {
              $cond: [
                {
                  $and: [
                    { $eq: ['$paymentStatus', 'paid'] },
                    { $eq: ['$payment.signatureVerified', true] },
                    { $eq: ['$fulfillmentIssue', ''] },
                  ],
                },
                '$totalAmountPaise',
                0,
              ],
            },
          },
          reconciliationHoldPaise: {
            $sum: {
              $cond: [
                {
                  $and: [
                    { $eq: ['$paymentStatus', 'paid'] },
                    { $eq: ['$payment.signatureVerified', true] },
                    { $ne: ['$fulfillmentIssue', ''] },
                  ],
                },
                '$totalAmountPaise',
                0,
              ],
            },
          },
          pendingPaise: {
            $sum: {
              $cond: [
                { $eq: ['$paymentStatus', 'pending'] },
                '$totalAmountPaise',
                0,
              ],
            },
          },
        },
      },
    ]),
    Order.aggregate([
      {
        $match: {
          paymentStatus: 'paid',
          'payment.signatureVerified': true,
          createdAt: { $gte: thirtyDaysAgo },
        },
      },
      {
        $group: {
          _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } },
          revenuePaise: { $sum: '$totalAmountPaise' },
          orders: { $sum: 1 },
        },
      },
      { $sort: { _id: 1 } },
    ]),
    Order.find({})
      .populate('user', 'name email role')
      .sort({ createdAt: -1 })
      .limit(6),
    Product.find({ isActive: true, stock: { $lte: LOW_STOCK_THRESHOLD } })
      .populate('owner', 'name role')
      .sort({ stock: 1, updatedAt: -1 })
      .limit(8),
  ]);

  const u = userFacet[0] || { total: 0, active: 0, admins: 0, sales: 0, customers: 0 };
  const p = productFacet[0] || {
    total: 0,
    active: 0,
    inactive: 0,
    lowStock: 0,
    outOfStock: 0,
  };
  const o = orderFacet[0] || {
    total: 0,
    paid: 0,
    pendingPay: 0,
    failedPay: 0,
    refundedPay: 0,
    stPending: 0,
    stConfirmed: 0,
    stProcessing: 0,
    stShipped: 0,
    stDelivered: 0,
    stCancelled: 0,
    reconciliationRequired: 0,
    verifiedPaidPaise: 0,
    fulfilledPaidPaise: 0,
    reconciliationHoldPaise: 0,
    pendingPaise: 0,
  };

  const statusCounts = {
    pending: o.stPending,
    confirmed: o.stConfirmed,
    processing: o.stProcessing,
    shipped: o.stShipped,
    delivered: o.stDelivered,
    cancelled: o.stCancelled,
  };

  const orderStatusBreakdown = ORDER_STATUSES.map((status) => ({
    status,
    count: statusCounts[status] || 0,
  }));

  return sendSuccess(res, 200, {
    lowStockThreshold: LOW_STOCK_THRESHOLD,
    users: {
      total: u.total,
      active: u.active,
      admins: u.admins,
      sales: u.sales,
      customers: u.customers,
    },
    products: {
      total: p.total,
      active: p.active,
      inactive: p.inactive,
      lowStock: p.lowStock,
      outOfStock: p.outOfStock,
    },
    orders: {
      total: o.total,
      paid: o.paid,
      pending: o.pendingPay,
      failed: o.failedPay,
      refunded: o.refundedPay,
      completed: o.stDelivered,
      confirmed: o.stConfirmed,
      processing: o.stProcessing,
      shipped: o.stShipped,
      cancelled: o.stCancelled,
      reconciliationRequired: o.reconciliationRequired,
    },
    revenue: {
      currency: 'INR',
      verifiedPaidPaise: o.verifiedPaidPaise,
      fulfilledPaidPaise: o.fulfilledPaidPaise,
      reconciliationHoldPaise: o.reconciliationHoldPaise,
      pendingPaise: o.pendingPaise,
    },
    orderStatusBreakdown,
    revenueTrend: revenueTrendRows.map((row) => ({
      date: row._id,
      revenuePaise: row.revenuePaise,
      orders: row.orders,
    })),
    recentOrders: recentOrdersRaw.map((doc) => ({
      ...toOrderDto(doc),
      customer:
        doc.user && typeof doc.user === 'object' && doc.user._id
          ? {
              id: doc.user._id.toString(),
              name: doc.user.name,
              email: doc.user.email,
            }
          : null,
      needsReconciliation:
        doc.paymentStatus === 'paid' && Boolean(doc.fulfillmentIssue),
    })),
    lowStockProducts: lowStockProductsRaw.map((prod) => ({
      id: prod._id.toString(),
      name: prod.name,
      category: prod.category,
      stock: prod.stock,
      pricePaise: prod.pricePaise,
      imageUrl: prod.images?.[0]?.url || '',
      ownerName: prod.owner?.name || '—',
    })),
  });
}

/**
 * GET /api/stats/sales — Sales Person (or Admin inspecting own seller attribution).
 * Uses `$unwind` + seller `$match` so mixed-seller orders ONLY attribute the
 * authenticated seller's owned line-item snapshots.
 */
export async function getSalesStats(req, res) {
  const sellerId = req.user._id;
  const sellerIdStr = sellerId.toString();
  const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);

  const [
    productFacet,
    orderSummaryFacet,
    salesLineFacet,
    salesTrendRows,
    recentOrdersRaw,
    lowStockProductsRaw,
  ] = await Promise.all([
    Product.aggregate([
      { $match: { owner: sellerId } },
      {
        $group: {
          _id: null,
          total: { $sum: 1 },
          active: { $sum: { $cond: ['$isActive', 1, 0] } },
          inactive: { $sum: { $cond: ['$isActive', 0, 1] } },
          totalStock: {
            $sum: { $cond: ['$isActive', '$stock', 0] },
          },
          lowStock: {
            $sum: {
              $cond: [
                {
                  $and: [
                    '$isActive',
                    { $gt: ['$stock', 0] },
                    { $lte: ['$stock', LOW_STOCK_THRESHOLD] },
                  ],
                },
                1,
                0,
              ],
            },
          },
          outOfStock: {
            $sum: {
              $cond: [
                { $and: ['$isActive', { $eq: ['$stock', 0] }] },
                1,
                0,
              ],
            },
          },
        },
      },
    ]),
    Order.aggregate([
      { $match: { 'items.owner': sellerId } },
      {
        $group: {
          _id: null,
          total: { $sum: 1 },
          paid: { $sum: { $cond: [{ $eq: ['$paymentStatus', 'paid'] }, 1, 0] } },
          pending: {
            $sum: { $cond: [{ $eq: ['$paymentStatus', 'pending'] }, 1, 0] },
          },
          reconciliationRequired: {
            $sum: {
              $cond: [
                {
                  $and: [
                    { $eq: ['$paymentStatus', 'paid'] },
                    { $ne: ['$fulfillmentIssue', ''] },
                  ],
                },
                1,
                0,
              ],
            },
          },
        },
      },
    ]),
    Order.aggregate([
      {
        $match: {
          'items.owner': sellerId,
          paymentStatus: 'paid',
          'payment.signatureVerified': true,
        },
      },
      { $unwind: '$items' },
      { $match: { 'items.owner': sellerId } },
      {
        $group: {
          _id: null,
          unitsSold: { $sum: '$items.quantity' },
          verifiedPaidRevenuePaise: { $sum: '$items.lineTotalPaise' },
          fulfilledRevenuePaise: {
            $sum: {
              $cond: [
                { $eq: ['$fulfillmentIssue', ''] },
                '$items.lineTotalPaise',
                0,
              ],
            },
          },
          reconciliationHoldRevenuePaise: {
            $sum: {
              $cond: [
                { $ne: ['$fulfillmentIssue', ''] },
                '$items.lineTotalPaise',
                0,
              ],
            },
          },
        },
      },
    ]),
    Order.aggregate([
      {
        $match: {
          'items.owner': sellerId,
          paymentStatus: 'paid',
          'payment.signatureVerified': true,
          createdAt: { $gte: thirtyDaysAgo },
        },
      },
      { $unwind: '$items' },
      { $match: { 'items.owner': sellerId } },
      {
        $group: {
          _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } },
          revenuePaise: { $sum: '$items.lineTotalPaise' },
          units: { $sum: '$items.quantity' },
        },
      },
      { $sort: { _id: 1 } },
    ]),
    Order.find({ 'items.owner': sellerId }).sort({ createdAt: -1 }).limit(6),
    Product.find({
      owner: sellerId,
      isActive: true,
      stock: { $lte: LOW_STOCK_THRESHOLD },
    })
      .sort({ stock: 1, updatedAt: -1 })
      .limit(8),
  ]);

  const p = productFacet[0] || {
    total: 0,
    active: 0,
    inactive: 0,
    totalStock: 0,
    lowStock: 0,
    outOfStock: 0,
  };
  const o = orderSummaryFacet[0] || {
    total: 0,
    paid: 0,
    pending: 0,
    reconciliationRequired: 0,
  };
  const s = salesLineFacet[0] || {
    unitsSold: 0,
    verifiedPaidRevenuePaise: 0,
    fulfilledRevenuePaise: 0,
    reconciliationHoldRevenuePaise: 0,
  };

  return sendSuccess(res, 200, {
    lowStockThreshold: LOW_STOCK_THRESHOLD,
    products: {
      total: p.total,
      active: p.active,
      inactive: p.inactive,
      totalStock: p.totalStock,
      lowStock: p.lowStock,
      outOfStock: p.outOfStock,
    },
    orders: {
      total: o.total,
      paid: o.paid,
      pending: o.pending,
      reconciliationRequired: o.reconciliationRequired,
    },
    sales: {
      currency: 'INR',
      unitsSold: s.unitsSold,
      verifiedPaidRevenuePaise: s.verifiedPaidRevenuePaise,
      fulfilledRevenuePaise: s.fulfilledRevenuePaise,
      reconciliationHoldRevenuePaise: s.reconciliationHoldRevenuePaise,
    },
    revenueTrend: salesTrendRows.map((row) => ({
      date: row._id,
      revenuePaise: row.revenuePaise,
      units: row.units,
    })),
    recentOrders: recentOrdersRaw.map((doc) => toSellerOrderDto(doc, sellerIdStr)),
    lowStockProducts: lowStockProductsRaw.map((prod) => ({
      id: prod._id.toString(),
      name: prod.name,
      category: prod.category,
      stock: prod.stock,
      pricePaise: prod.pricePaise,
      imageUrl: prod.images?.[0]?.url || '',
    })),
  });
}

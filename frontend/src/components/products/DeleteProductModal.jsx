import React from 'react';
import { Button, Modal } from '../ui';

export function DeleteProductModal({
  product,
  deleting = false,
  onClose,
  onConfirm,
}) {
  return (
    <Modal
      open={Boolean(product)}
      onClose={deleting ? undefined : onClose}
      title="Remove Product"
      description="This action hides the product from the public storefront."
      size="sm"
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={deleting}>
            Cancel
          </Button>
          <Button
            variant="danger"
            loading={deleting}
            onClick={() => onConfirm?.(product)}
          >
            Remove Product
          </Button>
        </>
      }
    >
      <p className="text-supporting text-tide-muted">
        Are you sure you want to remove{' '}
        <span className="font-semibold text-tide-text">{product?.name}</span>?
        TIDE performs a soft delete so existing order history and receipts remain
        intact.
      </p>
    </Modal>
  );
}

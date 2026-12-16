import {
  validateAdjustmentPayloadSchema,
  validateCategoryPayloadSchema,
  validatePurchasePayloadSchema,
  validateReturnPayloadSchema,
  validateSalePayloadSchema
} from "../validators/schemas.js";
import {
  computeValidatedAdjustment,
  computeValidatedPurchase,
  computeValidatedReturn,
  computeValidatedSale
} from "../services/transactionService.js";
function validateSaleController(req, res, next) {
  try {
    const parsed = validateSalePayloadSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "Invalid sale details.", details: parsed.error.flatten() });
      return;
    }
    if (parsed.data.product.ownerId !== req.user.uid) {
      res.status(403).json({ error: "Forbidden: You do not own this product." });
      return;
    }
    const result = computeValidatedSale({
      ...parsed.data,
      product: parsed.data.product
    });
    res.json(result);
  } catch (err) {
    next(err);
  }
}
function validateReturnController(req, res, next) {
  try {
    const parsed = validateReturnPayloadSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "Invalid sales return payload.", details: parsed.error.flatten() });
      return;
    }
    const uid = req.user.uid;
    if (parsed.data.sale.ownerId !== uid || parsed.data.product.ownerId !== uid) {
      res.status(403).json({ error: "Forbidden: Sale or product ownership mismatch." });
      return;
    }
    const result = computeValidatedReturn({
      ...parsed.data,
      sale: parsed.data.sale,
      product: parsed.data.product
    });
    res.json(result);
  } catch (err) {
    next(err);
  }
}
function validatePurchaseController(req, res, next) {
  try {
    const parsed = validatePurchasePayloadSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "Invalid purchase order details.", details: parsed.error.flatten() });
      return;
    }
    const uid = req.user.uid;
    if (parsed.data.product.ownerId !== uid || parsed.data.supplier.ownerId !== uid) {
      res.status(403).json({ error: "Forbidden: Product or supplier ownership mismatch." });
      return;
    }
    const result = computeValidatedPurchase({
      ...parsed.data,
      product: parsed.data.product,
      supplier: parsed.data.supplier
    });
    res.json(result);
  } catch (err) {
    next(err);
  }
}
function validateAdjustmentController(req, res, next) {
  try {
    const parsed = validateAdjustmentPayloadSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "Invalid stock adjustment details.", details: parsed.error.flatten() });
      return;
    }
    if (parsed.data.product.ownerId !== req.user.uid) {
      res.status(403).json({ error: "Forbidden: Product ownership mismatch." });
      return;
    }
    const result = computeValidatedAdjustment({
      ...parsed.data,
      product: parsed.data.product
    });
    res.json(result);
  } catch (err) {
    next(err);
  }
}
function validateCategoryController(req, res) {
  const parsed = validateCategoryPayloadSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid category payload.", details: parsed.error.flatten() });
    return;
  }
  res.json({
    ...parsed.data,
    code: parsed.data.code.toUpperCase()
  });
}
export {
  validateAdjustmentController,
  validateCategoryController,
  validatePurchaseController,
  validateReturnController,
  validateSaleController
};

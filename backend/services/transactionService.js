import dayjs from "dayjs";
import { round2 } from "../utils/math.js";
function computeValidatedSale(params) {
  const { product, quantity, unitPrice, customerName, channel, saleDate, notes } = params;
  if (quantity > product.currentStock) {
    throw Object.assign(
      new Error(
        `Insufficient stock. Available: ${product.currentStock} ${product.unit}, requested: ${quantity}.`
      ),
      { status: 400 }
    );
  }
  const totalRevenue = round2(quantity * unitPrice);
  const totalCost = round2(quantity * product.costPrice);
  const profit = round2(totalRevenue - totalCost);
  const newStock = product.currentStock - quantity;
  const invoiceNumber = `INV-${dayjs(saleDate).format("YYMMDD")}-${Math.floor(1e3 + Math.random() * 9e3)}`;
  return {
    invoiceNumber,
    totalRevenue,
    profit,
    previousStock: product.currentStock,
    newStock,
    unitCost: product.costPrice,
    customerName: customerName || "Walk-in Customer",
    channel,
    saleDate: dayjs(saleDate).format("YYYY-MM-DD"),
    notes,
    lowStockTriggered: newStock <= product.reorderLevel
  };
}
function computeValidatedReturn(params) {
  const { sale, product, alreadyReturnedQty, quantity, restockToInventory, reason, returnDate } = params;
  if (sale.productId !== product.id) {
    throw Object.assign(new Error("Sale record does not match the specified product."), {
      status: 400
    });
  }
  const maxReturnable = Math.max(0, sale.quantity - alreadyReturnedQty);
  if (quantity > maxReturnable) {
    throw Object.assign(
      new Error(
        `Return quantity (${quantity}) exceeds remaining returnable units (${maxReturnable}) for invoice ${sale.invoiceNumber}.`
      ),
      { status: 400 }
    );
  }
  const refundAmount = round2(quantity * sale.unitPrice);
  const previousStock = product.currentStock;
  const newStock = restockToInventory ? previousStock + quantity : previousStock;
  const normalizedDate = dayjs(returnDate).format("YYYY-MM-DD");
  const returnNumber = `RET-${dayjs(normalizedDate).format("YYMMDD")}-${Math.floor(1e3 + Math.random() * 9e3)}`;
  return {
    returnNumber,
    refundAmount,
    previousStock,
    newStock,
    restockToInventory,
    reason,
    returnDate: normalizedDate
  };
}
function computeValidatedPurchase(params) {
  const { product, supplier, quantity, unitCost, status, orderDate, notes } = params;
  const totalCost = round2(quantity * unitCost);
  const normalizedOrderDate = dayjs(orderDate).format("YYYY-MM-DD");
  const expectedDate = dayjs(normalizedOrderDate).add(supplier.leadTimeDays || product.leadTimeDays || 7, "day").format("YYYY-MM-DD");
  const receivedDate = status === "received" ? normalizedOrderDate : "";
  const newStock = status === "received" ? product.currentStock + quantity : product.currentStock;
  const orderNumber = `PO-${dayjs(normalizedOrderDate).format("YYMMDD")}-${Math.floor(1e3 + Math.random() * 9e3)}`;
  return {
    orderNumber,
    totalCost,
    orderDate: normalizedOrderDate,
    expectedDate,
    receivedDate,
    previousStock: product.currentStock,
    newStock,
    notes,
    overstockWarning: newStock > product.maxStockLevel
  };
}
function computeValidatedAdjustment(params) {
  const { product, type, quantity, reason, movementDate } = params;
  const quantityChange = type === "adjustment_out" ? -quantity : quantity;
  const newStock = product.currentStock + quantityChange;
  if (newStock < 0) {
    throw Object.assign(
      new Error(`Adjustment would result in negative stock. Current stock: ${product.currentStock}.`),
      { status: 400 }
    );
  }
  return {
    quantityChange,
    previousStock: product.currentStock,
    newStock,
    reason,
    movementDate: dayjs(movementDate).format("YYYY-MM-DD")
  };
}
export {
  computeValidatedAdjustment,
  computeValidatedPurchase,
  computeValidatedReturn,
  computeValidatedSale
};

export const SCHEMA_LIMITS = Object.freeze({
  idMax: 128,
  skuMax: 64,
  nameMax: 160,
  supplierNameMax: 140,
  categoryMax: 80,
  categoryCodeMax: 24,
  categoryDescMax: 300,
  unitMax: 32,
  locationMax: 80,
  imageUrlMax: 500,
  notesMax: 500,
  supplierNotesMax: 600,
  reasonMax: 260,
  emailMax: 180,
  phoneMax: 40,
  addressMax: 260,
  paymentTermsMax: 80,
  businessNameMax: 140,
  displayNameMax: 120,
  departmentMax: 80,
  auditSummaryMax: 320,
});

export const ID_REGEX = /^[a-zA-Z0-9_-]+$/;
export const SKU_REGEX = /^[A-Za-z0-9_-]+$/;

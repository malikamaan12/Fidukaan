import { sqliteTable, text, integer, index, primaryKey } from 'drizzle-orm/sqlite-core';
export const shopProductVersions = sqliteTable('shop_product_versions', {
  skuKey: text('sku_key').notNull(),
  revision: integer('revision').notNull(),
  sku: text('sku').notNull(),
  template: text('template').notNull(),
  nameEn: text('name_en').notNull(),
  nameAr: text('name_ar').notNull(),
  descriptionEn: text('description_en').notNull(),
  descriptionAr: text('description_ar').notNull(),
  unitMinor: integer('unit_minor').notNull(),
  setupMinor: integer('setup_minor').notNull(),
  active: integer('active').notNull(),
  imageKey: text('image_key'),
  featured: integer('featured').notNull().default(0),
  quoteRevision: integer('quote_revision'),
  updatedAt: integer('updated_at').notNull()
}, table => [
  primaryKey({columns: [table.skuKey, table.revision]}),
  index('shop_product_photo').on(table.imageKey, table.active)
]);

// The cover stays on the version. Each extra position is a photo or the underlying template image.
export const shopProductGallery = sqliteTable('shop_product_gallery', {
  skuKey: text('sku_key').notNull(),
  revision: integer('revision').notNull(),
  position: integer('position').notNull(),
  imageKey: text('image_key')
}, table => [
  primaryKey({columns:[table.skuKey,table.revision,table.position]}),
  index('shop_gallery_photo').on(table.imageKey)
]);

export const enquiries = sqliteTable('enquiries', {
 id: text('id').primaryKey(), name: text('name').notNull(), email: text('email').notNull(), service: text('service').notNull(), details: text('details').notNull(), language: text('language').notNull(), design: text('design').notNull().default(''), fileKey: text('file_key'), fileName: text('file_name'), status: text('status').notNull().default('new'), notes: text('notes').notNull().default(''), createdAt: integer('created_at').notNull()
});
export const quotes = sqliteTable('quotes', {
 id: text('id').primaryKey(), enquiryId: text('enquiry_id').notNull(), currency: text('currency').notNull().default('QAR'), items: text('items').notNull(), terms: text('terms').notNull().default(''), status: text('status').notNull().default('draft'), createdAt: integer('created_at').notNull(), language: text('language').notNull().default('en'), validUntil: text('valid_until').notNull().default(''), deliveryMinor: integer('delivery_minor').notNull().default(0), revisionOf: text('revision_of'),
 printStage: text('print_stage').notNull().default('queued'), printReadyDate: text('print_ready_date').notNull().default(''),
 printUpdatedAt: integer('print_updated_at').notNull().default(0), printRevision: integer('print_revision').notNull().default(0)
});

export const quoteDeliveries = sqliteTable('quote_deliveries', {
 id: text('id').primaryKey(), quoteId: text('quote_id').notNull().unique(), tokenHash: text('token_hash').notNull().unique(), status: text('status').notNull(), createdAt: integer('created_at').notNull(), expiresAt: integer('expires_at').notNull(), sentAt: integer('sent_at'), respondedAt: integer('responded_at'), providerId: text('provider_id').notNull().default(''),
 changeRequest: text('change_request')
}, table => [index('quote_deliveries_status_expiry').on(table.status, table.expiresAt)]);

export const quoteReminders = sqliteTable('quote_reminders', {
  quoteId: text('quote_id').primaryKey(),
  tokenHash: text('token_hash').notNull().unique(),
  status: text('status').notNull(),
  attemptedAt: integer('attempted_at').notNull(),
  sentAt: integer('sent_at'),
  providerId: text('provider_id'),
  attempts: integer('attempts').notNull().default(1),
  gatewayScope: text('gateway_scope'),
  mailTemplate: text('mail_template')
});

export const quoteReminderRuns = sqliteTable('quote_reminder_runs', {
  id: integer('id').primaryKey(),
  checkedAt: integer('checked_at').notNull(),
  status: text('status').notNull(),
  sent: integer('sent').notNull(),
  uncertain: integer('uncertain').notNull(),
  failed: integer('failed').notNull().default(0)
});

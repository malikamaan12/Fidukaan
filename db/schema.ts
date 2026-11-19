import { sqliteTable, text, integer } from 'drizzle-orm/sqlite-core';
export const enquiries = sqliteTable('enquiries', {
 id: text('id').primaryKey(), name: text('name').notNull(), email: text('email').notNull(), service: text('service').notNull(), details: text('details').notNull(), language: text('language').notNull(), design: text('design').notNull().default(''), fileKey: text('file_key'), fileName: text('file_name'), status: text('status').notNull().default('new'), notes: text('notes').notNull().default(''), createdAt: integer('created_at').notNull()
});
export const quotes = sqliteTable('quotes', {
 id: text('id').primaryKey(), enquiryId: text('enquiry_id').notNull(), currency: text('currency').notNull().default('QAR'), items: text('items').notNull(), terms: text('terms').notNull().default(''), status: text('status').notNull().default('draft'), createdAt: integer('created_at').notNull(), language: text('language').notNull().default('en'), validUntil: text('valid_until').notNull().default(''), deliveryMinor: integer('delivery_minor').notNull().default(0), revisionOf: text('revision_of')
});

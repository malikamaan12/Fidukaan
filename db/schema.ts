import {sql} from 'drizzle-orm';
import { sqliteTable, blob, text, integer, index, primaryKey, uniqueIndex, check } from 'drizzle-orm/sqlite-core';
export const vendorTerms=sqliteTable('vendor_terms',{
  partnerId:text('partner_id').primaryKey().notNull(),
  feeBps:integer('fee_bps').notNull(),
  revision:integer('revision').notNull()
},t=>[
  check('vendor_terms_fee_bps',sql`${t.feeBps} BETWEEN 0 AND 10000`)
]);
export const paymentSettings=sqliteTable('payment_settings',{
  id:integer('id').primaryKey(),beneficiary:text('beneficiary').notNull(),
  fawran:text('fawran').notNull(),iban:text('iban').notNull(),
  tapEnabled:integer('tap_enabled').notNull(),fawranEnabled:integer('fawran_enabled').notNull(),
  ibanEnabled:integer('iban_enabled').notNull(),qrEnabled:integer('qr_enabled').notNull(),
  qrKey:text('qr_key'),qrType:text('qr_type'),qrImage:blob('qr_image'),
  revision:integer('revision').notNull(),updatedAt:integer('updated_at').notNull(),updatedBy:text('updated_by').notNull()
},t=>[check('payment_settings_singleton',sql`${t.id}=1`)]);
export const paymentSettingsHistory=sqliteTable('payment_settings_history',{
  revision:integer('revision').primaryKey(),changedFields:text('changed_fields').notNull(),
  changedAt:integer('changed_at').notNull(),changedBy:text('changed_by').notNull()
});
export const dukaanCheckout=sqliteTable('dukaan_checkout',{
  purchase:text('purchase').primaryKey().notNull(),attempt:text('attempt').notNull().unique(),
  total:integer('total').notNull(),merchant:text('merchant').notNull(),charge:text('charge').unique(),
  method:text('method').notNull().default('tap'),submittedRef:text('submitted_ref'),checkedBy:text('checked_by'),
  startedAt:integer('started_at').notNull(),capturedAt:integer('captured_at')
});
export const vendorProducts=sqliteTable('vendor_products',{
  brandReviewed:integer('brand_reviewed').notNull().default(0),
  photos:text('photos').notNull().default('[]'),
  id:text('id').primaryKey().notNull(),
  partnerId:text('partner_id').notNull(),
  sku:text('sku').notNull(),
  nameEn:text('name_en').notNull(),
  nameAr:text('name_ar').notNull(),
  descriptionEn:text('description_en').notNull(),
  descriptionAr:text('description_ar').notNull(),
  price:integer('price').notNull(),
  stock:integer('stock').notNull(),
  state:text('state').notNull(),
  review:text('review').notNull(),
  feeBps:integer('fee_bps'),
  revision:integer('revision').notNull(),
  updatedAt:integer('updated_at').notNull()
},t=>[
  uniqueIndex('vendor_code').on(t.partnerId,t.sku),
  index('vendor_review').on(t.state,t.updatedAt),
  check('vendor_products_price',sql`${t.price}>0`),
  check('vendor_products_stock',sql`${t.stock}>=0`),
  check('vendor_products_fee_bps',sql`${t.feeBps} BETWEEN 0 AND 10000`)
]);
export const vendorContacts=sqliteTable('vendor_contacts',{
  id:text('id').primaryKey().notNull(),
  partnerId:text('partner_id').notNull(),
  name:text('name').notNull(),
  email:text('email').notNull(),
  emailKey:text('email_key').notNull(),
  createdAt:integer('created_at').notNull()
},t=>[
  uniqueIndex('vendor_contact_key').on(t.partnerId,t.emailKey)
]);
export const vendorOrders=sqliteTable('vendor_orders',{
  id:text('id').primaryKey().notNull(),
  requestKey:text('request_key').notNull(),
  source:text('source').notNull(),
  partnerId:text('partner_id').notNull(),
  productId:text('product_id'),
  sku:text('sku').notNull(),
  title:text('title').notNull(),
  quantity:integer('quantity').notNull(),
  unit:integer('unit').notNull(),
  setup:integer('setup').notNull(),
  rule:text('rule').notNull(),
  earning:integer('earning').notNull(),
  customer:text('customer').notNull(),
  email:text('email').notNull(),
  emailKey:text('email_key').notNull(),
  instructions:text('instructions').notNull(),
  state:text('state').notNull(),
  paymentRef:text('payment_ref'),
  lines:text('lines'),
  shipping:integer('shipping').notNull().default(0),
  shippingRefunded:integer('shipping_refunded').notNull().default(0),
  revision:integer('revision').notNull(),
  createdAt:integer('created_at').notNull(),
  updatedAt:integer('updated_at').notNull()
},t=>[
  uniqueIndex('vendor_retry').on(t.requestKey),
  uniqueIndex('vendor_payment').on(t.paymentRef),
  index('vendor_owner').on(t.partnerId,t.createdAt),
  index('vendor_buyer').on(t.emailKey,t.createdAt),
  check('vendor_orders_quantity',sql`${t.quantity}>0`)
]);
export const vendorRefunds=sqliteTable('vendor_refunds',{
  reference:text('reference').primaryKey().notNull(),
  orderId:text('order_id').notNull(),
  amount:integer('amount').notNull(),
  reversed:integer('reversed').notNull(),
  shipping:integer('shipping').notNull(),
  lines:text('lines').notNull(),
  reason:text('reason').notNull(),
  actor:text('actor').notNull(),
  createdAt:integer('created_at').notNull()
},t=>[index('vendor_refund_order').on(t.orderId,t.createdAt)]);
export const vendorEvents=sqliteTable('vendor_events',{
  id:text('id').primaryKey().notNull(),
  subject:text('subject').notNull(),
  actor:text('actor').notNull(),
  action:text('action').notNull(),
  detail:text('detail').notNull(),
  createdAt:integer('created_at').notNull()
},t=>[
  index('vendor_timeline').on(t.subject,t.createdAt)
]);
export const guideSchedule=sqliteTable('guide_schedule',{
  id:integer('id').primaryKey(),enabled:integer('enabled').notNull().default(1),launchDay:text('launch_day').notNull()
});
export const guidePublications=sqliteTable('guide_publications',{
  day:text('day').notNull(),slot:integer('slot').notNull(),attempt:integer('attempt').notNull().default(0),
  lease:text('lease'),leaseUntil:integer('lease_until').notNull().default(0),result:text('result').notNull().default('pending'),
  updatedAt:integer('updated_at').notNull(),publishedAt:integer('published_at'),visible:integer('visible').notNull().default(1),
  slug:text('slug').unique(),title:text('title').unique(),titleAr:text('title_ar').unique(),
  topic:text('topic'),preview:text('preview'),content:text('content')
},t=>[primaryKey({columns:[t.day,t.slot]}),index('guide_visible').on(t.visible,t.day,t.slot).where(sql`published_at is not null`),
  index('guide_recent').on(t.topic,t.publishedAt)]);
export const shopActivity = sqliteTable('shop_activity', {
 day:text('day').notNull(),language:text('language').notNull(),metric:text('metric').notNull(),count:integer('count').notNull()
},t=>[primaryKey({columns:[t.day,t.language,t.metric]})]);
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
  salePriceMinor: integer('sale_price_minor'),
  necklaceRatesMinor: text('necklace_rates_minor'),
  necklaceOptions: text('necklace_options'),
  categoryPath: text('category_path'),
  printDetails: text('print_details'),
  merchandising: text('merchandising'),
  galleryJson: text('gallery_json'),
  clearance: integer('clearance').notNull().default(0),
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

export const shopCatalogueTaxonomy = sqliteTable('shop_catalogue_taxonomy', {
  id: integer('id').primaryKey(),
  revision: integer('revision').notNull(),
  categories: text('categories').notNull()
});

export const shopCatalogueMoves = sqliteTable('shop_catalogue_moves', {
  id: text('id').primaryKey(),
  createdAt: integer('created_at').notNull(),
  destination: text('destination').notNull(),
  movedCount: integer('moved_count').notNull(),
  unchangedCount: integer('unchanged_count').notNull(),
  undoneAt: integer('undone_at')
}, t => [index('catalogue_moves_date').on(t.createdAt, t.id)]);

export const shopCatalogueMoveItems = sqliteTable('shop_catalogue_move_items', {
  moveId: text('move_id').notNull().references(() => shopCatalogueMoves.id),
  skuKey: text('sku_key').notNull(),
  sku: text('sku').notNull(),
  nameEn: text('name_en').notNull(),
  nameAr: text('name_ar').notNull(),
  fromPath: text('from_path').notNull(),
  movedRevision: integer('moved_revision').notNull(),
  undoneRevision: integer('undone_revision')
}, t => [
  primaryKey({columns: [t.moveId, t.skuKey]}),
  uniqueIndex('catalogue_item_move_revision').on(t.skuKey, t.movedRevision),
  index('catalogue_item_undo_revision').on(t.skuKey, t.undoneRevision)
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

// An active listing makes its font available to its current and historical proofs.
export const shopNecklaceFonts = sqliteTable('shop_necklace_fonts', {
  fontKey:text('font_key').primaryKey()
});

export const shopNecklaceChainAssets = sqliteTable('shop_necklace_chain_assets', {
  kind:text('kind').notNull(),
  assetKey:text('asset_key').notNull()
},table=>[primaryKey({columns:[table.kind,table.assetKey]})]);

export const shopChainStock = sqliteTable('shop_chain_stock', {
  skuKey:text('sku_key').notNull(),
  combinationKey:text('combination_key').notNull(),
  quantity:integer('quantity'),
  lowThreshold:integer('low_threshold'),
  state:integer('state').notNull()
}, t=>[primaryKey({columns:[t.skuKey,t.combinationKey]}),
  check('chain_stock_count_range',sql`${t.quantity} IS NULL OR (typeof(${t.quantity})='integer' AND ${t.quantity} BETWEEN 0 AND 1000000)`),
  check('chain_stock_state',sql`${t.state} IN (-1,0,1)`)]);

export const shopChainAlerts = sqliteTable('shop_chain_alerts', {
  id:text('id').primaryKey(), source:text('source').notNull(), skuKey:text('sku_key').notNull(), combinationKey:text('combination_key').notNull(),
  kind:text('kind').notNull(), quantity:integer('quantity').notNull(), lowThreshold:integer('low_threshold'),
  catalogueRevision:integer('catalogue_revision').notNull(), createdAt:integer('created_at').notNull(), readAt:integer('read_at'),
  mailState:text('mail_state').notNull().default('pending'), attempts:integer('attempts').notNull().default(0),
  attemptedAt:integer('attempted_at'), nextAttemptAt:integer('next_attempt_at').notNull().default(0),
  sentAt:integer('sent_at'), providerId:text('provider_id'), gatewayScope:text('gateway_scope'), mailPayload:text('mail_payload')
}, t=>[uniqueIndex('chain_alert_crossing').on(t.source,t.skuKey,t.combinationKey),
  index('chain_alert_history').on(t.createdAt,t.id),index('chain_alert_unread').on(t.readAt),
  index('chain_alert_tuple_date').on(t.skuKey,t.combinationKey,t.createdAt,t.id),
  index('chain_alert_mail_due').on(t.mailState,t.nextAttemptAt,t.createdAt)]);

export const shopChainRestocks = sqliteTable('shop_chain_restocks', {
  requestId:text('request_id').primaryKey(), skuKey:text('sku_key').notNull(), combinationKey:text('combination_key').notNull(),
  added:integer('added').notNull(), resultQuantity:integer('result_quantity').notNull(), createdAt:integer('created_at').notNull()
}, t=>[index('chain_restock_tuple_date').on(t.skuKey,t.combinationKey,t.createdAt,t.requestId)]);

export const shopChainMovements = sqliteTable('shop_chain_movements', {
  id:integer('id').primaryKey({autoIncrement:true}),
  skuKey:text('sku_key').notNull(), combinationKey:text('combination_key').notNull(),
  kind:text('kind').notNull(), source:text('source').notNull(), change:integer('change'), balance:integer('balance'),
  createdAt:integer('created_at').notNull(), quoteId:text('quote_id'), catalogueRevision:integer('catalogue_revision').notNull()
}, t=>[uniqueIndex('chain_movement_source').on(t.skuKey,t.combinationKey,t.source),
  index('chain_movement_history').on(t.skuKey,t.combinationKey,t.id),
  index('chain_movement_date').on(t.skuKey,t.combinationKey,t.createdAt),
  index('chain_movement_kind').on(t.skuKey,t.combinationKey,t.kind,t.id),
  index('chain_movement_closed').on(t.skuKey,t.combinationKey).where(sql`${t.kind}='tracking_ended'`)]);

export const partnerAccounts = sqliteTable('partner_accounts', {
  id: text('id').primaryKey(),
  userId: text('user_id').unique(),
  email: text('email').notNull(),
  emailKey: text('email_key').notNull().unique(),
  name: text('name').notNull(),
  role: text('role').notNull(),
  company: text('company').notNull().default(''),
  phone: text('phone').notNull().default(''),
  website: text('website').notNull().default(''),
  locale: text('locale').notNull().default('en'),
  payoutMethod: text('payout_method').notNull().default('contact'),
  payoutContact: text('payout_contact').notNull().default(''),
  status: text('status').notNull().default('pending'),
  code: text('code').notNull().unique(),
  defaultBps: integer('default_bps').notNull().default(0),
  revision: integer('revision').notNull().default(1),
  createdAt: integer('created_at').notNull(),
  updatedAt: integer('updated_at').notNull()
}, t=>[index('partner_account_status').on(t.status,t.createdAt)]);

export const partnerLogins = sqliteTable('partner_logins', {
  partnerId:text('partner_id').primaryKey().references(()=>partnerAccounts.id,{onDelete:'cascade'}),
  username:text('username').notNull().unique(),
  salt:text('salt').notNull(),
  digest:text('digest').notNull(),
  version:integer('version').notNull(),
  updated:integer('updated').notNull()
});
export const partnerSessions = sqliteTable('partner_sessions', {
  token:text('token').primaryKey(),
  partnerId:text('partner_id').notNull().references(()=>partnerLogins.partnerId,{onDelete:'cascade'}),
  version:integer('version').notNull(),
  expires:integer('expires').notNull()
},t=>[index('partner_sessions_account').on(t.partnerId),index('partner_sessions_expiry').on(t.expires)]);

export const partnerRates = sqliteTable('partner_rates', {
  partnerId: text('partner_id').notNull(),
  skuKey: text('sku_key').notNull(),
  kind: text('kind').notNull(),
  value: integer('value').notNull()
}, t=>[primaryKey({columns:[t.partnerId,t.skuKey]})]);

export const partnerPayoutRequests = sqliteTable('partner_payout_requests', {
  id: text('id').primaryKey(),
  partnerId: text('partner_id').notNull(),
  requestKey: text('request_key').notNull(),
  amountMinor: integer('amount_minor').notNull(),
  status: text('status').notNull(),
  payoutMethod: text('payout_method').notNull(),
  payoutContact: text('payout_contact').notNull(),
  requestedAt: integer('requested_at').notNull(),
  approvedAt: integer('approved_at'),
  declinedAt: integer('declined_at'),
  declineReason: text('decline_reason').notNull().default('')
}, t=>[
  uniqueIndex('partner_request_retry').on(t.partnerId,t.requestKey),
  index('partner_requests_account_date').on(t.partnerId,t.requestedAt),
  index('partner_requests_status_date').on(t.status,t.requestedAt)
]);

export const payoutNotifications = sqliteTable('payout_notifications', {
  requestId: text('request_id').notNull(),
  event: text('event').notNull(),
  partnerId: text('partner_id').notNull(),
  partnerName: text('partner_name').notNull(),
  recipient: text('recipient').notNull(),
  locale: text('locale').notNull(),
  amountMinor: integer('amount_minor').notNull(),
  availableMinor: integer('available_minor').notNull(),
  reservedMinor: integer('reserved_minor').notNull(),
  paidMinor: integer('paid_minor').notNull(),
  reason: text('reason').notNull().default(''),
  reference: text('reference').notNull().default(''),
  createdAt: integer('created_at').notNull(),
  readAt: integer('read_at'),
  mailState: text('mail_state').notNull().default('pending'),
  attempts: integer('attempts').notNull().default(0),
  attemptedAt: integer('attempted_at'),
  nextAttemptAt: integer('next_attempt_at').notNull().default(0),
  gatewayScope: text('gateway_scope'),
  mailPayload: text('mail_payload'),
  providerId: text('provider_id'),
  sentAt: integer('sent_at')
}, t=>[
  primaryKey({columns:[t.requestId,t.event]}),
  index('payout_notice_partner_feed').on(t.partnerId,t.createdAt),
  index('payout_notice_event_date').on(t.event,t.createdAt),
  index('payout_notice_delivery').on(t.mailState,t.nextAttemptAt)
]);

export const partnerEntries = sqliteTable('partner_entries', {
  id: text('id').primaryKey(),
  partnerId: text('partner_id').notNull(),
  kind: text('kind').notNull(),
  amountMinor: integer('amount_minor').notNull(),
  enquiryId: text('enquiry_id').unique(),
  quoteId: text('quote_id'),
  reference: text('reference').notNull(),
  referenceKey: text('reference_key'),
  requestKey: text('request_key'),
  payoutRequestId: text('payout_request_id'),
  adjustsEntryId: text('adjusts_entry_id'),
  adjustmentAfterMinor: integer('adjustment_after_minor'),
  adjustmentReason: text('adjustment_reason'),
  actorId: text('actor_id'),
  lines: text('lines'),
  createdAt: integer('created_at').notNull()
}, t=>[
  index('partner_entry_account_date').on(t.partnerId,t.createdAt),
  index('partner_entry_adjustments').on(t.adjustsEntryId),
  uniqueIndex('partner_entry_payout_request').on(t.payoutRequestId),
  uniqueIndex('partner_payout_reference').on(t.partnerId,t.referenceKey),
  uniqueIndex('partner_payout_request').on(t.partnerId,t.requestKey)
]);

export const enquiries = sqliteTable('enquiries', {
 offerId:text('offer_id'), offerSaving:integer('offer_saving'), memberKey:text('member_key'), firstReward:integer('first_reward'),
 id: text('id').primaryKey(), name: text('name').notNull(), email: text('email').notNull(), service: text('service').notNull(), details: text('details').notNull(), language: text('language').notNull(), design: text('design').notNull().default(''), fileKey: text('file_key'), fileName: text('file_name'), status: text('status').notNull().default('new'), notes: text('notes').notNull().default(''), createdAt: integer('created_at').notNull(),
 partnerId: text('partner_id'), partnerCode: text('partner_code'), partnerTerms: text('partner_terms'), partnerEstimateMinor: integer('partner_estimate_minor'),
 directRequestKey: text('direct_request_key'), directRequestHash: text('direct_request_hash')
}, t=>[index('enquiries_partner_date').on(t.partnerId,t.createdAt),uniqueIndex('enquiries_direct_request').on(t.directRequestKey),index('enquiries_created_id').on(t.createdAt,t.id),
 index('enquiries_offer').on(t.offerId,t.memberKey),index('enquiries_member').on(t.memberKey,t.status)]);
export const enquiryArtworkErasures = sqliteTable('enquiry_artwork_erasures', {
  enquiryId: text('enquiry_id').primaryKey(),
  storageKey: text('storage_key'),
  bundle: integer('bundle').notNull(),
  actorId: text('actor_id').notNull(),
  requestedAt: integer('requested_at').notNull(),
  erasedAt: integer('erased_at')
});
export const quotes = sqliteTable('quotes', {
 id: text('id').primaryKey(), enquiryId: text('enquiry_id').notNull(), currency: text('currency').notNull().default('QAR'), items: text('items').notNull(), terms: text('terms').notNull().default(''), status: text('status').notNull().default('draft'), createdAt: integer('created_at').notNull(), language: text('language').notNull().default('en'), validUntil: text('valid_until').notNull().default(''), deliveryMinor: integer('delivery_minor').notNull().default(0), revisionOf: text('revision_of'),
 deliveryDistanceM:integer('delivery_distance_m'),
 chainRequirements:text('chain_requirements'),
 printStage: text('print_stage').notNull().default('queued'), printReadyDate: text('print_ready_date').notNull().default(''),
 printUpdatedAt: integer('print_updated_at').notNull().default(0), printRevision: integer('print_revision').notNull().default(0)
});

export const quoteDeliveries = sqliteTable('quote_deliveries', {
 id: text('id').primaryKey(), quoteId: text('quote_id').notNull().unique(), tokenHash: text('token_hash').notNull().unique(), status: text('status').notNull(), createdAt: integer('created_at').notNull(), expiresAt: integer('expires_at').notNull(), sentAt: integer('sent_at'), respondedAt: integer('responded_at'), providerId: text('provider_id').notNull().default(''),
 changeRequest: text('change_request'),
 attempts: integer('attempts').notNull().default(1),
 attemptedAt: integer('attempted_at'),
 gatewayScope: text('gateway_scope'),
 mailTemplate: text('mail_template'),
 responseSource: text('response_source')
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

export const enquiryWorkflow = sqliteTable('enquiry_workflow', {
 enquiryId:text('enquiry_id').primaryKey().notNull().references(()=>enquiries.id),
 priority:text('priority').notNull().default('normal'),
 followUpOn:text('follow_up_on').notNull().default(''),
 assignedTo:text('assigned_to').notNull().default(''),
 nextAction:text('next_action').notNull().default(''),
 isTest:integer('is_test').notNull().default(0),
 revision:integer('revision').notNull().default(1),
 updatedAt:integer('updated_at').notNull()
},t=>[index('enquiry_workflow_follow_up').on(t.followUpOn,t.priority),
 check('enquiry_workflow_priority',sql`${t.priority} IN ('normal','high','urgent')`),
 check('enquiry_workflow_is_test',sql`${t.isTest} IN (0,1)`)]);

export const adminCsvImports = sqliteTable('admin_csv_imports', {
 id:text('id').primaryKey().notNull(),
 kind:text('kind').notNull(),
 requestHash:text('request_hash').notNull(),
 result:text('result').notNull(),
 createdAt:integer('created_at').notNull(),
 guard:integer('guard').notNull().default(1)
},t=>[check('admin_csv_import_guard',sql`${t.guard} = 1`)]);

// A launch schedule is independent from product publication and pricing history.
export const shopAvailability = sqliteTable('shop_availability', {
 id:integer('id').primaryKey().notNull(),
 revision:integer('revision').notNull().default(1),
 enabled:text('enabled').notNull().default('["print"]'),
 paused:text('paused').notNull().default('[]')
},t=>[check('shop_availability_singleton',sql`${t.id} = 1`)]);

export const shopOffers = sqliteTable('shop_offers', {
 id:text('id').primaryKey().notNull(),
 revision:integer('revision').notNull(), state:text('state').notNull(),
 settings:text('settings').notNull(), updatedAt:integer('updated_at').notNull()
});
export const shopMembers = sqliteTable('shop_members', {
 displayName:text('display_name'),address:text('address'),locale:text('locale').notNull().default('en'),
 marketing:text('marketing').notNull().default('none'),preferenceAt:integer('preference_at'),stopKey:text('stop_key'),
 emailKey:text('email_key').primaryKey().notNull(), invite:text('invite').notNull(),
 invitedBy:text('invited_by'), joinedAt:integer('joined_at').notNull()
},t=>[uniqueIndex('shop_members_invite').on(t.invite),index('shop_members_from').on(t.invitedBy),
 uniqueIndex('members_stop').on(t.stopKey),index('members_consent').on(t.marketing,t.locale)]);
export const shopSignins = sqliteTable('shop_signins', {
 displayName:text('display_name'),linkHash:text('link_hash'),locale:text('locale'),invitation:text('invitation'),
 newsletter:integer('newsletter').notNull().default(0),
 id:text('id').primaryKey().notNull(), emailKey:text('email_key').notNull(), email:text('email').notNull(),
 proof:text('proof'), attempts:integer('attempts').notNull().default(0), client:text('client').notNull(),
 createdAt:integer('created_at').notNull(),expiresAt:integer('expires_at').notNull(), session:text('session')
},t=>[uniqueIndex('shop_signins_session').on(t.session),index('shop_signins_address').on(t.emailKey,t.createdAt),
 index('shop_signins_client').on(t.client,t.createdAt),index('shop_signins_expiry').on(t.expiresAt)]);

export const mailHistory=sqliteTable('mail_history',{
 id:integer('id').primaryKey(),member:text('member').notNull(),status:text('status').notNull(),source:text('source').notNull(),at:integer('at').notNull()
},t=>[index('mail_consent').on(t.member,t.at)]);
export const mailProjects=sqliteTable('mail_projects',{
 id:text('id').primaryKey().notNull(),revision:integer('revision').notNull(),state:text('state').notNull(),
 content:text('content').notNull(),updated:integer('updated').notNull(),due:integer('due'),started:integer('started')
},t=>[index('mail_due').on(t.state,t.due)]);
export const mailQueue=sqliteTable('mail_queue',{
 project:text('project').notNull(),member:text('member').notNull(),state:text('state').notNull(),
 updated:integer('updated').notNull(),receipt:text('receipt'),attempts:integer('attempts').notNull().default(0)
},t=>[primaryKey({columns:[t.project,t.member]}),index('mail_pending').on(t.project,t.state,t.updated)]);
export const visitEvents=sqliteTable('visit_events',{
 id:integer('id').primaryKey(),visitor:text('visitor').notNull(),visit:text('visit').notNull(),
 at:integer('at').notNull(),day:text('day').notNull(),stage:text('stage').notNull(),page:text('page').notNull(),
 language:text('language').notNull(),source:text('source').notNull(),device:text('device').notNull()
},t=>[index('visits_at').on(t.at),index('visits_user').on(t.visitor,t.day),index('visits_session').on(t.visit,t.at)]);

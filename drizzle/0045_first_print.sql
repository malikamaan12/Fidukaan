-- A one-time campaign. Subsequent edits, freezes and deletions belong to Offers.
INSERT INTO shop_offers (id,revision,state,settings,updated_at)
VALUES ('8ecabcff-b967-4c81-844a-3039740a7129',1,'live','{
  "name":["First print free","أول قطعة مجانًا"],
  "method":"delivery","audience":"first","placement":"both","target":"sku",
  "keys":["name-pencil-topper","cookie-coaster","tyre-initial-keyring","cheese-phone-rest","pebble-cable-organiser"],
  "delivery":0,"zones":[{"km":5,"fee":3000},{"km":20,"fee":5000}],
  "setup":true,"once":true,"maxOrder":0,"minimum":0,"cap":0,"code":"","limit":0,
  "from":0,"until":0,"days":[0,1,2,3,4,5,6],"start":null,"end":null
}',unixepoch()*1000) ON CONFLICT(id) DO NOTHING;

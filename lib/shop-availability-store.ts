import {CatalogueError} from './catalogue-error';
import {shopGroups} from './shop-catalogue';
import {activeProduct} from './catalogue-store';

export type Availability = {revision:number; enabled:string[]; paused:string[]};

export async function readAvailability(db:D1Database):Promise<Availability> {
  const row=await db.prepare('SELECT revision,enabled,paused FROM shop_availability WHERE id=1')
    .first<{revision:number;enabled:string;paused:string}>();
  if(!row)throw new Error('Missing shop availability settings');
  const enabled=JSON.parse(row.enabled), paused=JSON.parse(row.paused);
  if(![enabled,paused].every(list=>Array.isArray(list)&&list.every(k=>typeof k==='string')))throw new Error('Invalid availability settings');
  return {revision:row.revision,enabled,paused};
}

export async function saveAvailability(db:D1Database, payload:Record<string,unknown>) {
  const {scope,key,enabled,expectedRevision}=payload;
  if(typeof enabled!=='boolean'||typeof key!=='string'||!key||key.length>128||
      (scope!=='collection'&&scope!=='product')||!Number.isSafeInteger(expectedRevision))
    throw new CatalogueError('invalid_field',400,'availability');
  const collection=scope==='collection';
  if(collection ? !Object.hasOwn(shopGroups,key) : !await activeProduct(db,key))
    throw new CatalogueError('invalid_field',400,'key');
  const policy=await readAvailability(db);
  if(expectedRevision!==policy.revision)throw new CatalogueError('availability_changed',409);
  const property=collection?'enabled':'paused';
  const set=new Set(policy[property]), id=key.toLowerCase();
  if(collection===enabled)set.add(id);
  else set.delete(id);
  policy[property]=Array.from(set);
  // Compare-and-swap protects two admins updating different switches at once.
  const result=await db.prepare('UPDATE shop_availability SET revision=revision+1, enabled=?, paused=? WHERE id=1 AND revision=?')
    .bind(JSON.stringify(policy.enabled),JSON.stringify(policy.paused),policy.revision).run();
  if(!result.meta.changes)throw new CatalogueError('availability_changed',409);
  return {...policy,revision:policy.revision+1};
}

export const availabilityGuard='(SELECT revision FROM shop_availability WHERE id=1)=?';
export function unavailableResponse(language:string,changed=false) {
  const ar=language==='ar';
  const error=changed?(ar?'تغيّر التوافر. حدّث الصفحة وراجع طلبك.':'Availability changed. Refresh the page and review your request.'):
    (ar?'هذا الخيار متاح قريبًا. اختر منتجًا متاحًا الآن.':'This option is coming soon. Choose an available item to continue.');
  return Response.json({reason:changed?'availability_changed':'coming_soon',error},{status:409});
}

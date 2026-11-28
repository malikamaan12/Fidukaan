import {CatalogueError} from './catalogue-error';

type Label=[string,string];
type Option={id:string;name:Label};
export type Category=Option & {subcategories:Option[]};
export type Taxonomy={revision:number;categories:Category[]};
export type CategoryPath={categoryId:string|null;subcategoryId:string|null};
type Seed=Option & {subcategories:(Option & {templates:string[]})[]};

// A product category describes what a piece is. The existing collection still selects its production studio.
const seeds:Seed[]=[
  {id:'desk-office',name:['Desk & office','المكتب والعمل'],subcategories:[
    {id:'signs-nameplates',name:['Signs & nameplates','اللافتات ولوحات الأسماء'],templates:['desk-sign','printed-nameplate']},
    {id:'desk-organisers',name:['Desk organisers','منظّمات المكتب'],templates:['desk-organiser']},
    {id:'business-cards',name:['Business cards','بطاقات الأعمال'],templates:['metal-card']},
    {id:'awards-plaques',name:['Awards & plaques','الدروع واللوحات التذكارية'],templates:['gift-award','acrylic-plaque']}
  ]},
  {id:'home-living',name:['Home & living','المنزل والمعيشة'],subcategories:[
    {id:'drinkware',name:['Drinkware','أكواب الشرب'],templates:['travel-tumbler']},
    {id:'coasters',name:['Coasters','قواعد الأكواب'],templates:['maple-coaster']},
    {id:'wall-art',name:['Art & photo panels','اللوحات الفنية ولوحات الصور'],templates:['glass-panel','wall-piece','ceramic-tile']},
    {id:'decor-objects',name:['Decorative objects','قطع الديكور'],templates:['desk-object']}
  ]},
  {id:'personal-accessories',name:['Jewellery & accessories','المجوهرات والإكسسوارات'],subcategories:[
    {id:'necklaces',name:['Necklaces','القلائد'],templates:['name-necklace']},
    {id:'keyrings-tags',name:['Keyrings & tags','ميداليات المفاتيح وبطاقاتها'],templates:['gift-keyring','two-sided-tag']},
    {id:'phone-cases',name:['Phone cases','أغطية الهواتف'],templates:['phone-case']}
  ]},
  {id:'gifts-events',name:['Gifts & events','الهدايا والفعاليات'],subcategories:[
    {id:'gift-boxes',name:['Gift boxes','صناديق الهدايا'],templates:['gift-box']},
    {id:'event-displays',name:['Event displays','منصّات عرض الفعاليات'],templates:['event-display']},
    {id:'stickers-decals',name:['Stickers & decals','الملصقات'],templates:['transfer-decal']}
  ]}
];
const defaultPaths=new Map<string,CategoryPath>();
for(const category of seeds)for(const subcategory of category.subcategories)for(const sku of subcategory.templates){
  defaultPaths.set(sku,{categoryId:category.id,subcategoryId:subcategory.id});
}
export function defaultCategoryPath(template:string):CategoryPath {
  const path=defaultPaths.get(template);
  return path?{...path}:{categoryId:null,subcategoryId:null};
}

// Only revisions saved before category support lack a path. A saved pair of nulls is an explicit staff choice.
export function storedCategoryPath(template:string,raw:string|null|undefined):CategoryPath {
  if(raw==null)return defaultCategoryPath(template);
  const [categoryId,subcategoryId]=JSON.parse(raw) as [string|null,string|null];
  return {categoryId,subcategoryId};
}

export type TaxonomyRow={revision:number;categories:string};
export const taxonomyQuery='SELECT revision,categories FROM shop_catalogue_taxonomy WHERE id=1';
export function readTaxonomy(row:TaxonomyRow|undefined|null):Taxonomy {
  if(row)return {revision:row.revision,categories:JSON.parse(row.categories) as Category[]};
  return {revision:0,categories:seeds.map(({id,name,subcategories})=>({id,name,
    subcategories:subcategories.map(({id,name})=>({id,name}))}))};
}

export function assignedPath(data:Record<string,unknown>,fallback:CategoryPath,taxonomy:Taxonomy,row?:number):CategoryPath {
  if(data.categoryId===undefined&&data.subcategoryId===undefined)return fallback;
  const categoryId=data.categoryId===undefined?fallback.categoryId:data.categoryId;
  // Changing the parent alone also clears the old child. Supplying a child always validates its parent.
  const subcategoryId=data.subcategoryId===undefined?(categoryId===fallback.categoryId?fallback.subcategoryId:null):data.subcategoryId;
  const parent=taxonomy.categories.find(option=>option.id===categoryId);
  if(categoryId!==null&&!parent)throw new CatalogueError('invalid_category',400,'categoryId',row);
  if(subcategoryId!==null&&!parent?.subcategories.some(option=>option.id===subcategoryId))
    throw new CatalogueError('invalid_subcategory',400,'subcategoryId',row);
  return {categoryId:parent?.id??null,subcategoryId:subcategoryId as string|null};
}

export function publicTaxonomy(taxonomy:Taxonomy,products:Iterable<CategoryPath>):Taxonomy {
  const used=new Map<string,Set<string>>();
  for(const {categoryId,subcategoryId} of products){
    if(!categoryId)continue;
    const children=used.get(categoryId)??new Set<string>();
    if(subcategoryId)children.add(subcategoryId);
    used.set(categoryId,children);
  }
  return {revision:taxonomy.revision,categories:taxonomy.categories.filter(c=>used.has(c.id)).map(c=>({
    ...c,subcategories:c.subcategories.filter(s=>used.get(c.id)!.has(s.id))
  }))};
}

function cleanName(value:unknown):Label {
  if(!Array.isArray(value)||value.length!==2)throw new CatalogueError('invalid_field',400,'name');
  const names=value.map(label=>{
    if(typeof label!=='string'||/[\u0000-\u001f\u007f]/u.test(label))throw new CatalogueError('invalid_field',400,'name');
    const result=label.trim().replace(/\s+/gu,' ').normalize('NFC');
    if(!result||result.length>80)throw new CatalogueError('invalid_field',400,'name');
    return result;
  });
  return [names[0],names[1]];
}
const nameKey=(s:string)=>s.normalize('NFKC').toLowerCase().replace(/\s+/gu,' ').trim();
export async function saveCategory(db:D1Database,input:Record<string,unknown>) {
  const {id,expectedRevision}=input,parentId=input.parentId===undefined?null:input.parentId;
  if(typeof expectedRevision!=='number'||!Number.isSafeInteger(expectedRevision)||expectedRevision<0)
    throw new CatalogueError('invalid_field',400,'revision');
  const name=cleanName(input.name);
  const current=readTaxonomy(await db.prepare(taxonomyQuery).first<TaxonomyRow>());
  if(current.revision!==expectedRevision)throw new CatalogueError('taxonomy_conflict',409,'revision');
  const parent=current.categories.find(c=>c.id===parentId);
  if(parentId!==null&&!parent)throw new CatalogueError('invalid_category',400,'parentId');
  const siblings:Option[]=parent?parent.subcategories:current.categories;
  const existing=siblings.find(c=>c.id===id);
  if(id!==undefined&&!existing)throw new CatalogueError(parent?'invalid_subcategory':'invalid_category',400,'id');
  if(siblings.some(s=>s.id!==id&&(nameKey(s.name[0])===nameKey(name[0])||nameKey(s.name[1])===nameKey(name[1]))))
    throw new CatalogueError('duplicate_category',409,'name');
  const key=existing?.id??(parent?'sub-':'cat-')+crypto.randomUUID();
  if(existing)existing.name=name;
  else if(parent)parent.subcategories.push({id:key,name});
  else current.categories.push({id:key,name,subcategories:[]});
  // All assignments reference stable IDs. Compare the saved revision in the same statement as the write.
  const revision=current.revision+1;
  const result=await db.prepare(`INSERT INTO shop_catalogue_taxonomy (id,revision,categories) VALUES (1,?,?)
    ON CONFLICT(id) DO UPDATE SET revision=excluded.revision,categories=excluded.categories
    WHERE shop_catalogue_taxonomy.revision=?`)
    .bind(revision,JSON.stringify(current.categories),expectedRevision).run();
  if(result.meta.changes!==1)throw new CatalogueError('taxonomy_conflict',409,'revision');
  return {taxonomy:{revision,categories:current.categories},id:key};
}


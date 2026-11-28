import { validSku } from './shop-product';
import { CatalogueError, type Product, type Edit } from './catalogue-store';

const legacyColumns=['sku','template','name_en','name_ar','description_en','description_ar','unit_qar','setup_qar','active','revision'];
const featuredColumns=[...legacyColumns.slice(0,-1),'featured','revision'];
const offerColumns=[...featuredColumns.slice(0,-1),'sale_price_qar','clearance','revision'];
const columns=[...offerColumns.slice(0,-1),'category_id','subcategory_id','revision'];
type RecordLine={fields:string[];row:number};

function csvRecords(input:string) {
  const text=input.replace(/^\uFEFF/,'');
  const records:RecordLine[]=[];
  let fields:string[]=[],field='',quoted=false,closed=false,start=1,line=1;
  const finish=()=>{
    fields.push(field);
    if(fields.length!==1 || fields[0].trim())records.push({fields,row:start});
    if(records.length>101)throw new CatalogueError('too_many_rows',400,'csv',start);
    fields=[];field='';closed=false;
  };
  for(let i=0;i<text.length;i++){
    const ch=text[i];
    if(quoted) {
      if(ch==='"') {
        if(text[i+1]==='"'){field+='"';i++;}
        else {quoted=false;closed=true;}
      } else if(ch==='\n'||ch==='\r') {
        if(ch==='\r'&&text[i+1]==='\n')i++;
        field+='\n';line++;
      } else field+=ch;
    } else if(ch===','){
      fields.push(field);field='';closed=false;
      if(fields.length>=columns.length)throw new CatalogueError('invalid_csv',400,'csv',start);
    } else if(ch==='\n'||ch==='\r'){
      if(ch==='\r'&&text[i+1]==='\n')i++;
      finish();start=++line;
    } else if(ch==='"'&&!field&&!closed)quoted=true;
    else if(ch==='"'||closed)throw new CatalogueError('invalid_csv',400,'csv',start);
    else field+=ch;
  }
  if(quoted)throw new CatalogueError('invalid_csv',400,'csv',start);
  finish();
  return records;
}
export function readCatalogueCsv(text:string):Edit[] {
  const [header,...records]=csvRecords(text);
  const format=header && [columns,offerColumns,featuredColumns,legacyColumns].find(keys=>keys.length===header.fields.length && keys.every((key,i)=>key===header.fields[i].trim()));
  if(!format)throw new CatalogueError('invalid_header',400,'csv',header?.row||1);
  if(!records.length)throw new CatalogueError('invalid_csv',400,'csv');
  return records.map(({fields,row})=>{
    if(fields.length!==format.length)throw new CatalogueError('invalid_csv',400,'csv',row);
    const values=fields.map(f=>f.trim());
    const [sku,template,en,ar,descEn,descAr,unit,setup,active]=values,revision=values[values.length-1];
    const extended=format!==legacyColumns;
    const copy=(v:string)=>extended?unescapeCell(v):v;
    const rate=(s:string)=>/^\d+(?:\.\d{1,2})?$/.test(s)?Number(s):NaN;
    const toggle=(s:string,field:string)=>{
      if(/^(?:true|1)$/i.test(s))return true;
      if(/^(?:false|0)$/i.test(s))return false;
      throw new CatalogueError('invalid_field',400,field,row);
    };
    return {row,expectedRevision:revision===''?null:/^\d+$/.test(revision)?Number(revision):NaN,
      product:{sku:extended?unescapeCell(sku,true):sku,template,name:[copy(en),copy(ar)],description:[copy(descEn),copy(descAr)],
        unit:rate(unit),setup:rate(setup),active:toggle(active,'active'),...(extended?{featured:toggle(values[9],'featured')}:{}),
        ...(format===columns||format===offerColumns?{salePrice:values[10]===''?null:rate(values[10]),clearance:toggle(values[11],'clearance')}:{}),
        ...(format===columns?{categoryId:values[12]||null,subcategoryId:values[13]||null}:{})}};
  });
}

// The editable format escapes formula-like text and digit-leading SKUs for spreadsheet applications.
// Escape a literal leading apostrophe as well, so importing our export restores the original copy.
function needsTextMarker(value:string,sku=false) {
  return /^['=+\-@\t\r\n＝＋－＠]/u.test(value) || (sku && /^\d/.test(value));
}
function unescapeCell(value:string,sku=false) {
  return value.startsWith("'") && needsTextMarker(value.slice(1),sku)?value.slice(1):value;
}
export function csvCell(value:string,sku=false) {
  const marked=needsTextMarker(value,sku)?"'"+value:value;
  return '"'+marked.replace(/"/g,'""')+'"';
}
export function exportCatalogueCsv(selection:unknown,products:Map<string,Product>) {
  if(!Array.isArray(selection)||selection.length===0)throw new CatalogueError('invalid_field',400,'skus');
  if(selection.length>100)throw new CatalogueError('too_many_rows',400,'skus');
  const seen=new Set<string>();
  const rows=selection.map(sku=>{
    if(typeof sku!=='string'||!validSku(sku))throw new CatalogueError('invalid_sku',400,'skus');
    const key=sku.toLowerCase(),p=products.get(key);
    if(!p||seen.has(key))throw new CatalogueError('invalid_field',400,'skus');
    seen.add(key);
    return [csvCell(p.sku,true),csvCell(p.template),...p.name.map(v=>csvCell(v)),...p.description.map(v=>csvCell(v)),
      p.unit.toFixed(2),p.setup.toFixed(2),String(p.active),String(p.featured),p.salePrice?.toFixed(2)??'',String(p.clearance),
      csvCell(p.categoryId??''),csvCell(p.subcategoryId??''),String(p.revision)].join(',');
  });
  return '\uFEFF'+[columns.join(','),...rows].join('\r\n')+'\r\n';
}

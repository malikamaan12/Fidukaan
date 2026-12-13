export type ImportKind='inventory'|'partners';
export type CsvIssue={row:number;code:string;field?:string};
export type CsvRecord={row:number;values:Record<string,string>};
export class CsvImportError extends Error {
  constructor(readonly code:string,readonly status=400,readonly issues:CsvIssue[]=[]){super(code);}
}
export const csvByteLimit=1024*1024;
export const csvRowLimit=100;
export const importColumns={
  inventory:[
    ['product','Product name or SKU','sku','product'],['style','Chain style','style'],['length','Length (cm)','length'],
    ['metal','Metal colour','metal','metal color'],['finish','Finish'],['quantity','Available quantity','quantity','stock'],
    ['threshold','Low-stock alert quantity (optional)','threshold','alert threshold'],
    ['shared','Shared stock with other products (if applicable)','shared stock']
  ],
  partners:[
    ['name','Contact name','name'],['company','Company'],['email','Email'],['phone','Phone'],
    ['role','Type (supplier/vendor/influencer)','type','role'],['website','Website (optional)','website'],
    ['locale','Preferred language (English/Arabic)','language','locale'],
    ['commission','Agreed commission percent (only if applicable)','commission','commission percent']
  ]
} as const;
const required={inventory:['product','style','length','metal','finish','quantity'],partners:['name','email','role']};
export const importKind=(value:unknown):ImportKind=>{
  if(value!=='inventory'&&value!=='partners')throw new CsvImportError('invalid_kind');
  return value;
};
export function templateCsv(kind:ImportKind){return '\uFEFF'+importColumns[kind].map(column=>'"'+column[1]+'"').join(',')+'\r\n';}
const headerKey=(s:string)=>s.trim().toLowerCase().replace(/[_\s]+/g,' ');

// RFC 4180 fields, UTF-8 BOM and CRLF/LF; row numbers refer to physical file lines.
export function readImportCsv(input:string,kind:ImportKind):CsvRecord[]{
  if(typeof input!=='string'||new TextEncoder().encode(input).length>csvByteLimit)throw new CsvImportError('file_too_large',413);
  if(input.includes('\u0000')||input.includes('\uFFFD'))throw new CsvImportError('invalid_csv');
  const text=input.replace(/^\uFEFF/,''),records:{row:number;fields:string[]}[]=[];
  let fields:string[]=[],field='',quoted=false,closed=false,line=1,start=1;
  const fail=()=>{throw new CsvImportError('invalid_csv',400,[{row:start,code:'invalid_csv'}]);};
  const finish=()=>{
    fields.push(field);
    if(fields.some(cell=>cell.trim()))records.push({row:start,fields});
    if(records.length>csvRowLimit+1)throw new CsvImportError('too_many_rows');
    fields=[];field='';closed=false;
  };
  for(let i=0;i<text.length;i++){
    const ch=text[i];
    if(quoted){
      if(ch==='"'){if(text[i+1]==='"'){field+='"';i++;}else{quoted=false;closed=true;}}
      else if(ch==='\r'||ch==='\n'){if(ch==='\r'&&text[i+1]==='\n')i++;field+='\n';line++;}
      else field+=ch;
    }else if(ch===','){
      fields.push(field);field='';closed=false;if(fields.length>20)fail();
    }else if(ch==='\r'||ch==='\n'){
      if(ch==='\r'&&text[i+1]==='\n')i++;finish();start=++line;
    }else if(ch==='"'&&!field&&!closed)quoted=true;
    else if(ch==='"'||closed)fail();
    else field+=ch;
    if(field.length>4096)fail();
  }
  if(quoted)fail();finish();
  const [header,...rows]=records;
  if(!header)throw new CsvImportError('empty_csv');
  const aliases=new Map<string,string>();
  for(const column of importColumns[kind])for(const alias of column)aliases.set(headerKey(alias),column[0]);
  const keys=header.fields.map(cell=>aliases.get(headerKey(cell)));
  if(keys.some(key=>!key)||new Set(keys).size!==keys.length||required[kind].some(key=>!keys.includes(key)))
    throw new CsvImportError('invalid_header',400,[{row:header.row,code:'invalid_header'}]);
  if(!rows.length)throw new CsvImportError('empty_csv');
  return rows.map(({row,fields})=>{
    if(fields.length!==keys.length)throw new CsvImportError('invalid_csv',400,[{row,code:'column_count'}]);
    return {row,values:Object.fromEntries(keys.map((key,i)=>[key!,fields[i].trim()]))};
  });
}
export function asciiDigits(value:string){return value.replace(/[٠-٩]/g,c=>String(c.charCodeAt(0)-1632)).replace(/[۰-۹]/g,c=>String(c.charCodeAt(0)-1776)).replace(/٫/g,'.');}
export function stockNumber(value:string){
  const clean=asciiDigits(value);
  return /^\d+$/.test(clean)&&Number(clean)<=1000000?Number(clean):null;
}
export async function digest(value:string){return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value))),b=>b.toString(16).padStart(2,'0')).join('');}

export async function readImportRequest(request:Request):Promise<Record<string,unknown>>{
  if(request.headers.get('content-type')?.split(';')[0].trim()!=='application/json'||!request.body)throw new CsvImportError('invalid_request');
  const limit=2*csvByteLimit+4096,reader=request.body.getReader(),parts:Uint8Array[]=[];
  let size=0;
  try{
    for(;;){const next=await reader.read();if(next.done)break;size+=next.value.byteLength;
      if(size>limit){await reader.cancel();throw new CsvImportError('file_too_large',413);}parts.push(next.value);}
  }finally{reader.releaseLock();}
  const bytes=new Uint8Array(size);let offset=0;for(const part of parts){bytes.set(part,offset);offset+=part.length;}
  try{
    const parsed=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));
    if(parsed&&typeof parsed==='object'&&!Array.isArray(parsed))return parsed;
  }catch{}
  throw new CsvImportError('invalid_request');
}

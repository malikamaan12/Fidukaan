import { CatalogueError, type Edit } from './catalogue-store';

const columns=['sku','template','name_en','name_ar','description_en','description_ar','unit_qar','setup_qar','active','revision'];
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
  if(!header || header.fields.length!==columns.length || columns.some((c,i)=>header.fields[i].trim()!==c))throw new CatalogueError('invalid_header',400,'csv',header?.row||1);
  if(!records.length)throw new CatalogueError('invalid_csv',400,'csv');
  return records.map(({fields,row})=>{
    if(fields.length!==columns.length)throw new CatalogueError('invalid_csv',400,'csv',row);
    const [sku,template,en,ar,descEn,descAr,unit,setup,active,revision]=fields.map(f=>f.trim());
    const rate=(s:string)=>/^\d+(?:\.\d{1,2})?$/.test(s)?Number(s):NaN;
    const visibility=({true:true,false:false,'1':true,'0':false} as Record<string,boolean>)[active.toLowerCase()];
    return {row,expectedRevision:revision===''?null:/^\d+$/.test(revision)?Number(revision):NaN,
      product:{sku,template,name:[en,ar],description:[descEn,descAr],unit:rate(unit),setup:rate(setup),active:visibility}};
  });
}

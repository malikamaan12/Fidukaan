import assert from 'node:assert/strict';
import test from 'node:test';
import {chainQuoteBinding,chainQuoteDesigns,chainQuoteQuantities,chainQuoteRequirements,chainQuoteTemplateRefs,prepareChainQuote} from '../lib/chain-quote-demand.js';
import {baseProduct} from '../lib/shop-product.js';
import {suggestedQuote} from '../lib/service-quotes.js';

const spec={item:'name-necklace',inscription:'نور',material:'steel',finish:'polished',chainLength:'45',metalColour:'gold',pendantSize:'32'};
const standalone={service:'gifts',scope:{...spec,quantity:2}};
const expected=(quantity,sku='name-necklace')=>[{sku,key:'cable|45|gold|polished',quantity}];
function standard(brief,lang='en'){
  return suggestedQuote(brief).items.map(({labels,price,quantity})=>({description:labels[lang],price,quantity}));
}

test('an older standard necklace quote counts a revised piece once despite its several per-piece fees',()=>{
  for(const locale of ['en','ar']){
    const rows=standard(standalone,locale);
    for(const row of rows.slice(1))row.quantity=4;
    assert.deepEqual(chainQuoteRequirements(standalone,rows.reverse()),expected(4));
    rows[1].quantity=2;
    assert.equal(chainQuoteRequirements(standalone,rows),null);
  }
  const manual=[{description:'Design package',price:500,quantity:1}];
  assert.equal(prepareChainQuote(standalone,manual,undefined).requirements,null);
  assert.deepEqual(prepareChainQuote(standalone,manual,[{ref:'necklace',quantity:3}]).requirements,expected(3));
  for(const counts of [[],[{ref:'wrong',quantity:2}],[{ref:'necklace',quantity:.5}],[{ref:'necklace',quantity:-1}]])assert.equal(prepareChainQuote(standalone,manual,counts),null);
});

test('bag and gift-box quotes retain separate design counts through row renames, reordering, custom prices and aggregated SKUs',()=>{
  const listing={...baseProduct('name-necklace'),sku:'Studio-Gold',revision:2};
  const lines=[{sku:'gift-box',quantity:1},{sku:'name-necklace',product:listing,spec,quantity:2},
    {sku:'name-necklace',product:listing,spec:{...spec,inscription:'Lina'},quantity:3}];
  for(const giftBox of [undefined,{packaging:'kraft',size:'large'}]){
    const brief={service:'storefront',scope:{lines,...(giftBox?{giftBox}:{})}};
    assert.deepEqual(chainQuoteDesigns(brief).map(x=>x.name),['نور','Lina']);
    const items=standard(brief,'ar'),refs=chainQuoteTemplateRefs(brief,items);
    assert.deepEqual(refs.filter(Boolean),['line-2','line-3']);
    const old=chainQuoteRequirements(brief,items);
    assert.deepEqual(old,expected(5,'studio-gold'));
    const counts=[{ref:'line-2',quantity:8,sku:'untrusted',key:'untrusted'},{ref:'line-3',quantity:1}];
    const edits=items.map((item,i)=>refs[i]?{...item,necklaceRef:refs[i],description:'Custom engraving',price:89.25,quantity:counts.find(row=>row.ref===refs[i]).quantity}:item).reverse();
    edits.push({description:'Other labour',price:17.25,quantity:20});
    const saved=prepareChainQuote(brief,edits,counts);
    assert.deepEqual(saved.requirements,expected(9,'studio-gold'));
    assert.deepEqual(chainQuoteQuantities(brief,JSON.stringify(saved.items)).map(row=>[row.name,row.quantity]),[['نور',8],['Lina',1]]);
    assert.deepEqual(chainQuoteRequirements(brief,[...saved.items].reverse()),saved.requirements);
    assert.deepEqual(chainQuoteBinding(brief,saved.items).refs,edits.map(row=>row.necklaceRef??null));
    assert.equal(prepareChainQuote(brief,edits,[{ref:'line-2',quantity:9},counts[1]]),null);
    assert.equal(prepareChainQuote(brief,edits,[counts[0],counts[0]]),null);
    assert.equal(prepareChainQuote(brief,[{...edits[0],necklaceRef:'line-7'}],counts),null);
  }
});

test('explicit exclusions and non-necklace quotes allocate zero stock while keeping their financial rows',()=>{
  const custom=[{description:'Design sample',quantity:1,price:95}];
  const excluded=prepareChainQuote(standalone,custom,[{ref:'necklace',quantity:0}]);
  assert.deepEqual(excluded.requirements,[]);
  assert.equal(chainQuoteQuantities(standalone,excluded.items)[0].quantity,0);
  assert.deepEqual(prepareChainQuote({service:'decor',scope:{}},custom),{items:custom,requirements:[]});
});

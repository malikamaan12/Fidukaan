import {suggestedQuote} from './service-quotes.js';
import {shopAttachment,shopArtworkDigest,shopQuoteItems,shopSetupCharges} from './shop-bag.js';

// An earlier enquiry can receive a new offer. Its recorded quote rows still use their original bilingual labels.
export async function suggestedTeamQuote(brief,readOriginal){
  if(brief?.service!=='storefront'||brief.scope.setupPricing==='per-design')return suggestedQuote(brief);
  const lines=brief.scope.lines.map(({artworkDigest,...line})=>line);
  if(readOriginal){
    const possible=lines.map(line=>shopAttachment(line)?{...line,artworkDigest:'candidate'}:line);
    const compare=new Set();
    for(const [i,rate] of shopSetupCharges(possible).entries()){
      if(rate.sharedWith!=null&&shopAttachment(lines[i])){compare.add(rate.sharedWith);compare.add(i);}
    }
    for(const index of compare){
      try{
        const bytes=await readOriginal(index);
        if(bytes)lines[index]={...lines[index],artworkDigest:await shopArtworkDigest(lines[index],bytes)};
      }catch{/* Missing originals have no verified identity and retain an independent setup. */}
    }
  }
  return {brief,items:shopQuoteItems(lines,brief.scope.giftBox,true,true)};
}

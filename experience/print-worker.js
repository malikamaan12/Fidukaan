import { readPrintFile } from './print-import.js';

self.onmessage=async ({data})=>{
  try {
    const result=await readPrintFile(data.name,data.bytes);
    self.postMessage(result,[result.vertices.buffer]);
  }catch(error){
    const known=['size','type','embedded','complex','unsupported'];
    self.postMessage({error:known.includes(error.message)?error.message:'mesh'});
  }
};

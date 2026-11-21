import {openPoseModel,detectNeck} from './necklace-pose.js';

let detector;
self.onmessage=async ({data})=>{
  const {bitmap}=data;
  try {
    if (data.type==='init') {
      detector=await openPoseModel(data.assets,data.model);
      self.postMessage({type:'ready'});
    } else if (bitmap && detector) {
      const neck=detectNeck(detector,bitmap,data.time,bitmap.width/bitmap.height);
      self.postMessage({type:'result',neck,time:data.time});
    }
  } catch {
    self.postMessage({type:'error'});
  } finally { bitmap?.close(); }
};

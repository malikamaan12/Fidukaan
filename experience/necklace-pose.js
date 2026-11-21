import {FilesetResolver,PoseLandmarker} from '@mediapipe/tasks-vision';
import {locateNeck} from './necklace-tracking.js';

export async function openPoseModel(assets,model) {
  const files=await FilesetResolver.forVisionTasks(assets);
  return PoseLandmarker.createFromOptions(files,{
    baseOptions:{modelAssetPath:model,delegate:'CPU'},runningMode:'VIDEO',numPoses:1,
    outputSegmentationMasks:false,minPoseDetectionConfidence:.50,minPosePresenceConfidence:.55,minTrackingConfidence:.55
  });
}

export function detectNeck(model,image,time,aspect) {
  const result=model.detectForVideo(image,time);
  return locateNeck(result.landmarks[0],aspect,result.worldLandmarks[0]);
}

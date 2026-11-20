import { Box3, Vector3 } from 'three';

// Cache each rigid part's corners in the assembled model's coordinates.
// The layer offset, object rotation and camera aspect remain live.
export function specimenFraming(parts) {
  const boxes=parts.map(({mesh,offset})=>{
    mesh.geometry.computeBoundingBox();
    mesh.updateMatrix();
    const {min,max}=mesh.geometry.boundingBox, corners=[];
    for(const x of [min.x,max.x])for(const y of [min.y,max.y])for(const z of [min.z,max.z]){
      corners.push(new Vector3(x,y,z).applyMatrix4(mesh.matrix));
    }
    return {corners,offset};
  });
  const bounds=new Box3(), point=new Vector3(), size=new Vector3();
  return function fit(model,spread,camera,baseDistance,lift=0){
    bounds.makeEmpty();
    for(const {corners,offset} of boxes)for(const corner of corners){
      point.copy(corner).addScaledVector(offset,spread).multiply(model.scale).applyQuaternion(model.quaternion);
      bounds.expandByPoint(point);
    }
    bounds.getCenter(model.position).multiplyScalar(-1);
    model.position.y+=lift;
    bounds.getSize(size).multiplyScalar(.5);
    const slope=Math.tan(camera.fov*Math.PI/360);
    // Leave room above the moving parts and below them for the interaction controls.
    const distance=size.z+Math.max(size.x/(slope*camera.aspect*.88),(size.y+Math.abs(lift))/(slope*.80));
    return Math.max(baseDistance,distance);
  };
}

import { Scene, Mesh, OrthographicCamera, Vector3, Quaternion, Euler } from 'three';
import { Projector } from 'three/addons/renderers/Projector.js';

// Cache individually lit views of the real meshes when a GPU context is unavailable.
export function softwareRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas is unavailable');
  const projector = new Projector(), studio = new Scene();
  const camera = new OrthographicCamera(-1,1,1,-1,.01,50);
  camera.position.z = 12;
  const cache = new WeakMap(), shades = new WeakMap();
  const key = new Vector3(-.45,.70,.60).normalize();
  const worldPosition = new Vector3(), viewPosition = new Vector3(), scale = new Vector3();
  const facing = new Quaternion(), viewRotation = new Quaternion(), euler = new Euler();
  let width = 1, height = 1, nextMesh = 0;
  function shadeTable(material) {
    if (shades.has(material)) return shades.get(material);
    const rgb = material.color.getHex();
    const table = Array.from({length:64}, (_,i) => {
      const diffuse = .28 + i/62, gloss = Math.pow(i/63, 10) * 78;
      const channel = offset => Math.min(255,Math.round(((rgb >> offset) & 255) * diffuse + gloss));
      return 'rgb(' + channel(16) + ',' + channel(8) + ',' + channel(0) + ')';
    });
    shades.set(material,table); return table;
  }
  function bake(mesh, orientation, radius, normalScale) {
    const entry = cache.get(mesh) || { image:document.createElement('canvas'), orientation:new Quaternion() };
    const size = mesh.userData.largePart ? 266 : 178;
    entry.image.width = entry.image.height = size;
    const paint = entry.image.getContext('2d');
    const mock = new Mesh(mesh.geometry, mesh.material);
    mock.quaternion.copy(orientation); mock.scale.copy(normalScale);
    studio.add(mock);
    Object.assign(camera,{left:-radius,right:radius,top:radius,bottom:-radius}); camera.updateProjectionMatrix();
    const faces = projector.projectScene(studio,camera,false,true).elements;
    const table = shadeTable(mesh.material);
    for (const face of faces) {
      if (!face.v3) continue;
      const n = face.normalModel;
      const step = Math.round(Math.max(0, Math.min(1,.20 + .68 * Math.max(0,n.dot(key)) + .12 * n.z)) * 63);
      paint.fillStyle = paint.strokeStyle = table[step];
      const a=face.v1.positionScreen, b=face.v2.positionScreen, c=face.v3.positionScreen;
      paint.beginPath();
      paint.moveTo((a.x+1)*size/2,(1-a.y)*size/2); paint.lineTo((b.x+1)*size/2,(1-b.y)*size/2);
      paint.lineTo((c.x+1)*size/2,(1-c.y)*size/2); paint.closePath(); paint.fill();
      paint.lineWidth=.55; paint.stroke();
    }
    studio.remove(mock); entry.orientation.copy(orientation); entry.twist=euler.setFromQuaternion(orientation).z;
    cache.set(mesh,entry); return entry;
  }
  return {
    mode:'canvas',
    resize(w,h) { width=w; height=h; canvas.width=w; canvas.height=h; },
    draw(scene, view) {
      scene.updateMatrixWorld(true); view.updateMatrixWorld();
      viewRotation.copy(view.quaternion).invert();
      const ordered=[];
      scene.traverseVisible(mesh => {
        if (!mesh.isMesh || mesh.userData.backdrop) return;
        mesh.getWorldPosition(worldPosition); viewPosition.copy(worldPosition).applyMatrix4(view.matrixWorldInverse);
        ordered.push({mesh, z:viewPosition.z});
      });
      ordered.sort((a,b)=>a.z-b.z);
      ctx.clearRect(0,0,width,height);
      const focal=height/(2*Math.tan(view.fov*Math.PI/360));
      const refreshFrom = nextMesh;
      nextMesh=(nextMesh+3)%Math.max(1,ordered.length);
      for (let i=0;i<ordered.length;i++) {
        const {mesh,z}=ordered[i]; mesh.getWorldScale(scale);
        const factor=Math.max(scale.x,scale.y,scale.z);
        if(factor<.002 || z>=-.1) continue;
        const g=mesh.geometry;
        if(!g.boundingSphere) g.computeBoundingSphere();
        const radius=(g.boundingSphere.radius+g.boundingSphere.center.length())*1.02;
        mesh.getWorldQuaternion(facing).premultiply(viewRotation);
        let entry=cache.get(mesh);
        if(!entry || ((i-refreshFrom+ordered.length)%ordered.length<3 && Math.abs(entry.orientation.dot(facing))<.99)) {
          entry=bake(mesh,facing,radius,scale.multiplyScalar(1/factor));
        }
        mesh.getWorldPosition(worldPosition).project(view);
        const pixels=focal*2*radius*factor/-z;
        ctx.save(); ctx.translate((worldPosition.x+1)*width/2,(1-worldPosition.y)*height/2);
        ctx.rotate(entry.twist-euler.setFromQuaternion(facing).z);
        ctx.drawImage(entry.image,-pixels/2,-pixels/2,pixels,pixels); ctx.restore();
      }
    },
    dispose() { canvas.width=canvas.height=1; }
  };
}

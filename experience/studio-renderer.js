import * as T from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

export function gpuRenderer(canvas, scene, compact, exposure=1.13, product=false) {
  const gl = canvas.getContext('webgl2', {alpha:true,antialias:true,powerPreference:'low-power'});
  if (!gl) return null;
  const renderer = new T.WebGLRenderer({canvas,context:gl,alpha:true,antialias:true});
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1,product ? 2 : compact ? 1.3 : 1.65));
  renderer.setClearColor(0,0);
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = exposure;
  renderer.shadowMap.enabled = !compact || product;
  renderer.shadowMap.type = T.PCFSoftShadowMap;

  const studio = new RoomEnvironment();
  const pmrem = new T.PMREMGenerator(renderer);
  const reflection = pmrem.fromScene(studio,.03);
  studio.dispose(); pmrem.dispose();
  scene.environment = reflection.texture;
  scene.environmentIntensity = .93;
  return {
    mode:'webgl', resize(w,h) { renderer.setSize(w,h,false); },
    draw(s,camera) { renderer.render(s,camera); },
    dispose() {
      scene.environment=null; reflection.dispose(); renderer.dispose();
      if (!gl.isContextLost()) renderer.forceContextLoss();
    }
  };
}

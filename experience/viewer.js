// The production preview and the marketing scenes share the same local Three.js engine.
export * as THREE from 'three';
export { OrbitControls } from 'three/addons/controls/OrbitControls.js';

export async function loadPreview(name, bytes) {
  if (/\.stl$/i.test(name)) {
    const [{ STLLoader }, { Mesh, MeshStandardMaterial }] = await Promise.all([
      import('three/addons/loaders/STLLoader.js'), import('three')
    ]);
    return new Mesh(new STLLoader().parse(bytes), new MeshStandardMaterial({color:0xc57955,roughness:.55}));
  }
  if (/\.obj$/i.test(name)) {
    const { OBJLoader } = await import('three/addons/loaders/OBJLoader.js');
    return new OBJLoader().parse(new TextDecoder().decode(bytes));
  }
  const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js');
  const model = await new GLTFLoader().parseAsync(bytes,'');
  return model.scene;
}

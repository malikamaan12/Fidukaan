# Print gallery workflow

Website builds use the files in `public/site/shop-media` directly. The script below is for generating product media offline. Customer devices download one compressed surface on demand, or build the selected piece from the authored shapes in `experience/print-models.js`. The original catalogue photo stays first. The other angles are illustrations. Hidden surfaces, colours and the interiors of containers are estimated. Use the catalogue dimensions for sizing.

## Render existing geometry

Run from the website root after `npm ci`. Use Python 3.12 with NumPy and ModernGL 5, an OpenGL 4.3 context, FFmpeg with H.264 support (set `FFMPEG` or install `imageio-ffmpeg`), and Blender 4.2 with Cycles. Set `PYTHON` or `BLENDER` if an executable is outside PATH. The renderer uses NVENC on NVIDIA, otherwise libx264.

```sh
node scripts/render-editions.mjs hoodie-name-pen-cup --sample
node scripts/render-editions.mjs hoodie-name-pen-cup
```

The first command writes three proofs under `outputs/turn`. The second replaces the two 1600 × 1600 WebP views and an 8 s, 1080 × 1080, 30 fps MP4 in `public/site/shop-media/turn`. For batches use stable zero-based positions from `lib/print-editions.js`. Append new SKUs to preserve the existing camera and material assignments.

```sh
node scripts/export-editions.mjs 44 45
python scripts/studio-film.py 44 45
blender --background --factory-startup -t 5 --python-exit-code 3 --python scripts/studio-stills.py -- 44 45
```

## Rebuild a surface from a replacement catalogue photo

Only run this for products where a new mesh is needed. Use the handcrafted builders for printed lettering, clocks, the projection fixture and other designs with precise geometry. Keep an isolated working copy under `outputs/reconstruct`. The examples use these inputs.

- `silhouette.onnx` from BiRefNet, revision `534d3c82d3bb8b2f0867db6dfbc3a525b8e42f67`, `onnx/model.onnx`
- `TripoSG-fc5c40990181e2a756c4e0b1c2f4d6b5202faf8c` from VAST-AI-Research/TripoSG at the matching commit. The script adapts this scratch copy to use scikit-image marching cubes on Windows.
- `weights/` from VAST-AI/TripoSG, revision `2c1c516d22d58db486a058d98d31bb6177344e06`, including the model index, scheduler, DINOv2 image encoder and feature extractor, transformer and VAE.

The local pipeline uses CUDA PyTorch, Pillow, NumPy, SciPy, OpenCV, ONNX Runtime, trimesh, fast-simplification, meshoptimizer 0.2.30a0, scikit-image 0.25.2 and the TripoSG requirements including diffusers 0.32.2, transformers 4.48.3, peft 0.14.0 and huggingface-hub 0.29.3. Rebuild the reference index after changing photos. Move any old mask for that ID out of `outputs/reconstruct/masks` before regenerating it. Each SKU must have a unique source in `public/site/shop-media/edition-*`.

```sh
node scripts/export-editions.mjs --references
python scripts/edition-masks.py 44
python scripts/reconstruct-editions.py 44
python scripts/finish-editions.py 44
node scripts/render-editions.mjs hoodie-name-pen-cup --sample
```

Review the front, side and back against the reference. Correct material boundaries, orientation, fine features and supports in `finish-editions.py`. Render the final media, run `npm run test:cloudflare` and build the site. Keep intermediate geometry and model weights out of the release.

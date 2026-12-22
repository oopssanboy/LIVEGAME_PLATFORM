# Team Battle — 3D Rendering Evaluation

## Current decision

The production OBS scene remains Canvas 2D. The game already supports up to 300 living units. The current unit art is a cached transparent render of a 3D asset plus lightweight procedural role overlays, attack poses and skill effects. This provides a consistent low-poly look without creating a separate animated skeleton for every unit.

## Candidate path for a 3D prototype

- Load `.glb`/`.gltf` with Three.js `GLTFLoader`.
- Start with one hero, one boss or a small set piece; do not enable 3D for every troop by default.
- Keep combat state authoritative on the Node.js server. The 3D client should only render server snapshots and animation events.
- Measure CPU frame time, GPU frame time, memory, draw calls and OBS Browser Source FPS at 1, 10, 30 and 100 animated characters before deciding whether to increase the count.

## Why not use one skeleton per troop immediately?

A low-poly Knight asset is available as a GLB prototype (approximately 5,800 triangles, 949 KB and 25 animation clips; CC0 1.0 according to its asset listing). This is useful for a hero prototype, not proof that hundreds of independently animated characters will perform well. A skinned character requires per-instance pose/skeleton evaluation and animation updates.

Three.js `InstancedMesh` can reduce draw calls when many objects share geometry and material. It does not automatically merge independent skeletal animation states into one cheap crowd animation. For a large crowd, a later prototype should investigate GPU skinning, crowd animation textures, animation clip quantization or a small number of shared animation states.

## References

- Three.js GLTFLoader: https://threejs.org/docs/#examples/en/loaders/GLTFLoader
- Three.js InstancedMesh: https://threejs.org/docs/#api/en/objects/InstancedMesh
- Three.js glTF loader guide: https://threejs.org/manual/#en/load-gltf

## Recommendation

Keep Canvas 2D for normal troops and add 3D only to low-count hero/boss moments. Promote real-time 3D to the default renderer only after a local OBS benchmark shows stable frame pacing on the target host hardware.

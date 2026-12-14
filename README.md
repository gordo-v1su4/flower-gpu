# Flora GPU

Fourteen procedural specimens with editable petal surfaces, directional wind, mouse interaction and reversible blooming. Built with Three.js 0.184, WebGPU/TSL, TypeScript, Vite and Bun.

The collection extends the [November 14, 2026 review checkpoint](docs/rebuild-checkpoint-2026-11-14.md). Petal shapes, wind response, venation and pigmentation are procedural approximations. Some petals can still intersect during bloom.

## Run and verify

Use Bun 1.4.4 and the committed `bun.lock`.

```bash
bun install --frozen-lockfile
bun run dev
bun test
bun run build
bun run preview
```

A WebGPU-capable browser is recommended. `document.body.dataset.backend` reports the active backend. A static fallback illustration remains while initializing or if initialization fails. The WebGL fallback has not received the same visual acceptance coverage as native WebGPU.

## Controls

- Select flowers directly, with Previous/Next, or the arrow keys. Specimens retain edits when switching during the current page session and never morph into other species. Reload restores the last species name, but not all parameter edits.
- **Botanical studio** toggles all controls. **Flower form** offers Natural, Airy and Full proportions. Manual changes to length, width or petal count show Custom. The lily has six tepals and the passionflower has ten. These counts stay fixed across forms.
- The default inspection view is **Top**. Drag to orbit or scroll to zoom. **Stage → Inspection views** provides Front, Side, Top, Below, Three quarter and Free orbit without interrupting playback.
- **Growth** provides Closed Bud, Half Bloom, Full Bloom and continuous Progress. The bud expands and unfolds together. Closed Size defaults to 59% of the head scale and 46% for the poppy. Most species also fold into rounded shells around a smaller core.
- **Wind** bends the stem, moves the attached leaves and head, and ripples the petal tips. Strength defaults to 0.4 and Petal flutter to 0.75. The outer petals have the most freedom to move. Adjusting a wind slider while paused starts Wind.
- **Mouse brush** bends petals along a swipe or orbit drag. **Brush strength** changes the displacement and **Response (ms)** changes how quickly the petals follow and settle. The brush works while playback is paused. Reduced motion starts with the brush disabled.
- **Bloom** cycles between bud and flower with a longer pause at full bloom. **Growth → Bloom speed** changes the playback rate. **Orbit** turns the flower in the current view. Space pauses and resumes playback. Reduced motion starts paused.
- **Light setup** switches between Soft studio, Backlit and Daylight in every view. Backlit follows the camera. **Stage → Lighting** adjusts exposure, key, back, fill, environment, angle and height.
- **Petal finish** switches between Botanical, Veined and Smooth. **Translucency** controls backlighting and partial transparency, with greater opacity along veins and at the base. **Material → Surface** adjusts texture detail, vein contrast, roughness and specular highlights. Procedurally generated maps combine branching veins, fine fibers, pigment variation and surface relief. The lily has a separate freckle mask.
- **Advanced** contains geometry, proportions, seeded variation and curvature. The curve editor shows the longitudinal guide. Each species responds differently to outline and cup settings.

## Species

| Specimen | Current construction |
| --- | --- |
| Copper Rose | 21 nested cups; small tightly curled center, larger outer petals, top-quarter lip roll, root-pivot proportions |
| Velvet Dahlia | 160 cupped petals including 48 small folded center petals; staggered cascading layers |
| Sunburst Dahlia | 108 swept, rolled rays on a low, spreading flower head |
| Soft Peony | 64 broad rounded petals; common template scaled from the bottom, offset layers, opening outer petals, recessed stamens |
| Chrysanthemum | 144 narrow curved petals with length/width variation |
| Stargazer Lily | Two layers of three recurved tepals around raised stamens |
| Passion Flower | Petals, corona filaments, and retracting central anatomy |
| Blue Anemone | Two staggered whorls of six blue-violet petals around a pale halo and indigo stamens |
| Field Poppy | Four rippled petals in opposing pairs around dark stamens and a ribbed capsule |
| Oxeye Daisy | 26 ivory rays around a domed disk of golden florets |
| Sunflower | Two staggered rows of 24 pointed yellow rays around a spiral of 1,680 florets with open cups and pollen at the rim |
| Garden Cosmos | Eight pleated pink petals in alternating layers with notched rims and a small yellow disk |
| Pompon Mum | 288 individually curled florets forming a peach and cream dome |
| Sacred Lotus | Three staggered rings of pink-edged petals, a tapered seed head and golden stamens |

## Structure

- `src/specimens.ts`: independent settings, switching, and resource ownership.
- `src/speciesSurfaces.ts`, `src/surface.ts`: species evaluators and rose/dahlia surfaces.
- `src/prepareSurface.ts`, `src/surface.worker.ts` prepare poses and normals off the main thread. GPU interpolation uses seven poses for specimens with at least 100 petals and twelve for smaller counts. The open pose is the base mesh. All other poses use relative offsets so wind and pointer motion persist after the first preview.
- `src/contacts.ts`: sampled surface contact checks and bounded relaxation.
- `src/surfaceFlower.ts`, `src/anatomy.ts`, `src/passionflower.ts`: rendering ownership and supporting anatomy.
- `src/petalMaterial.ts`, `src/surfaceTextures.ts`: locally generated pigment, vein, normal, and roughness detail.
- `src/wind.ts`, `src/playback.ts` and `src/flowerCenters.ts` handle directional gusts, bloom timing and instanced flower centers. `src/brushField.ts` integrates local motion on a small grid of damped springs.
- `src/lighting.ts`, `src/main.ts` manage lighting and inspection cameras. `src/petalBrush.ts` tracks the pointer in screen coordinates.
- `src/gui.ts`, `src/presets.ts`: studio controls and specimen defaults.

The older `flowerMaterial.ts`/`place.ts` path remains as legacy/reference code; it is not the active independent-species surface pipeline.

## Remaining issues and next work

1. **Clearance.** The lily and cosmos use alternating heights where adjacent petals overlap in projection. Passionflower petals stay in separate angular sectors. Extreme wind and shape edits can still cause intersections. Contact counts measure proximity at sample points. A count of -1 indicates skipped sampling.
2. **Underside and flower base.** Roots are anchored inside the receptacle, but the transition can expose a pinched/folded neck, center-bottom pieces, or an artificial calyx. Inspect from Below and Side before another attachment pass.
3. **Rose profile and edges.** The higher central spiral and rolled guard petals are procedural. Large curve edits can still produce angular rims.
4. **Material approximation.** The renderer approximates scattering and thin tissue with shading and opacity. Draw order favors the top view. Strong backlighting can wash out pigment and some overlapping petals can look too opaque from below.
5. **Botanical refinement.** Peony layer repetition, dahlia center packing, chrysanthemum irregularity and passionflower filament clearance remain areas for review.
6. **Preparation cost.** A worker prepares the current bloom state first and sends a static preview with normals while it builds the other poses. Wind and orbit continue during preparation. High segment counts and repeated edits can still take several seconds and substantial memory.
7. **Asset provenance.** This project generates the petal maps. The inherited `public/environments/studio.hdr` predates this rebuild. Establish the source and license before reusing the asset outside this project.
8. **Framing.** Fixed inspection framing can let large blooms extend behind the controls panel.

No physics simulation, engine migration, DLSS integration, or external rendering service was added.

## Verification

The current suite includes directional wind, pause and resume timing, preview consistency, deterministic texture generation and anchored surfaces for every specimen. Run `bun test` and `bun run build`.

### November 2026 checkpoint

The checkpoint passes **32 tests** and `bun run build`. Tests cover edit/resource ownership, finite anchored surfaces through bloom, triangle contact behavior, peony template proportions, dahlia stagger, orchid bud area, and rose width/curve/height/proportion controls. Browser review covers top, side, front, below, closed, half, and open states. Local ignored screenshots are in `evidence/rebuild/`; `release-*` captures supersede older comparisons for rose, dahlias, and peony. See [the detailed checkpoint](docs/rebuild-checkpoint-2026-11-14.md).

Native WebGPU was verified. On the reviewed desktop/browser, 120-frame averages were 16.67 ms/frame, approximately 0.50 ms CPU submission for the rose with contact shading and 0.58 ms with contact shading plus DOF. These are observed frame intervals/CPU submission times, not isolated GPU timings or cross-device promises.

## Publishing

The reviewed source is committed to `main` and pushed to the GitHub remote. `vercel.json` configures Bun/Vite static deployment to `dist/`; publishing source does not itself verify an external production deployment.

The original parameter study was informed by https://moaaz-rafique.vercel.app/phyllotaxis/. This repository implements the flower surfaces, anatomy, TSL materials, and interface described above.

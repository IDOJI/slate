# Slate Mac icon

Original asset: `AppIcon-2026.png`. Built-in image generation was used (not the API/CLI fallback). This is an original refinement of Slate's two slanted panels, not another app's icon. Transparent exterior, midnight indigo/violet tile and ivory panels; no text. The generation output was visually reviewed and its outer-edge artifacts removed in a targeted image-generation edit.

`../build-icon.sh` produces `Slate.icns` during the app build. `../tests/icon-bundle.sh` verifies all ten standard/Retina representations and alpha channels. Keep the source PNG in the repository; generated ICNS and iconset files belong in ignored build output. `Info.plist` references the packaged ICNS. Previous installed apps are retained when updating.

## Generation prompt

Use case: logo-brand. Asset type: production macOS app icon for Slate, a refined task and schedule manager. Create ONE finished square 1024x1024 icon asset, not a mockup or a sheet of options. A macOS rounded-square tile, face-on, centered, occupying about 88% of canvas, with genuinely transparent pixels outside its rounded silhouette. Evolve Slate's existing symbol of two offset parallel slanted slate panels: two beautifully proportioned overlapping pale ivory/lavender solid panels, together suggesting an abstract S and quiet forward progress. Elegant midnight indigo-to-violet tile, subtle satin ceramic depth and finely controlled edge highlights; softly sculpted panel bevels, restrained premium macOS product finish, clear strong silhouette that remains legible at 16-32px. Balanced centered composition, generous internal negative space, simple two-panel symbol, polished sophisticated not cartoonish. No letters, words, text, checkmarks, extra icons, borders, busy texture, lens flare, dramatic cast shadows, scene, laptop, dock screenshot, watermarks or brand imitation. Deliver only the icon itself on transparent background.

## Cleanup prompt

Use case: precise-object-edit. Edit target is this finished Slate macOS icon. Clean ONLY the outer silhouette and transparency: remove the stray white flecks above the tile, blue speckles and scattered pixels outside the rounded-square boundary. Ensure the exterior is genuinely fully transparent, with a continuous clean antialiased silhouette and no detached pixels or halos. Preserve the exact existing two ivory slanted panels, their placement, indigo-violet colors, bevels, tile dimensions, composition, lighting and internal artwork. Do not add or redesign anything. Output one square icon asset, no text or watermark.

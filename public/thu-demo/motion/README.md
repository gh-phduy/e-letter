# Original Acta opening film

## Persistent live curtains

The active films still end on the matching closed-velvet plate. The live continuation now belongs to `.hero-stage` inside the invitation: `maison/hero-curtains.css` and `shareholder-reveal.js` animate one permanent pair, which gathers and stays at both frame edges. Completion no longer hides or removes these panels. They scroll with the cover, leaving the later invitation sections unobstructed. The old baked-in curtain background has been replaced with `maison/optimized/shareholder-stage-bare-v2.webp`; prompt/provenance are in `maison/SHAREHOLDER_DESIGN.md`. The shared velvet texture and v2 film assets are unchanged. Opening duration remains 1.7 seconds, with a 2.1-second recovery timer. Prior notes about a temporary overlay being removed are historical.

## Current v2 sequence: envelope → closed velvet → one curtain reveal

This supersedes the older film/curtain timing below. The active 2.8-second film never shows the ivory invitation. Instead, closed velvet rises from the envelope, expands, and holds for 0.4 seconds. Its final plate exactly reproduces the live panels' geometry, shared texture, gradient and proportional piping. The live 1.7-second pull starts from this plate, revealing the prepared cover/name only once. A single cubic-bezier curve controls each panel from start to finish, avoiding the earlier easing resets. Gold light rises through the opening, then fades; it does not add a second full-screen flash.

| Active file | Size | Dimensions | Duration |
| --- | --- | --- | --- |
| `acta-opening-curtain-v2.mp4` | 954,827 bytes | 720×1280 | 2.8s at 60 fps |
| `acta-opening-curtain-tall-v2.mp4` | 1,110,476 bytes | 720×1560 | 2.8s at 60 fps |

Each has a matching `-poster.jpg`, `-storyboard.jpg` and authoring-only `-handoff.png`. The web page selects one MP4 and continues with the existing 54,970-byte velvet WebP; handoff PNGs are not downloaded by the invitation. The v1 films remain unused history. Rebuilding with the render script now writes these v2 names. The page's media query version prevents cached partial/older videos from being reused.

Real embedded browser instrumentation recorded the film ending at 2842ms, curtain starting at 2892ms, and curtain ending at 4578ms after activation. The letter was hidden during video playback; the name was immediately unblurred when the curtain started. Side-by-side rendered/live closed curtains matched visually. Final-frame mean RGB differences from the source plate were 2.13/255 and 2.11/255 after encoding. This verifies sequencing and handoff, not physical-device frame rate. Slow loading holds the closed curtain; reduced-motion skips the sequence.

## Velvet curtain extension

The envelope film now hands over to a live 1.85-second velvet-curtain reveal. Two mirrored panels pull outward and gather using GPU-friendly transforms; a warm center light fades using opacity. The live invitation and recipient are fully drawn underneath, without the old 2.8-second name stagger. This lets the curtain adapt to portrait, narrow and short landscape viewports without embedding personal names in video. No additional film is downloaded.

New asset: `curtain-velvet-v1.webp`, 720×1080, 54,970 bytes; shared by both panels and preloaded. Generated with built-in ImageGen, then mechanically resized/encoded. The original PNG remains at `C:/Users/DUY/.codex/generated_images/01a211af-d58e-75b3-8e60-34333c674e3b/exec-7a0b4041-59fa-4446-b488-347bd95d1934.png`.

Prompt:

> Original premium theatrical curtain material for an elegant Acta anniversary invitation. Portrait 2:3, full bleed perfectly front-on photorealistic deep oxblood burgundy velvet stage curtain, entire canvas filled with tall heavy vertical pleats from top to bottom, rich thick fabric, fine visible pile and subtle silk sheen on raised folds. Several generous undulating vertical folds with slender black cherry shadow valleys and restrained warm crimson highlights, soft warm light from the center-right, luxurious grand gala theatre atmosphere. Material evenly fills all four edges. No room, no stage floor, no backdrop, no props, no top rod, no swag or valance, no letters, no logos, no gold trim, no hands, no flowers, no glowing effects. The result will be mapped to two mirrored physical drape panels that pull apart, so prioritize beautiful realistic folds and seamless solid fabric coverage with no transparent or empty areas.

Curtain state is cleared by animation completion or a 2.3-second fallback; reset/replay and mid-opening reduced-motion changes are handled. The motion stylesheet adds no recurring animation loop. Main-preview checks observed the closed curtain and successful reveal into the immediate, unblurred name. No physical-device frame-rate claim is made.

The active opener is an original 2.5D motion composition, rendered locally from two new ImageGen materials and the approved Acta architectural cover. No frames, source code, soundtrack or motion footage from the birthday demo are used in these MP4s. The birthday reference was studied for the physical flap/seal movement and reveal pacing.

| Asset | Dimensions | Duration / rate | Bytes |
| --- | --- | --- | --- |
| `acta-opening.mp4` | 720 × 1280 | 4.2 seconds / 60 fps | 1,499,087 |
| `acta-opening-tall.mp4` | 720 × 1560 | 4.2 seconds / 60 fps | 1,751,894 |

Both files are H.264 High profile, yuv420p, MP4 fast-start, silent. Only one version is requested, selected from the initial viewport aspect ratio. Matching JPEG posters provide the closed envelope. The material WebPs and storyboards are authoring/review assets and are not loaded by the invitation.

## Direction and timing

- 0–0.75 s: restrained camera push, gold glint across the A seal.
- 0.68–1.92 s: embossed burgundy flap tilts open with the seal attached.
- 1.05–2.95 s: the ivory/gold card emerges; paper panels move apart and recede.
- 0.95–2.95 s: one warm reveal bloom, with the champagne exposure peak at 2.08 s and restrained gold dust.
- 2.30–3.72 s: the card expands to the exact live-cover bounds.
- 3.72–4.20 s: hold the same blank cover as the live interior. Once the video ends and the image/fonts are ready, the parent reveals the iframe and sends the title-reveal message.

There is no live canvas/WebGL renderer in the page. The browser decodes the finished video. Reduced motion opens the readable invitation directly. Playback rejection/error and a 7.5-second watchdog prevent an indefinitely stuck opener. A late interior holds the final frame for up to 1.5 additional seconds. Same-origin messages also handle late iframe loading and replay.

## Rebuild

`scripts/render-letter-opening.cjs` uses `@napi-rs/canvas` (available in the authoring runtime) and a supplied FFmpeg executable. It writes both aspect variants, posters, and contact sheets. FFmpeg is not bundled into the website and is not a production runtime dependency.

```powershell
node --expose-gc scripts/render-letter-opening.cjs '<path-to-ffmpeg.exe>'
node scripts/build-shareholder-maison.cjs
```

The final image remains `../maison/optimized/shareholder-hero.webp`. If this changes, rerender both videos and update the parent media version to invalidate browser caches. `../maison/shareholder-reveal.js` gates the hero copy; the builder content-hashes this helper and its CSS in the generated HTML.

## Generated source images and prompts

Tool: built-in ImageGen, not the API/CLI fallback. The original PNGs remain under `C:/Users/DUY/.codex/generated_images/01a211af-d58e-75b3-8e60-34333c674e3b/`. Delivery copies are WebP, with the seal alpha preserved.

### `embossed-burgundy.webp`

Original: `exec-2aded154-5efa-4d20-8794-2f6ccc69db55.png`.

> Create one original photorealistic luxury stationery material texture, portrait 2:3. Full-bleed straight-on macro burgundy oxblood thick embossed paper with an elegant large-scale botanical acanthus relief, deep but subtle blind embossing, warm cinematic raking light from upper left, tactile fine leather-paper grain. Rich dark wine red, maroon shadow valleys, restrained warm copper red raised edges. Continuous uniform material filling every edge. No envelope seams or folds, no objects, no frame, no gold, no wax seal, no lettering, no symbols, no gradients to black, no vignette. This will be the real photographic material texture mapped onto a code-animated 3D invitation envelope for Acta shareholder gala, matching warm champagne gold and ivory architecture.

### `acta-gold-seal.webp`

Original: `exec-bc67e80f-d7eb-4307-92b8-ef27a90f0afc.png`.

> Create an isolated single round champagne-gold wax seal for a high-end corporate invitation, perfectly front facing, circular, centered, transparent background. Photorealistic real metallic gold wax with slightly irregular thick scalloped outer rim, two finely incised concentric rings, subtly domed central surface. One elegant embossed capital serif letter A in the middle, engraved antique Roman serif, no other lettering. Restrained Art Deco fan motif very subtly embossed above the A. Warm directional studio light upper left, luscious gold specular highlights, amber shadow edges, lifelike embossed relief. The seal nearly fills the square canvas with a small transparent margin; no cast shadow outside object, no surface, no paper, no wedding motif, no cake, no birthday symbols. Premium Acta shareholder assembly invitation medallion.

## Verification

Browser: 390×700 selects the standard clip; 390×844 selects the tall clip. Both report 4.2 seconds, finish into the correct shareholder cover, reveal the full heading, retain scrolling/FAQ interaction, and have no document horizontal overflow or broken interior images. Native iPhone Safari was not available for testing. Encoded frame rate is 60 fps; no numerical device playback/frame-drop measurement is claimed.

Lifecycle checks using the actual parent script in an isolated DOM passed: normal completion, tall selection, late ready message, missing-ready timeout, rejected playback, media error, watchdog, reduced motion, duplicate-open suppression, and reset. Final decoded video frames match the resized cover with mean RGB differences of 2.59/255 (standard) and 4.68/255 (tall), accounting for resampling and lossy encoding. Script syntax and CSS parsing passed.

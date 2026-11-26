# Acta shareholder invitation

## Current cover: separate architecture and permanent curtains

`optimized/shareholder-stage-bare-v2.webp` (960×1440, 114,562 bytes) is the active architectural background. It removes the baked-in red drapes so `createHeroCurtains` can render the actual two moving panels above it. The panels remain gathered at the sides after opening; no second pair replaces them. `hero-curtains.css` owns both their closed and parked geometry. Original `optimized/shareholder-hero.webp` is retained unchanged as an earlier approved source.

Created with the built-in ImageGen tool in edit mode, using the old hero as the edit target; resized and WebP encoded locally. Source output: `C:/Users/DUY/.codex/generated_images/01a211af-d58e-75b3-8e60-34333c674e3b/exec-e07c675c-b126-4372-85aa-6e2b763ab772.png`.

Final edit prompt:

> Edit this exact existing invitation stage image for animation compositing. Remove ONLY the two burgundy velvet curtain drapes at the far left and far right. Reconstruct the warm ivory embossed-paper wall and the small hidden portions of the gold architectural columns behind those curtains. Keep the same full-bleed portrait 2:3 canvas, straight-on symmetrical proscenium arch, identical top golden Art Deco fan ornament, thin gold borders, two fluted champagne-gold columns and capitals, ivory paper center texture, illumination, and bottom stone stage step. Preserve the placement, proportions, color, and detail of all existing architecture as closely as possible. The entire central ivory blank text area must remain empty and visually the same. The final result must have no fabric, no curtains, no drapes, no red areas, no people, no text or lettering, no new ornaments. It is the unchanged architectural base layer that will sit behind the SAME two separately animated burgundy curtains which close over and permanently frame this background.

Latest event content: the user's supplied seventh-anniversary poster is now the event source of truth. `../event.json` stores the confirmed community name, theme, date (05.12.2026), time (15:00–21:00 Asia/Ho_Chi_Minh) and Gala venue/address. The hero reads “Đại tiệc 7 năm” with Nguyễn Phương Duy, and a lightweight gold 7 medallion introduces the celebration. The original red/gold motion and Maison geometry remain. `shareholder-event.js` supplies anniversary/event-frame extensions; `scripts/shareholder-event-content.cjs` updates the existing sections. Map/calendar links and a real countdown replace pending date/venue placeholders. Earlier shareholder-assembly content below is historical.

Current interior: `shareholder.html`, the Maison-derived `maison-shareholder.js`, and `shareholder-maison.css`. The parent page retains Maison's component geometry, typography, timeline, event details, menu, expandable materials, RSVP and FAQ structure. The illustrations are now specific to a shareholder assembly, with a burgundy/gold palette throughout. The approved red/gold frame remains the hero and extraction-card artwork. `shareholder.css` and `shareholder.js` belong to the rejected standalone layout and are not loaded.

The repeatable adaptation is `scripts/build-shareholder-maison.cjs`. It parses the pristine local reference bundle, replaces the translation/config objects and a few wedding-specific literals/assets, and writes a separate derived bundle plus `shareholder-content.json` for review. The original reference bundle is preserved. Unknown event dates render as dashes, and calendar/location controls are pending rather than using the original wedding's data. Typography follows Maison's handwritten style using Great Vibes with verified Vietnamese coverage; the layout remains Maison's. Forms remain local preview only.

## Content and presentation

- Burgundy, champagne gold, and ivory replace the wedding palette and floral cover.
- A geometric, embossed architectural cover is used both in the extraction transition and the interior to preserve continuity.
- The structure remains a long invitation: cover, personalized welcome, shared values, event details, provisional agenda, appreciation dinner, attire, meeting materials, attendance feedback, practical support, FAQ, and closing.
- Wedding names, rings, couple story, gift registry, bank details, and destination-wedding recommendations are absent from the current interior.
- No event date, venue, business results, legal attendance requirements, or document links are invented. Unknown information is visibly pending.
- The recipient remains a fictional preview fixture. The form validates locally, never calls an API, never persists a response, and explicitly states that nothing has been sent to organizers.

## Assets

New hero: `optimized/shareholder-hero.webp` (960 × 1440, 145,626 bytes). Generated with the built-in ImageGen tool, then resized/encoded for delivery. Original generation retained at `C:/Users/DUY/.codex/generated_images/01a211af-d58e-75b3-8e60-34333c674e3b/exec-4fdc2c7b-b589-4ed8-b8d6-e90d1ce17e29.png`.

Final generation prompt:

> Create a premium photorealistic material illustration for a corporate shareholder assembly and gala dinner invitation. Portrait 2:3 format, perfectly straight-on, full bleed. Symmetrical Art Deco proscenium arch: dark oxblood burgundy velvet drapes only at the extreme left and right, slender brushed champagne-gold fluted architectural columns near the side margins, finely embossed warm ivory woven-paper center occupying 60 percent of width, with a large clear blank central area for later text. A small geometric fan/sunburst golden architectural ornament at top center, precise understated fine gold border lines, elegant subtle relief embossing. Lower edge a quiet understated stone stage step, not a staircase. Restrained business formal luxury, real tactile paper and metal, soft warm light and natural shadows. No lettering, no numbers, no logos, no flowers, no pearls, no rings, no hearts, no cake, no wedding imagery, no people, no furniture. All decorative detail is confined to perimeter; central middle two-thirds is empty cream paper for a readable event title.

The interior uses local Noto Serif for body text and Great Vibes with Vietnamese coverage for Maison-style script headings. New native SVG linen, columns, Art Deco frame, crest, growth, dialogue and transport ornaments are generated by `scripts/build-corporate-ornaments.cjs`. The red exterior is intentionally retained per the accepted direction.

### Shareholder illustration set

The four new WebP assets in `corporate/` total 701,356 bytes. They replace the baked-in wedding pictures, rather than only relabeling them. The timeline preserves the original five image/text rows: reception desk, podium, annual report, roundtable dialogue, and banquet place setting. Report/certificate art replaces rings, bouquets and gift flowers; the formal attire illustration replaces bridal attire; a corporate gala stage replaces floral architecture. No extra video or animation loop is added.

Generated with ImageGen; original PNGs remain under `C:/Users/DUY/.codex/generated_images/01a211af-d58e-75b3-8e60-34333c674e3b/`:

| Delivered asset | Original PNG | Generation direction |
| --- | --- | --- |
| `corporate/timeline.webp` | `exec-9507b6cb-b561-424c-bca5-dd848df63780.png` | Use the reference timeline as a placement guide; burgundy woven panel with five gold embroidered corporate icons at 18/37/50/67/84 percent height on the left, blank right half, geometric gold divider and border; no wedding symbols or text. |
| `corporate/report.webp` | `exec-bf3fe6e5-38e2-4ee1-9493-85847de8c9e6.png` | Transparent champagne-gold embroidered open annual report, growth chart, rolled certificate and seal, no lettering. |
| `corporate/hall.webp` | `exec-ccc5f0ae-bf28-4f83-ac13-157b26a107cc.png` | Transparent wide corporate gala stage, podium, fluted columns, shallow steps, burgundy drapery and gold Art Deco sunburst; no wedding imagery or lettering. |
| `corporate/attire.webp` | `exec-bc58fd14-957a-48f4-8118-dff2c74fab8f.png` | Transparent gold embroidered formal guests in burgundy business suits and evening attire; no bridal dress, flowers or couple pose. |

The builder maps all wedding illustration slots to these assets or the native vector ornaments, while preserving the reference layout. Its generated HTML content hashes invalidate JS/CSS caches. Venue/time placeholders wrap inside the event arch; the RSVP uses a burgundy form surface and readable Vietnamese labels. See `../reference/SOURCE.md` for the preserved reference study's provenance.

## Verification

Browser checks: red opening and extraction transition, new cover, correct recipient fixture, all 12 sections, no prior wedding copy in rendered text, native FAQ expansion, local attendance-form success, and no horizontal overflow at 320px and desktop. JavaScript syntax and Git whitespace checks passed. This is still a local preview; recipient tokens, real event data, organizer delivery, and live RSVP persistence are separate work.

Latest red/gold pass: verified the five replacement timeline illustrations, attire, event arch, burgundy form, FAQ expansion, zero broken loaded images, no remaining wedding image URLs in the rendered interior, and no document horizontal overflow at 320px/375px. JavaScript syntax and CSS parsing checked. No production build, backend or live delivery was changed.

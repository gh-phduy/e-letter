# Letter experience prototype

## One persistent pair of curtains

The two live velvet panels now belong to the cover's `.hero-stage`, rather than a temporary parent overlay. They begin closed, gather with one 1.7-second easing curve, and remain at the two edges of the gold frame. No panels are removed or replaced after opening. The cover background is now a separate curtainless architectural plate (`shareholder-stage-bare-v2.webp`, 114,562 bytes), avoiding a swap to baked-in drapes. Both panels reuse the existing velvet texture; the opening film stays unchanged. The child reports its actual animation completion to the parent, with a 2.1-second fallback, replay cleanup and reduced-motion handling.

The parked panels use proportional transforms and matching mirrored clipping shapes. They scroll with the cover and do not overlay later invitation sections. At short viewport heights, the closed stage initially matches the viewport and expands to the cover's existing 640px minimum height during the pull. Typography stays in the protected center area.

Browser verification at real iframe sizes 280×568, 320×568, 390×844, 480×320 and 768×1024 confirmed exactly two panels, identical DOM nodes before/after opening, final scale 0.24, correct stage bounds and no document horizontal overflow. The main preview completed the film-to-curtain sequence and scrolling moved the entire curtain stage offscreen with the cover. Temporary lifecycle checks covered origin validation, repeated opening messages, animation completion, parent/child fallbacks, late interior, playback watchdog/error, replay, reduced motion and preference changes. The temporary browser review page was removed. Native iPhone Safari/FPS measurements remain untested. The asset prompt and provenance are in `maison/SHAREHOLDER_DESIGN.md`.

Earlier motion descriptions below are historical where they refer to removing a parent curtain overlay.

## Motion continuity correction: reveal the invitation once

The previous 4.2-second film revealed the ivory cover before a newly closed curtain covered it again. Its multi-stop curtain keyframes also restarted easing within each segment. Both caused the reversed/hesitant rhythm reported by the user.

The active v2 films instead reveal an enclosed velvet stage from the envelope and end on closed curtains. `render-letter-opening.cjs` renders the same 50.5%-width mirrored panels, normalized texture mapping, lighting gradient and proportional gold piping used by the live curtain. The first live curtain frame therefore continues the film's final plate. The ivory cover is only revealed once, when these panels pull apart. A single cubic easing curve runs from the closed to the open state without intermediate velocity resets. All recipient text is already prepared behind the curtains.

Timing: 2.8-second film (including a 0.4-second matching closed-curtain hold), followed by a 1.7-second pull. Playback uses the film's ended event, not a guessed cutoff. A late interior simply holds closed velvet. The curtain fallback is 2.1 seconds; the playback watchdog is 6 seconds. The reduced-motion/error/replay handling is preserved. New files: `acta-opening-curtain-v2.mp4` (954,827 bytes) and `acta-opening-curtain-tall-v2.mp4` (1,110,476 bytes). Legacy films remain unused.

A temporary browser review compared the rendered final plate with the initial live curtain side by side and instrumented the real embedded opening. Observed order: video playing at 55ms with the letter hidden; video ended at 2842ms; curtain animation began at 2892ms with the hero visible and name animation `none`; curtain ended and hid at 4578ms. There was no invitation exposure during the envelope film. The main preview also completed the full sequence. Final decoded frames differ from the source curtain plate by a mean 2.13/255 (standard) and 2.11/255 (tall) RGB levels, consistent with lossy encoding. These are continuity/timing checks, not device FPS measurements. The review page was removed afterward.

## Responsive text safety, immediate name and velvet curtain

The countdown now reserves separate grid tracks for decorative columns and live text. Its heading/date sit above the columns; numbers and the closing message wrap inside the protected center track. Column SVGs explicitly stretch to the track height. This replaces the former absolute art overlay that covered the text. The illustrated agenda has a 700px minimum canvas height so adjacent descriptions do not overlap at narrow widths.

The cover has a 640px minimum height. A short landscape viewport scrolls the cover instead of compressing its typography. Recipient size responds to both the cover's width and height, with a slightly raised name block to clear the divider. Inherited blur/stagger animations, including the 2.8-second name delay, are disabled for the hero text. All cover text is ready together behind the curtain.

After the existing envelope film, two mirrored burgundy velvet panels gather and open over 1.85 seconds with a warm center light. The live cover and recipient are already visible underneath. The overlay animates transforms/opacity only, adds one shared 54,970-byte WebP and is removed on animation completion, with a 2.3-second fallback. Replay clears the curtain and timers. Reduced motion skips it, including when the preference changes mid-opening. Focus moves into the letter after the curtain finishes. Image provenance/prompt are in `public/thu-demo/motion/README.md`.

Verified using real iframe viewport dimensions: 280×568, 320×568, 390×844, 480×320 and 768×1024. Every case had no document horizontal overflow, one-line recipient text, no title/name/divider intersections, no adjacent agenda-row intersections, and countdown content fully separated from both decorative columns. Name computed animation is `none`, opacity 1 and no blur. Main-preview checks observed the closed velvet curtain, completed reveal and corrected countdown. A temporary layout-review page was removed after verification. Physical device frame-rate measurements and native iPhone Safari checks were not available.

## Recipient calligraphy

The cover recipient now uses the local Great Vibes / Maison Script font with Vietnamese coverage, matching the invitation's handwritten headings. Responsive sizing (24–38px) and a wider centered name field keep Nguyễn Phương Duy on one line. The readiness helper explicitly preloads the recipient glyphs before the reveal. Browser verification at an actual 300px interior width confirmed one 32px-high name line, no text overflow, and a clear gap above the divider. No video or other illustration was changed.

## Confirmed event: seventh-anniversary celebration

The user's poster supplies the event facts now in `public/thu-demo/event.json`: Tiệc sinh nhật 7 năm, Liên minh Cộng đồng Affiliate Thực Chiến; “Hành trình 7 năm kiến tạo và lan tỏa giá trị hạnh phúc”; “Hội tụ – Tôn vinh – Vươn tầm”; 05 December 2026, 15:00–21:00 Vietnam time; Trung tâm Hội nghị & Tiệc cưới Gala, 415 Hoàng Văn Thụ, phường Tân Sơn Hòa, Thành phố Hồ Chí Minh. This event identity supersedes the earlier generic shareholder-assembly copy. The recipient remains Nguyễn Phương Duy for preview.

The existing red/gold Maison-derived structure and opening films are preserved. The live cover now carries the anniversary title, community, date/time and personal name. A new typographic gold 7 medallion introduces the anniversary story. The custom event frame shows the confirmed date, time and full venue/address, with map and calendar actions. Journey, proposed agenda, appreciation dinner, suggested attire, support, RSVP labels and FAQ are adapted to the event. No detailed running times, actual menu, RSVP deadline, achievements or contact details were invented; the five-part agenda is explicitly provisional.

`scripts/shareholder-event-content.cjs` applies the event copy; `maison/shareholder-event.js` adds lightweight presentational extensions to the existing bundle. The builder content-hashes the module import, generates the calendar and versions its link. No extra film or bitmap is required. The countdown targets `2026-12-05T15:00:00+07:00` and refreshes every 30 seconds. `acta-7-nam.ics` exports a six-hour event at 08:00–14:00 UTC, with CRLF, UTF-8-aware 75-octet line folding, escaped text and no recipient identity.

Verified in the browser: original film opens into the anniversary cover, correct personal name, medallion section, event frame/address, map target, FAQ expansion, 320px/390px layouts, zero broken loaded images and no document horizontal overflow. The calendar link downloaded successfully as `Acta-7-nam-05-12-2026.ics`. Script/module/CSS parsing and calendar timezone/duration/folding checks passed. Native iPhone Safari and importing into a real calendar account were not tested. Form submission remains preview-only; no campaign mail or live RSVP was sent.

## Recipient-name placement

The cover now places “Trân trọng kính mời” and Nguyễn Phương Duy beneath the two-line event title, above the divider and gala line. The name uses readable Vietnamese serif typography in burgundy; the event keeps Maison's script treatment. Hero spacing scales with both viewport width and height. The name is live React text outside the shared video, so changing a recipient does not require rendering a new film. `scripts/build-shareholder-maison.cjs` holds the preview recipient and synchronizes the hero, welcome salutation, parent opening labels and live status. This is preview data, not a production recipient-token implementation.

Verified the full video-to-name reveal and Vietnamese glyphs at 390×844, and non-overlapping title/name/divider bounds with no horizontal overflow at 320×568.

## Current opener: original Acta film

The red envelope now uses an original 4.2-second, 60-fps film rendered from newly generated burgundy embossed paper, a gold A medallion, and the approved architectural cover. A physical flap/seal opening leads through one warm golden bloom into the rising card. Standard (1.50 MB) and tall (1.75 MB) H.264 variants share an exact cover hold at the end. This replaces both the old reference clip and the live CSS extraction bridge; neither is loaded now.

The iframe prepares the cover and Vietnamese fonts, then reveals its text only after the parent finishes the opening. Reduced motion, rejection/error, watchdog, late load and replay paths remain usable. Browser verification covered standard/tall selection, complete reveal, FAQ interaction, zero broken images and no horizontal overflow. The encoded frame rate is 60 fps; device frame-rate performance was not numerically measured. Source prompts, render script, timing, asset sizes and validation are in `public/thu-demo/motion/README.md`. All previous opener descriptions below are historical.

## Mobile edges and closing credit

Removed the provider-credit row from the generated footer component while retaining the closing event title. The parent and interior use `viewport-fit=cover` and a burgundy `theme-color`; mobile shell/video and the iframe/hero use dynamic viewport height with small-viewport fallbacks. Artwork has no safe-area padding, while the floating sound control stays clear of system gestures. Verified the opening stage and inner frame occupy exactly 390×844 at x=0/y=0, no horizontal overflow, and no provider link or credit text in the rendered footer. Native iPhone Safari chrome was not available for testing; its toolbar remains browser-controlled.

## Current design: Maison structure, shareholder artwork, burgundy and gold

The active Maison-derived interior now replaces the wedding illustrations themselves: a gold embroidered five-step corporate agenda, annual-report/certificate artwork, formal business/gala attire, corporate stage, geometric frame, columns and supporting ornaments. All interior sections use burgundy surfaces, champagne-gold headings and cream body text. The approved architectural hero, exterior red envelope and extraction transition remain. Event labels wrap inside the arch, and the RSVP surface/labels match the new palette. `scripts/build-shareholder-maison.cjs` applies the content, asset mapping and cache hashes; `scripts/build-corporate-ornaments.cjs` creates the native SVG ornaments. Details and generated-image provenance are in `public/thu-demo/maison/SHAREHOLDER_DESIGN.md`.

Verified the real opening flow, the new timeline/attire/event/form graphics, FAQ interaction, zero broken loaded images, no old wedding art URLs in the rendered interior, and no document horizontal overflow at 320px/375px. New WebP illustration payload: 701,356 bytes total. No new video or looping animation. Older design descriptions below are historical.

## Current direction: preserve Maison; substitute wedding content

The active `maison/shareholder.html` now uses `maison-shareholder.js`, generated from the preserved Maison component bundle by `scripts/build-shareholder-maison.cjs`. The rejected standalone shareholder layout is no longer loaded. This keeps Maison's structure, illustration placement, transitions, programme, details, menu, expandable information, RSVP and FAQs. Shareholder copy replaces wedding fixtures; the approved red/gold hero frame and outer red envelope/extraction bridge remain. `shareholder-maison.css` only adapts Vietnamese script typography and hero positioning, and disables pending controls. This supersedes the standalone-design description below.

## Current interior: shareholder assembly and appreciation dinner

The active frame now loads `public/thu-demo/maison/shareholder.html`. It is a newly authored Vietnamese shareholder invitation based on the long-form structure of Maison, with an original burgundy/gold geometric cover shared by the extraction transition. It does not load the original wedding app, translations, registry, or images of rings/couples. See `public/thu-demo/maison/SHAREHOLDER_DESIGN.md` for current files, asset provenance, placeholders, generation prompt, and validation. The rest of this document records earlier prototype iterations.

## Envelope-to-interior transition

The red envelope now transitions through an ivory card using the same optimized Maison cover art as the interior. A burgundy ribbon and small gold medallion visually link the card to the envelope; the ribbon slides away while the card rises and expands to the viewport. The Maison frame is revealed when `card-extract` finishes (1.7 seconds), with a 2.1-second animation fallback. Reduced motion skips the bridge. No additional video is loaded; the existing cover image is reused.

The transition uses transform/opacity animation, with `will-change` only during extraction. The card is opaque from the first frame so the old seal does not ghost through it. The child frame's scrollbar is visually hidden while touch, wheel, and keyboard scrolling remain available, matching the bridge/interior widths. Verified desktop and 375px mobile opening, keyboard activation, animation completion, no horizontal overflow, and an interior FAQ interaction.

## Media optimization

The current page loads `reference/red-opening-lite.mp4` (174,334 bytes, 540×960, 0.733 seconds) instead of the 18,585,642-byte 2160×3840 source. Only the red opening is encoded; the birthday card is absent from this derivative. A small JPEG poster displays before playback. The clip's `ended` event now drives the transition instead of an imprecise `timeupdate` cutoff, with one 5-second fallback timer.

`scripts/optimize-letter-images.cjs` generates WebP derivatives under `maison/optimized/` and rewrites the local JS/CSS references. Transparent artwork is limited to 1024 pixels, opaque backgrounds to 1536 pixels. The 24 source images total 26,675,146 bytes; derivatives total 3,522,424 bytes (87% less). Source assets remain for comparison. Decorative `.sticker-float` loops are disabled by a small override stylesheet.

The local preview server streams MP4 byte ranges, compresses text responses with gzip, and provides ETag/cache headers. Verified HTTP 206 for a range, gzip for JS, and 304 for conditional image requests. Browser checks confirmed the new clip dimensions, no broken loaded images, opening into Maison, scrolling and an FAQ toggle. No DevTools trace or numerical FPS/Core Web Vitals measurement was available; file-size savings are measured, not a claim of a measured frame-rate improvement.

## Current review state: red exterior + full Maison interior

Per the latest direction, the exterior is the red sealed envelope (`reference/intro.mp4`), played only through the initial opening and stopped before the birthday greeting. At 0.65 seconds the video pauses on the next timeupdate event and the page reveals the interior after a short fade.

The interior is now the complete local Maison reference at `public/thu-demo/maison/`, inside a full-height iframe. It retains the original example names, date, copy, sections, images, fonts, and interactions for visual review. The former locally authored Acta banquet interior has been replaced. The original Maison opening overlay is bypassed so the user enters its content directly after the red envelope.

Reference assets and the original client bundle/CSS are stored locally. Only the opener bypass, asset paths, and local routing are adapted. A CSP blocks outbound API connections and form actions; form submissions are intercepted locally, so this preview does not send RSVPs to the reference site's service. No music or tracking script was copied. See `reference/SOURCE.md` for provenance and the production usage limitation. Earlier sections below describe superseded iterations.

Current opening correction: the page now plays only `reference/maison-opening.mp4`, a neutral embroidered ribbon/curtain sequence from The Maison. The birthday intro and reveal videos are no longer referenced or loaded by the page. The single clip's `ended` event reveals the Acta banquet cover; replay resets that clip to 0.1 seconds. Earlier descriptions of the two-clip flow below are historical.

## Banquet interior

The interior is now a banquet invitation inspired by The Maison: an embroidered ivory cover, personalized invitation, unconfirmed time/venue, a sample four-part programme, dress suggestions, and closing. The cover image provenance is recorded in `public/thu-demo/reference/SOURCE.md`. The visible footer and recipient selector have been removed. The default fictional name remains Nguyễn Minh Anh. Edit the `.gala-invitation` article in `public/thu-demo/index.html` for the actual approved event copy. The acknowledgement is still local UI only and does not submit an RSVP.

## Current visual reference

The local preview now studies the user-selected Happy Birthday template from The Digital Invite using its two public demonstration clips. See `public/thu-demo/reference/SOURCE.md` for provenance and the production rights/replacement requirement. The clips are local reference assets, not original Acta work. The previous CSS envelope remains hidden as historical prototype markup.

The opening waits for the intro clip, then the reveal clip, then displays the personalized HTML letter. Replay and recipient changes pause and reset both clips. Reduced motion skips playback; a playback error or rejection opens the readable letter, and a 20-second watchdog prevents a permanently stuck opening. All text remains outside the videos. No third-party photo or music is included.

Local design prototype: `/thu-demo/index.html` (static file in `public/thu-demo/`).

The page requires no application dependencies or third-party network requests and can also be opened directly in a browser. Keep the adjacent `fonts/` directory with the HTML file: it contains locally served Noto Serif fonts supporting Vietnamese and their SIL Open Font License. The page demonstrates a sealed envelope, wax seal interaction, staged opening, readable letter, replay, and three fictional recipient names. The acknowledgement is browser-local UI only; it does not persist anything. The document is marked `noindex, nofollow`.

The opening respects `prefers-reduced-motion`, supports keyboard activation and focus transfer to the letter heading, and uses a live region for state changes. The demo recipient selector resets the envelope and changes both the envelope name and letter salutation together. It never reads identity from a URL or accesses real users.

## Production integration after design review

- Add campaign and recipient delivery records with a unique `(campaignId, userId)` constraint. Decide whether the recipient name is snapshotted at send time or read from `User.fullName` at open time.
- Generate cryptographically random opaque tokens per recipient; store only their hashes, with explicit expiry and revocation. Resolve tokens on the server. Never accept a caller-supplied name or user ID as identity.
- Offer explicit campaign access modes: link possession for non-sensitive greetings, or authenticated account matching for private content. A shared bearer link cannot prove the viewer is its intended recipient. A letter token must not create an Acta login session or grant access to other account data.
- Return only the minimal presentation data. Prevent shared caching of personalized HTML/API responses (`Cache-Control: private, no-store`), avoid putting names in page metadata, and use `Referrer-Policy: no-referrer`. Keep tokens out of analytics and access logs where configurable.
- Render all variable text as text. Select one approved name source; handle empty/invalid names with a neutral greeting. Do not expose other profile fields.
- Extend the existing `MailNotificationsPublisher` with typed per-recipient jobs, deduplication, throttling, delivery status, and retry behavior suitable for this campaign. Preserve priority of existing transactional mail. Do not send live mail as part of previewing.
- Track explicit opening separately from automated email/link preview requests. Never consume a token or mark a human read on the initial GET. If acknowledgement is required, persist it through an idempotent authenticated/authorized endpoint.
- Wire the approved presentation into the application after checking route access, maintenance behavior, in-app-browser handling, and global overlays. This static prototype intentionally does not change those application policies.

No backend endpoint, production token, campaign send, migration, or real user access is included in this prototype.

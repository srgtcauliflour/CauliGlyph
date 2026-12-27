# CauliGlyph engineering handoff

**Owner** [SrgtCauliflour](https://github.com/srgtcauliflour) · **Repository** [CauliGlyph](https://github.com/srgtcauliflour/CauliGlyph) · **Snapshot** 28 December 2026 · **Package** 0.3.0

The [original reviewed implementation](https://github.com/srgtcauliflour/CauliGlyph/tree/dfd16c70313ba18b8b67d4585b500ce300fbfff0) now has [opt-in diagnostics and replay at b924ac0](https://github.com/srgtcauliflour/CauliGlyph/commit/b924ac00d228bc6625ec23700bccdc5766f5c94a). [6852bbf](https://github.com/srgtcauliflour/CauliGlyph/commit/6852bbfc6acda1547f2a816d6464ea2782cb7632) adds the optional comparison path, low-resolution retry and standalone camera test. The CC1 wire format and original throwing API are unchanged. Inspect the current branch and [Actions](https://github.com/srgtcauliflour/CauliGlyph/actions) for subsequent changes.

**Live lab.** [78b4ea4](https://github.com/srgtcauliflour/CauliGlyph/commit/78b4ea4245ae3e7f29d4ba7235b0180d4afc7599) adds local camera and video capture, looping playback, missing ranges and a shared receiver. See [README](README.md#send-a-sequence-and-scan-it) for the five-frame exercise. The camera test page remains a separate still-image benchmark.

**Start here for camera work.** Follow [CAPTURES.md](CAPTURES.md). Run `npm run camera` and open `dist/CauliGlyph-Camera-Test.html`. Display the three full-frame targets, collect photographs and export the local results. Keep originals for replay. The first three stills verified with [adaptive colour recovery](https://github.com/srgtcauliflour/CauliGlyph/commit/90ce7fd3552b58b1d160659aa261354a010ff469). No private photos are bundled.

## 1. The experience we are trying to build

Someone selects an arbitrary file on a disconnected device. The device displays a visual code or a sequence of frames. Another person can collect enough information using a camera, a saved image, or eventually a printed page, then recover the exact bytes locally. Neither person needs a network route to the other, an account, an online resolver or a shared service. The original idea was a “digital teleportation” experience. The light or the paper actually carries information.

The long-term research direction is to use **colour, geometry and time** together. Colour can carry multiple bits in one cell. Geometry determines how accurately a reader finds and samples cells. Time can carry additional independent data and recovery information. A design succeeds when people recover more verified bytes in less time on the hardware they own.

**The best next step is a larger independent real-camera baseline for today's CC1 frames.** Keep the current format readable. Learn whether focus, marker detection, colour classification, motion or incomplete capture costs the most transfers before expanding the palette beyond eight colours.

| If you are resuming work on… | Read first |
|---|---|
| A failed photo | §§5, 7 and 8. Start with its original generated PNG as a control. |
| App integration | §§2–4 and 10. Keep the host responsible for files and permissions. |
| More colour levels or higher data density | §§5, 6 and 9. Compare verified throughput at equal display size. |
| Live scanning or dropped frames | §§7–9. The lab supports camera, local video and stills. See web/live.js and tests/live.cjs. |
| A new implementation on another OS | [FORMAT.md](FORMAT.md), §10 and the fixed byte and raster checks. |

The owner chose separate products and an offline, platform-independent architecture. Future palette sizes, frame formats, performance goals and implementation order below are proposals. They are not release commitments.

## 2. Scope, history and integration boundary

- **CauliGlyph owns transport.** Accept bytes, render frames, locate and sample them, correct recoverable corruption, assemble parts and verify that the same bytes came out. The user may supply a short message, image, archive, compressed capsule or an empty file.
- **[CauliCore](https://github.com/srgtcauliflour/CauliCore) owns reconstruction.** It can shrink a payload or exploit a reference before optical encoding. Glyph has no dependency on it. Never require an FC1 header, dictionary, filename, minimum payload of 40 bytes or a particular file type.
- **Applications own the surrounding experience.** A host such as TransferMate decides how to pick files, display a symbol, obtain camera permission, persist progress, name the recovered file and expose it to users. TransferMate is a separate project. A change to its platform UI is outside this repository unless separately requested.
- **The channel must stand alone.** No IP address, URL lookup, paired hardware, cloud rendezvous, Wi-Fi, Bluetooth or required return connection. A receiver must be able to decode saved images after the sender has gone away. The browser camera adapter is optional.
- **Preserve exactness.** Do not colour-correct or re-encode an image *inside* the payload. Colour correction belongs on the optical capture. The recovered file can itself be any byte sequence.
- **Keep ordinary QR distinct.** A limited QR writer is included for short printable ASCII. Its reader is external. A normal QR app cannot interpret CC1 colour frames. The lab's 213-character QR choice is one fixed preset, not a universal QR capacity figure.

The earlier CauliCast 0.2 prototype wrapped all input in an FC1 capsule before rendering CC1. The split removed that coupling. When restoring an old sample, Glyph returns the original uploaded **capsule**. Feed it to Core to get the underlying file. Avoid automatic decoding based on a magic prefix. A user may be intentionally transporting a capsule as data.

## 3. Reproducible first run

Use Node 20+ from this repository's root. No third-party npm packages are required. Choose fresh output paths. The CLI creates its output directory and refuses to overwrite a file.

~~~sh
git status --short
git log -1 --oneline
node --version
npm test
node tools/lab.cjs
node cli.cjs send README.md glyph-check 3
node cli.cjs receive glyph-check recovered.md
node -e "const fs=require('node:fs');require('node:assert/strict').deepEqual(fs.readFileSync('README.md'),fs.readFileSync('recovered.md'))"
~~~

Open `dist/CauliGlyph.html` locally in a browser with Web Crypto. The generated HTML has its code embedded. Use **Load sample**, then **Test decode**. The check reads canvas pixels. For a multi-frame transfer it checks only the displayed frame. Save the PNGs individually or generate an entire folder using the CLI. Open **Decode**, choose images in any order and compare the saved bytes with the original. Use **Reset** for a different transfer or colour depth.

The lab's **Play** control advances every 650 ms by default and wraps. The sender can choose 250, 400, 650 or 1,000 ms. **Decode** offers a rear-facing camera preference, local video looping and still-image import. Reset and reload discard progress. UI previews are limited to small valid UTF-8 content. Always preserve the original extension separately.

**Baseline CI.** The [implementation workflow](https://github.com/srgtcauliflour/CauliGlyph/actions/runs/51870236705) passed on Windows, Ubuntu and macOS. It runs the Node tests and a file → PNG folder → exact file check. The Linux job uploads the offline lab. Cross-platform CI checks software behaviour. It has no physical camera or screen in the loop.

## 4. Architecture and public entry points

| Location | What lives there |
|---|---|
| [cauliglyph.js](cauliglyph.js) | Single CommonJS and classic browser library. Search by function name. The optical codec operates on byte and pixel arrays without a DOM. |
| [tools/capture.cjs](tools/capture.cjs), [tests/capture.cjs](tests/capture.cjs) | Deterministic controls, capture manifest replay, metrics, failure handling and golden CC1 raster |
| [png.cjs](png.cjs) | Node PNG adapter using built-in zlib. Handles supported pixel formats and PNG filters. Keep image container handling separate from the optical bitstream. |
| [cli.cjs](cli.cjs) | Batch send and receive, directory and size limits, numbered PNG output and exclusive destination creation |
| [web/template.html](web/template.html), [web/ui.js](web/ui.js) | Controls, canvas, still-image import, playback, partial assembly and downloads |
| [web/live.js](web/live.js), [tests/live.cjs](tests/live.cjs), [tests/browser.cjs](tests/browser.cjs) | Optional media adapter, controlled capture lifecycle tests and Chrome video checks |
| [tools/lab.cjs](tools/lab.cjs) | Offline HTML generator. Edit source and regenerate. The generated dist directory is ignored. |
| [FORMAT.md](FORMAT.md) | CC1 byte order, palette, field offsets, interleaving, masking, error correction and verification |
| [tests/smoke.cjs](tests/smoke.cjs), [tests/lab.cjs](tests/lab.cjs) | Boundary cases, invalid input, missing frames and the bundled UI with simulated controls |
| [tests/optical.cjs](tests/optical.cjs), [tests/jpeg.cjs](tests/jpeg.cjs) | Deterministic distortion and correction tests, plus an optional image recompression experiment |
| [examples/with-core.cjs](examples/with-core.cjs) | Optional integration with the sibling checkout. Production paths work without it. |
| [.github/workflows/test.yml](.github/workflows/test.yml) | Node 22 matrix and offline HTML artifact |

The module is available as `require('./cauliglyph.js')` or `globalThis.CauliGlyph` when loaded as a classic browser script. A minimal application can carry bytes directly.

~~~js
const glyph = require('./cauliglyph.js')
async function selfCheck(input) {
  const tx = await glyph.encode(input, {depth: 3})
  const rx = new glyph.Assembly()
  for (let i = tx.count - 1; i >= 0; i--) {
    const rgba = tx.frame(i)
    const part = glyph.readOptical(rgba)
    const bytes = await rx.add(part)
    if (bytes !== null) return bytes
  }
  throw Error('Transfer incomplete')
}
~~~

- `encode` snapshots a Uint8Array, including a Node Buffer. It computes a payload identifier and returns a lazy renderer. Render the frame you need. Do not retain thousands of RGBA images.
- `tx.frame(index, scale)` is zero-based. The scale is an integer from 2 to 19, default 8. It returns width, height and row-major RGBA data in a Uint8ClampedArray. Each 896 × 896 default raster occupies 3,211,264 bytes before PNG compression.
- `readOptical(image)` is synchronous and can throw. A successful result includes `index`, `total`, `size`, `depth`, `id`, `bytes` and `repairs`. The repair count is corrected codeword bytes for that frame. It is neither the number of bad pixels nor an estimate of missing frames.
- `inspectOptical(image)` returns a frame or null, an error string or null, and stage, timing, marker and per-attempt measurements in `diagnostics`. Log only the diagnostics. Browser Decode can save a report and, separately, the pixels of a single image with explicit user action.
- `Assembly.add` validates the identity and bounds, copies the fragment and returns null until the set is complete. After full verification it returns a Uint8Array, possibly zero-length. Track completion explicitly. An empty file is a valid result.
- `decode(images)` accepts a finite iterable or async iterable. It consumes all supplied images and throws on invalid or incomplete input. For continuous capture, use a persistent Assembly and catch individual frame failures. Stop on the first verified complete result.
- For asynchronous live adapters, serialise updates to one assembly or use transfer-specific queues. Avoid overlapping heavy decodes. Discard stale capture work once the transfer completes or the user resets it.

## 5. How a CC1 image carries data

The wire reference is [FORMAT.md](FORMAT.md). Keep these calculations handy when planning changes.

### Layout and usable capacity

The grid is 112 × 112 cells. Four dark rings with white centres establish the projective mapping. Two calibration strips provide eight swatches each. The data rectangle is **96 × 85 = 8,160 cells**. Data bits are packed most significant first. Multibyte header integers and CRC are little-endian. The lower depths use a subset of the same palette for data. The calibration strips still have all eight colours.

| Depth | Data colours | Encoded bytes | RS blocks | Payload bytes per frame | Frames for 1 MiB | CLI send limit in payload bytes |
|---|---:|---:|---:|---:|---:|---:|
| 1 | 2 | 1,020 | 4 | 732 | 1,433 | 1,499,136 |
| 2 | 4 | 2,040 | 8 | 1,496 | 701 | 3,063,808 |
| 3 | 8 | 3,060 | 12 | 2,260 | 464 | 4,628,480 |

For depth d the protected data holds `4 × d × 191` bytes. Deduct 28 header bytes and 4 CRC bytes to give `764 × d − 32`. For L payload bytes the frame count is `max(1, ceil(L / capacity))`. The last frame is padded. One empty file still uses one frame. A PNG's disk size and a payload's optical capacity are different quantities.

Depth 1 uses two tones for the data and coloured calibration swatches. A successful depth-1 screen test does not establish reliable greyscale photocopy support. Treat actual monochrome print and repeated photocopies as separate experiments.

### Sender path

1. `encode` takes a copy of the payload. The first 16 bytes of its SHA-256 digest identify the transfer. Depth and total payload length also belong to the assembly key.
2. `optical` writes CC1 magic, depth, length, frame index and identifier, then the payload slice and zero padding. CRC-32 covers the header and padded data.
3. `protect` encodes each block of 191 bytes into 255 bytes with 64 parity bytes. Interleave codeword bytes across blocks to spread spatial damage. Apply the reversible mask so long flat runs do not dominate the image. It is not encryption.
4. Place symbols into the grid and render the palette in `raster`. Preserve cell edges, orientation and the outer white margin. Preserve the original PNG for controls.

### Receiver path

1. `markers` applies a fixed luminance rule, finds connected dark components, scores size and shape, checks for a light centre, then selects one candidate per quadrant. Multiple unrelated square shapes, shadows and off-centre captures can break this stage.
2. `projection` maps ideal marker centres to the image. `readOptical` tries four cyclic orientations. It does not handle reflected frames. The mapping describes a flat surface. Bent paper and strong lens distortion can leave local offsets.
3. Each sample averages the centre and four nearby points. The reader estimates colours from both calibration strips and interpolates vertically. It finds the nearest permitted colour separately for each depth. Restricting the candidate colours improved lower-depth results in the prototype.
4. `frameData` tries depth 3, 2, then 1. It reconstructs bytes, reverses masking, deinterleaves and invokes `correct`. The Reed-Solomon implementation uses syndromes, error location and a finite-field solve. Up to 32 unknown erroneous bytes **per block** can be corrected. The first block's magic and depth provide early rejection. CRC and bounds must also pass.
5. When the first scan exhausts its candidates at 1.25–2.75 pixels per cell, `recoverPixels` refines ring centres and filters the marker crop. Above 2.75 pixels per cell, the alternative retry uses `adaptColours` to refine symbol labels across five horizontal bands. A single additional scan runs the same checks. Compare with `--standard-only`. The retry is enabled by default.
6. `Assembly` rejects mismatched transfers and conflicting duplicates, accepts exact duplicates, discards final padding, assembles by index and verifies the truncated payload digest. Never export partial bytes as a verified file. No current parity spans separate frames.

## 6. Costs, limits and failure handling

| Boundary | Current behaviour | Consequence |
|---|---|---|
| Payload API | 16 MiB + 48 bytes | Chosen to accommodate the JS Core envelope. A larger native Core capsule may exceed it. |
| Batch export | At most 2,048 PNGs | CLI limit is lower than the API ceiling at every depth. Estimate the count before creating output. |
| Batch import | Up to 4,096 PNGs from one directory | Keep unrelated files out. The strict CLI stops at an unreadable image. |
| Node image adapter | Non-interlaced, 8-bit RGB/RGBA PNG, at most 5 megapixels. CLI caps each file at 32 MiB. | Convert unsupported images outside the core or use a browser decoder. Avoid lossy conversion for a control. |
| Browser import | Supported still formats, 32 MiB per image. Downscales the longest side to at most 2,000 pixels after loading. | A photo with large margins can leave very few pixels per cell even from a high-resolution camera. |
| Camera or video | Centred square from the current video, capped at 1,080 pixels per side. One decode in flight and 120 ms between attempts. | Keep the entire square in the guide. Missed or corrupt views need another pass. Browser permission and format support vary. |
| Raw reader | Both dimensions at least 220 pixels, total at most 5 million, RGBA length exactly four times the pixel count | Meeting a size check does not guarantee a successful decode. |
| Assembly | Whole-payload snapshot for sending, in-memory fragments and final buffer for receiving | No persistent resume. A reload or reset loses partial progress. |
| Security and metadata | Public, unencrypted frames. No sender authentication or embedded filename. | Treat content as untrusted. Never auto-open, log payloads or expose camera images without a clear user action. |

The 650 ms lab timer would take about 302 seconds for one complete pass over 464 frames at depth 3, even before recapture and processing delays. This is a timing illustration for 1 MiB of payload. It is not measured camera throughput. Compression upstream can reduce the required frame count.

**Troubleshooting by symptom**

| Symptom | First useful check |
|---|---|
| Original generated PNG fails | Verify the library version, scale, payload digest, pixel order and alpha handling. Test `tx.frame` directly, then PNG encode/decode. |
| Four corners missing | Check crop, contrast, reflections, one ring per quadrant and sufficient whitespace. Log candidate counts before changing colour logic. |
| Corners found but no valid frame | Check mirroring, projection residuals, calibration contrast, sample positions and the number of corrections per block. A CRC failure must reject the frame. |
| A duplicate appears to advance progress | Track distinct indices instead of successful scans. A repeated view should be harmless. |
| Almost complete forever | List missing indices. Current CC1 needs every unique frame. Replay missing ones while retaining accepted fragments. |
| Different transfer or depth | Confirm identifier, payload length and colour depth. Reset before switching, even for the same file rendered at another depth. |
| Verified output starts with FC1 | Check whether the sender used CauliCore or the earlier CauliCast app. If so, pass the recovered bytes into Core. |
| File opens incorrectly after verification | Confirm the extension, source file and expected byte digest. Never infer that the optical decoder should transform a verified payload. |

## 7. Evidence and its limits

The Linux handoff run used Node 24.24. Both the Node tests and optional JPEG script were run. The following results provide a reproducible baseline.

- **27 binary cases** cover zero and short inputs, boundaries around one full frame and exact multiples at three depths. Source mutation after encoding, missing frames, invalid inputs and QR dimensions have additional checks.
- **330 Reed-Solomon trials** exercise 0 through 32 distinct erroneous codeword bytes with ten trials per count. These exercise block correction independently of camera location.
- **Shuffled and duplicate frames** reconstruct successfully. A mismatched transfer ID is rejected. A 12 × 12 damaged data patch was corrected at each depth. The runs reported 24, 48 and 72 total corrected bytes across their respective blocks. Do not infer a universal damage-area guarantee.
- **Synthetic capture** uses new data, quarter turns with a small angular offset, perspective, subpixel interpolation, shading, tint, noise and blur. The eight cases per depth at each of 336, 448 and 672 image pixels all passed, 72 successes total. All 24 cases at 224 pixels required the new recovery pass and verified. The margins and warp reduce effective cell size. These are observations about the fixture, not a physical camera threshold.
- **Test coverage.** [optical.cjs](tests/optical.cjs) asserts eight passes per depth at scales 6, 4, 3 and 2. The paired [blur sweep](tests/recovery.cjs) improved from 58/144 to 132/144, with 12 remaining failures at the strongest blur and 36/36 deliberately occluded images rejected. Preserve the counts in a report and investigate any drift.
- **JPEG experiment** with ImageMagick 6 `convert` tested 18 aligned combinations of three depths, scales 4/6/8, quality 55/85 and 4:2:0 chroma sampling. All 18 verified. Inspect output for rejected cases because the script reports them separately. No camera sensor, rolling shutter or display subpixel grid is present.
- **Physical stills.** One screen photo per depth verified all 4,488 bytes across three separate transfers. The eight-colour photo needed the colour retry. See [results and scope](CAPTURES.md#first-screen-to-camera-stills). The 12 synthetic colour retry tests cover three depths and four orientations.
- **Unverified** sustained physical screen-to-camera transfers, live phone video, printing, photocopying, long-duration heating, sunlight, screen refresh mismatch, real browser camera permissions and device-specific colour processing. No product claim should treat these as demonstrated capabilities.

## 8. Recommended first milestone — real captures

The offline benchmark is implemented. Linux Node 24.24.0 verified 21/21 generated transfers (36 frames) and 96/96 saved synthetic transfers including the new recovery pass. The original 24 rejections reached correction at 1.68–1.69 estimated pixels per cell. The same seeded captures had identical outcomes before instrumentation. No accepted payload differed from its expected bytes. The optional JPEG experiment passed 18/18. Browser controls and downloads have simulated DOM coverage. The Linux CI test also exercises the standalone camera page in headless Chrome with generated images. The first three physical photographs informed the retry. Independent device trials remain open. Keep the frame format fixed initially. Retain both successful and failed captures, with consent. Use synthetic payloads, remove personal background details and location metadata before sharing examples, and document the permitted use of every test asset.

### Capture plan

1. Generate deterministic high-entropy payloads of one byte, exactly one full frame, one byte over the boundary, and a multi-frame transfer. Include an empty file, repeating payload and a short UTF-8 message. Save expected bytes, digest, symbol depth and unmodified PNG.
2. Prove the direct RGBA and PNG paths first. Display the same images on at least two screen types when available. The owner's iPhone is a useful first camera. Include a second camera or lower-end device before claiming cross-device performance.
3. Start centred and front-facing. Record the displayed square width, viewport scaling, capture resolution and how many image pixels span the actual symbol. Repeat at increasing distance and tilt. Test both landscape and portrait. Vary one factor at a time before combining stressors.
4. Add moderate glare, different display brightness, warmer/cooler lighting, autofocus changes, motion, partial occlusion and clutter. Keep a clean control for every test session. Compare printed pages separately from emissive screens.
5. Record failure stage, estimated pixels per cell, marker scores, calibrated colour separation, repair counts, accepted index, duplicates and elapsed time. Use the optional diagnostics and replay report. Enter measured elapsed time per run separately from decoder processing time.
6. Repeat runs with held-out devices and payloads. Save an anonymised manifest and aggregate results alongside small replayable fixtures. Keep device-specific tuning out of the reference test split.

### Measure what the user experiences

- **Verified goodput** = unique payload bytes successfully reconstructed divided by wall-clock time from first presentation to final verification. Include missed frames, retries and waiting. Report failed transfers and timeouts separately and include their time in aggregate goodput.
- Report first-frame latency, completion rate, median and slow-tail time, CPU, peak memory and energy or thermal observations. Use a fixed time budget and display footprint when comparing depths.
- Count failed captures by stage. A high success rate on frames that already have all four markers can hide a poor marker detector. Count all presented frames where a presentation log exists.
- Compare decoders on the same stored inputs. Preserve old CC1 decoding, reject mismatched transfers and require zero incorrect accepted payloads in the tested corpus. A clean rejection is preferable to a convincing wrong file.

**Exit evidence:** a repeatable fixture generator, a replay command, example capture manifest, a per-depth results table with explicit failures, and a ranked list of measured bottlenecks. The first code change should target the biggest confirmed loss.

## 9. Proposed research programme

### Geometry and colour robustness

Start with receiver-only improvements that preserve the transmitted format. Explore local thresholds for uneven lighting, multiple plausible quadrilaterals, better corner refinement and optional lens correction. Compare calibration interpolation with local colour transforms. Collect classification confidence and evaluate erasure-aware recovery against the present hard decisions. Bound the number of candidate attempts and reject ambiguous frames.

Keep a reliable two-tone path for low-quality channels. Explore 16 and 64 colours only after a physical baseline. Four or six bits per cell describe theoretical symbol alphabets, not usable throughput. Charge for additional calibration swatches, marker space, stronger error correction and the larger display cells the palette might require. New layouts need explicit versioning, written capacity calculations and stable reference vectors.

### Time, live reception and missing frames

The lab owns an optional camera or local video source outside the codec. A blob worker processes one square at a time with synchronous fallback. The scanner checks session identity after asynchronous steps, releases tracks and object URLs on stop, and ignores a late permission grant after cancellation. Reset, switching to Encode, hiding the page and completion all stop capture. Accepted parts survive a pause. The last fragment is verified on a copy of the assembly map so an interrupted verification cannot commit a stale download.

Controlled tests cover joining mid-loop, repeats, skips, mixed transfers, missing ranges, interruption, still-image completion, recording input and stale callbacks. The Chrome test substitutes a canvas stream for the camera. A physical test should include rolling-shutter combinations and camera interruption. Investigate exposure-friendly dwell times using real display and camera pairs.

See section 20 for the opt-in CP1 implementation. Compare short systematic groups with repair frames and a fountain-style scheme. Count identifiers, parity, extra frames, memory, CPU and acquisition time. Simulate random loss, long bursts and repeated partial views. Preserve final payload verification. CC1 corrects damaged blocks. CP1 adds whole-frame recovery.

### Colour, geometry and time together

Test whether cell orientation, subcell shapes, spatial patterns or time-varying symbols carry extra independent information after blur and perspective correction. Hold total pixels, display brightness, elapsed time and camera conditions constant. A denser picture that takes more retries may deliver fewer useful bytes. Prefer simple, stable patterns until measurements support more complexity.

Try an adaptive sender preset based on calibrated local conditions or user choice. Avoid assuming the receiver can transmit feedback. If a future protocol mixes depths or rates, define fragment addressing and transfer identity independently of frame capacity. CC1 currently fixes one depth per assembly. Switching depths mid-transfer requires a fresh assembly.

### Portability and larger objects

Keep a pure pixel-and-byte boundary. A future native implementation can reuse the vectors below without Node, a browser or a specific camera SDK. Evaluate streaming sources, temporary fragment storage, cancellation, cleanup and a bounded resume manifest. Preserve the ability to use a single saved image on an otherwise disconnected device. Defer permanent format IDs until a written compatibility plan and independent reader exist.

## 10. Reproducible integration checkpoints

Direct input is five ASCII bytes `Cauli` without quotes, BOM or newline. Use depth 3, frame index 0, scale 8. Hash raw row-major RGBA bytes, including alpha. PNG compression settings can produce different containers for the same pixels.

| Test boundary | Expected SHA-256, lowercase hex |
|---|---|
| Raw five-byte payload | `b5048c02530f65e3bb19b37be7f18acc19d7489d9179509a0f807c427862e4cd` |
| Direct raw payload rendered to 896 × 896 RGBA | `4fb1807bf3cfbab270bfa2b50c66e21064f867b9c7179a2ccf5ed33d2d34a454` |
| Same five bytes wrapped by the current CauliCore raw mode, 45 binary bytes | `fd3fdf2f3f42ec8e2e5045d0af6e8a60b183d231d05e833795d223363727fc7f` |
| That 45-byte capsule rendered to 896 × 896 RGBA | `0fc1fe1fe5e2e6ea8e5634504baf647fee6750ce27c87ceb37567c293275d000` |

~~~sh
node - <<'JS'
const g = require('./cauliglyph.js')
const {createHash} = require('node:crypto')
async function check() {
  const tx = await g.encode(Buffer.from('Cauli'), {depth: 3})
  const frame = tx.frame(0, 8)
  console.log(createHash('sha256').update(frame.data).digest('hex'))
  console.log(Buffer.from(await g.decode([frame])).toString())
}
check().catch(error => { console.error(error); process.exitCode = 1 })
JS
~~~

For integration run `node examples/with-core.cjs ../CauliCore` with sibling checkouts. The handoff run compressed a 52,000-byte object consisting of ten repetitions of the same random chunk to 5,249 bytes. Three eight-colour frames in reverse order restored the entire object. Exact size can vary. The example verifies byte equality. Always feed the binary capsule directly to Glyph when possible. Text wrapping can add unnecessary frames.

## 11. Maintenance checklist

- Confirm the reviewed revision and compare current API, [README](README.md), format and CI with this document before acting.
- Keep this project independently runnable. Test arbitrary short bytes, boundaries and non-Core payloads after every transport change. Rerun the sibling example if the byte interface changes.
- For decoder changes, publish results on the same capture corpus before and after. For encoder changes, supply golden frames, old-reader behaviour, migration guidance and a reproducible capacity calculation.
- Preserve evidence of failures. Record environment, camera, display, exact test conditions, commands and scope. Separate simulated, generated PNG, actual browser and physical-device results.
- Update this handoff when behaviour or direction changes. Record the relevant commit, completed work, unresolved choices and the next smallest experiment. The reviewed repository has no licence file and is marked private for npm publication. Confirm licensing before making redistribution claims.
- **Next experiment.** Start the five-frame demo at 650 ms and join on frame 3 from a phone. Measure first-frame latency, elapsed time to verified completion and repeats. Compare a recording of the same sequence. Repeat all depths at fixed display width, then vary distance on a second screen. Retain clean controls and failed photos with consent. Compare the rejection stages and measured pixels per cell against the synthetic baseline. The paired synthetic experiment identified heavy blur as a remaining loss, especially with eight colours. Keep the new samples separate from the three development stills. The lab measures from preview start to first accepted frame and verification. CPU, peak memory, energy and thermal measurements remain outside the current replay report.

## 12. First physical recording

A 7.47-second 512 × 910 recording contained 224 video frames at 30 fps. The display stayed paused at frame 1 of 5. The original reader missed the markers throughout. Retrying incomplete marker sets with a luminance cutoff of 115 after 68 found all four in all 224 centred square views. None passed correction at roughly 3.2 pixels per cell. This is a failed still-symbol observation. No multi-frame transfer rate can be inferred. The private video is excluded from version control.

**Play demo** now starts enlarged playback and indicates Playing or Paused. Confirm the frame number advances before recording. Keep the entire target in view, use the original video resolution, and compare fresh captures at several distances. Use the standard-only setting for comparisons with both the marker and optical retries disabled.

A second private recording of the five-frame MP4 contained 261 views at 512 × 910 and 30 fps. All failed marker detection before the change. With the fallback, 261/261 located the four markers at roughly 3.1 pixels per cell and 0/261 passed error correction. Comparison with the known rendered targets suggested 5, 3, 4, 1, 2, 5 in order, consistent with joining playback partway through. This comparison requires prior knowledge and does not count as a decode. Next compare a lower-depth recording and a full-resolution copy of the same eight-colour video.

## 13. Two-colour recording verified

An offline FFmpeg replay of a 1080 × 1920, 30 fps recording used the same centred square as the browser. The original receiver missed the lower-right ring. On incomplete marker detection at 68, compare sets at 115 and 160 and prefer the complete set with the lower worst corner score. This catches a washed-out corner even when a data patch passes the earlier ring test. The wire format is unchanged.

The revised receiver decoded 386/392 views, including all five distinct frames. The final required frame first appeared at 4.933 s of recording time. All 3,245 bytes matched the original and its SHA-256. A 512 × 910 resampling of this same recording also verified 386/392. The six rejected views occurred around symbol changes. This is offline replay of one capture, not measured live throughput. No camera footage is committed.

## 14. Four-colour recording verified

The unchanged CC1 receiver recovered all 7,396 bytes from a 13.33-second portrait HEVC recording at 30 fps. The five distinct symbols first decoded at 0.000, 1.733, 2.767, 3.733 and 4.733 seconds. The assembled bytes matched the source byte for byte and by SHA-256 in both replays.

| Input before centred square crop | Standard pass | Additional colour retry successes | Total decoded |
| --- | ---: | ---: | ---: |
| 1080 × 1920 | 360 | 38 | 398/400 |
| Same recording resampled to 512 × 910 | 204 | 140 | 344/400 |

Both native failures were at symbol transitions. All rejected views reached error correction. The recording includes a long hold on the last symbol. These counts describe repeated views in one recording, not independent transfers or live device throughput. Keep the footage private.

Next test eight colours at original camera resolution. The reference MP4 passed a digital round trip with five symbols, one second each, repeated twice. Recreate the payload as UTF-8 with the literal prefix `CauliGlyph eight-colour optical transfer test.` followed by one LF and 1,120 copies of `0123456789` with no trailing newline. Expect 11,247 bytes and SHA-256 `917a9db0062b3f1d8b636c888b676ecdd25596079a6f1d9688683130b085ac4f`.

## 15. Eight-colour camera replay and local alignment

All 389 native views located markers and failed correction before the change. Local grid alignment (see CAPTURES.md) recovered 388/389 views at approximately 6.3 pixels per cell. The sole rejection was at zero-based frame 82 during a symbol transition. The fifth required symbol arrived at frame 143 (4.767 seconds into the recording). All 11,247 bytes matched the section 14 reference and SHA-256. No encoder change. The 512 × 910 resampling at roughly three pixels per cell still failed all 389 views, below the new pass threshold. This recording informed development. Validate on fresh footage before estimating reliability. No private camera files are tracked.

Next compare ten eight-colour symbols at two symbols per second, repeated twice. Concatenate raw SHA-256 digests of UTF-8 strings formed from `CauliGlyph-2fps-` plus the decimal integers 0 through 699 in order without zero padding or newlines. Expect 22,400 bytes with SHA-256 `d1788f5ae1083ff0acad23cbbe2d962101d0f43bbae3418832838c9ec637297b`. The MP4 verified digitally. Physical testing remains open.

## 16. Eight-colour replay starting mid-loop

A fresh 30 fps phone recording began on symbol 5, then supplied 1, 2, 3 and 4. The unchanged reader recovered the exact 11,247-byte section 14 payload at frame 116 (3.867 s into this recording). Across the whole clip 379/383 views decoded, including 9 standard and 370 adaptive colour successes. Four transition views failed correction. This verifies out-of-order assembly on a second physical recording at one symbol per second. The start position affects completion time.

The two-symbol-per-second camera trial remains open. Both the original and newly labelled speed-test MP4s decoded digitally to the section 15 binary payload. The labelled version shows a blue counter outside the grid with ten symbols per loop and two loops. Confirm the payload digest before assigning a recording to a speed trial.

## 17. Two symbols per second verified on camera

The unchanged reader recovered the section 15 binary payload from a 12-second 1080 × 1920 recording at 30 fps. All 22,400 bytes matched at zero-based frame 153 (5.100 seconds into the recording, including a starting hold). Across both loops, 344/360 views decoded, 341 via local alignment and three via adaptive colour. All 16 rejections occurred at transitions. Two independent fresh assemblies using just ten views each, starting at frames 25 and 175 with a stride of 15, both verified byte for byte. These samples were selected near symbol centres after measuring timing. The display carried 4,480 payload bytes per second over each five-second loop. Live receiver throughput remains unmeasured.

Next trial uses 20 eight-colour symbols per loop at four symbols per second, twice. Concatenate raw SHA-256 digests of UTF-8 strings formed from `CauliGlyph-4fps-` plus decimal integers 0 through 1399 in order without zero padding or newlines. The labelled MP4 verified digitally at 44,800 bytes with SHA-256 `66229575ac42ffadf346805bd6e8ba2c35cbafaee2409fd90a438722736db309`. Physical testing remains open.

## 18. Four symbols per second verified on camera

The previous decoder found all markers but failed correction in 352/352 views at roughly 5.2 pixels per cell. With the new colour bleed recovery in CAPTURES.md, 315/352 views decoded. All 37 rejections fell at symbol transitions. All 44,800 bytes matched section 17 at zero-based frame 162 (5.405 seconds including an initial hold). Two fresh assemblies using a single view near each symbol centre, at indices 23 + ceil(7.5k) and 173 + ceil(7.5k) for k from 0 through 19, each matched the reference byte for byte. This recording informed the fix. Validate independently on fresh footage. The display carried 8,960 bytes per second over a five-second loop. Live processing speed remains unmeasured.

Next test uses 40 eight-colour symbols per loop at eight symbols per second, repeated twice. Concatenate raw SHA-256 digests of UTF-8 strings formed from `CauliGlyph-8fps-` plus decimal integers 0 through 2799 in order without zero padding or newlines. The labelled MP4 verified digitally at 89,600 bytes with SHA-256 `30c1abdc902fd7c1601c2979d0f3378c526401e74ea7594a88e26c67327a3046`.

## 19. Eight symbols per second verified on camera

The unchanged section 18 reader recovered all 89,600 bytes independently in both loops of a 369-frame, 30 fps portrait recording. The first assembly matched at zero-based frame 165 (5.500 s including an initial hold). A fresh receiver starting at frame 168 matched at frame 315 (4.900 s later). Both matched the section 18 SHA-256 and original bytes. Of 330 readable views, 227 used adaptive colour, 99 used local alignment and four used colour bleed recovery. The 39 rejections fell between symbols. Counts include holds at both ends. Symbol 2 had only one readable view in the first loop. Sampling alternate frames in that loop missed it for one of two starting offsets. Retain every camera frame for the next replay. The displayed rate was 17,920 payload bytes per second over a five-second loop. Live receiver throughput remains unmeasured.

Next test uses 80 eight-colour symbols at 16 symbols per second, repeated twice in a 48 fps MP4. Keep the same 30 fps camera settings for comparison. Concatenate raw SHA-256 digests of UTF-8 strings formed from `CauliGlyph-16fps-` plus decimal integers 0 through 5599 in order without zero padding or newlines. Both digital loops showed all 80 symbols in sequence. Expect 179,200 bytes with SHA-256 `62dea3047a0c34ba5ed76dc7384ac51a6ad71e96b92b66397d806e01cc0369be`.

## 20. CP1 cross-frame recovery

The unprotected 16-symbol/s test at 30 fps yielded 68/80 and 60/80 data frames. The union missed one-based symbols 19, 23, 36, 49, 54 and 62. At approximately 60 fps one loop yielded 79/80 and the next 80/80, verifying all 179,200 bytes. These are recorded-video replays.

The offline lab, CLI and JS encoder now opt into CP1. See FORMAT.md for the wire layout. The default remains CC1. Assembly stores parity separately and solves gaps per group. Tests cover both historical loss patterns, excessive loss, conflicting duplicates, partial final groups and digest rejection. Replaying the original 30 fps video then adding six clean rendered repair images recovered all six missing frames with exact byte equality. No repair frames were present in that original recording.

Next record the 12-second repair MP4 at 1080p30. Each six-second loop sends the section 19 payload as 80 data plus 16 repair frames at 16 symbols/s. Net displayed rate is 29,867 bytes/s if a whole loop is needed. Both digital loops verified after dropping every fifth data symbol. Test fresh camera footage for each loop independently and combined. Browser sampling and sustained live throughput still need device tests. Keep private recordings out of Git.

# Replaying CC1 captures offline

Node 20+ and the repository are sufficient. Keep the original display PNGs separate from camera images. The lab and command line perform no network requests.

## Quick test with a phone

Run `npm run camera` once or use the generated **CauliGlyph-Camera-Test.html** directly. Open it on a second screen in a browser with Web Crypto. Select 2, 4 and 8 colours in turn and take one photo of each from a fixed position. Leave the white border visible. Keep the original photos locally. Transfer the images to the test computer by your preferred offline method or open the page in a compatible browser on the camera device.

Choose the corresponding target before importing each photo. The test checks the transfer digest, payload size, depth and full expected SHA-256. Save the JSON report before reloading. It contains success and failure measurements, including the width of the target on the checking screen in CSS pixels. Record the original display width separately if the screens differ. The report does not include the photographs or a presentation clock. To compare decoders later, keep the originals and use the replay procedure below.

## Establish the controls

~~~sh
node tools/capture.cjs generate captures
node tools/capture.cjs replay captures/controls.json
node tools/lab.cjs
~~~

Use a new directory. The generator checks the raw RGBA path, writes 896 × 896 PNGs, then reads the saved files and verifies them against the original bytes. Each depth gets seven deterministic cases. For capacity C these are empty, one byte, C, C + 1, 3C + 17, a repeated byte for 2C, and UTF-8 text. The four binary tests use a fixed SHA-256 counter stream. Each manifest pins the full expected digest. Keep the generated .bin files unchanged.

## First camera session

1. Display `d1-full-0.png` on another screen. Keep all four corners in view and photograph it straight on. Repeat with `d2-full-0.png` and `d3-full-0.png` at the same displayed width, brightness and distance. Keep failures too.
2. On a device with an offline browser, open **dist/CauliGlyph.html → Decode**. Check **Include capture diagnostics**, choose one saved photo, then **Read images**. **Save diagnostics** exports measurements for the processed images in this batch. **Save replay PNG** exports the single image as sampled, including the background, even if decoding failed. Save before changing the selection or resetting. No camera permission is requested.
3. Put the three replay PNGs in the control directory as `photo-d1.png`, `photo-d2.png` and `photo-d3.png`. The generated `camera.example.json` already has the corresponding expected digests. You can also supply a non-interlaced 8-bit RGB/RGBA PNG directly, up to 5 megapixels and 32 MiB. Browser import reduces the longest side to at most 2,000 pixels. Keep both original and tested resolutions in session notes.
4. Run the commands below. Use a fresh output filename for each JSON report. Each event corresponds to the same position in the run's capture list.
5. Repeat with a second screen and camera before drawing cross-device conclusions. Record anonymous device labels, display size in pixels and mm, zoom, lighting, tilt, distance, orientation, time budget and any focus or motion changes. Change one condition per session. Keep print trials separate.

~~~sh
node tools/capture.cjs replay captures/camera.example.json
node tools/capture.cjs replay captures/camera.example.json --json > captures/session-01.json
~~~

The lab's JSON is a diagnostic report. Replay uses a manifest and PNGs. The report excludes filenames, image content, identifiers and payloads. The PNG contains visible data. Use synthetic payloads, obtain consent, check backgrounds and remove location metadata before sharing any images. Keep notes on permitted uses. The repository ignores directories named `captures`.

## Manifest and metrics

A minimal example for the generated depth 3 full frame follows. Copy the matching run from controls.json for other payloads. Use simple sibling filenames with letters, digits, underscores or hyphens. Expected bytes must match the digest before replay starts.

~~~json
{
  "version": 1,
  "source": "camera",
  "runs": [
    {
      "depth": 3,
      "expected": "d3-full.bin",
      "sha256": "efb6f146c64a1bb0d7afbcb344cd3341e1583b67546b57fba840042248139d58",
      "captures": ["photo-d3.png"]
    }
  ]
}
~~~

- Each manifest has one source from `control`, `synthetic`, `camera` or `print`. Maximum 1 MiB, 256 runs, 4,096 total captures. Each run uses a fresh assembly. Include misses, repeats and unrelated images in acquisition order. An empty capture list records an unsuccessful transfer.
- Supply optional `presentations` for the number displayed, `timeout` for an unsuccessful run that exhausted the budget, and positive `elapsedMs` for measured wall time from first presentation to verification or abandonment. Include waiting, retries and failed attempts. End the log at verification for a timed transfer. The replayer examines every listed image, including repeats.
- Verified bytes per second divides bytes from completed runs by total supplied seconds including failures. A group missing any duration shows a dash. Replay duration and per-image processing time measure local computation only. Presentation counts are reported in JSON when complete.
- `file` means unavailable or out of limits. `png` means invalid or unsupported container. `foreign` means wrong depth, size or transfer ID. `mismatch` means the ID matched but the fragment bytes differed. None enters the assembly. Duplicates count separately. Final success requires assembly verification and byte equality. Missing indices are zero-based.
- Exit 0 means all transfers verified without a mismatching fragment. Other rejected images still appear in the report. Exit 2 means incomplete runs or any mismatching fragment. Exit 1 indicates a setup or execution error, such as a malformed manifest or changed reference file.

## Reader diagnostics

`glyph.inspectOptical(image)` returns `{frame, error, diagnostics}`. Success has the same frame as `readOptical` and a null error. Failure has a null frame. Only log the diagnostics object. The frame itself contains bytes. Normal `readOptical` retains its throwing API.

The diagnostic stage is input, markers, projection, sampling, calibration, correction, header, crc, bounds or decoded. Each quadrant records candidate count and selected score (lower is better) clockwise from top left. Estimated pixels per cell equals the mean adjacent marker distance divided by 100. Each rotation records first-swatch contrast. Each depth attempt records minimum RGB distance between active colours on either strip and corrections per successfully processed block. Failed guesses are expected even on valid images. When all guesses fail, the summary favours the attempt that progressed furthest. A rejection stage identifies a failed check. It cannot identify the physical cause alone.

## Bounded retries

Only after a full unsuccessful standard scan at an estimated 1.25–2.75 pixels per cell, the reader refines the four ring centres by weighting local darkness. It applies a regularised inverse blur filter to a bounded copy of the marker region. The retry uses the same orientations, depth limits, correction, header, bounds and CRC checks. Assembly still verifies the final digest. The input pixels and encoder are unchanged. A low-resolution frame has at most two passes, four orientations and three depth candidates per orientation.

Above 2.75 pixels per cell, a failed standard scan takes a different retry called `colour`. Large swatches and small cells can photograph differently. The retry starts from the strip labels, then fits one RGB mean per symbol in each of five 17-row bands. It reclassifies samples by nearest mean at most twice per band, stopping on stable labels or insufficient support (fewer than 16 samples of any active colour). It fits each depth and orientation separately. Successful standard reads bypass all retries. No retry uses reference bytes or relaxes validation.

Use `glyph.inspectOptical(image,{recovery:false})` or `--standard-only` for the original path. The JSON records each attempt's pass. The summary counts unique accepted frames from the second pass under Recovered. A failed retry can still have unsuccessful earlier attempts at different stages.

## First screen-to-camera stills

Three 1152 × 1536 JPEGs, one photograph per full-frame target, were decoded to RGBA with ImageMagick at the supplied resolution. No crop, resize or manual corner selection was used. Node 24.24.0 on Linux checked the assembled bytes against each original payload and its full SHA-256. Results compare the same pixels with retries disabled and enabled.

| Data colours | Pixels per cell | Standard | With retry enabled | Corrected codeword bytes | Most in one block |
|---|---:|---|---|---:|---:|
| 2 | 6.96 | Verified | 732 bytes | 0 | 0 |
| 4 | 7.66 | Verified | 1,496 bytes | 93 | 20 |
| 8 | 7.73 | Correction failed | 2,260 bytes | 21 | 10 |

The eight-colour standard scan found all corners but misclassified many yellow and green cells. The colour retry verified the payload. These three photographs informed the change. They do not measure reliability on a different screen or camera, speed, or multi-frame performance. The photographs are private and excluded from the repository. For repeatable coverage, `node tests/colour.cjs` generates 12 independent synthetic cases with spatial brightness variation across all depths and rotations, and checks rejection after erasing the data.

## Reproduce the synthetic comparison

~~~sh
node tests/optical.cjs --save captures/sim
node tools/capture.cjs replay captures/sim/synthetic.json
node tools/capture.cjs replay captures/sim/synthetic.json --standard-only
node tests/recovery.cjs
~~~

The standard-only replay exits 2 because 24 runs are incomplete. On Linux with Node 24.24.0, the regenerated PNGs and payloads matched the original fixtures byte for byte. Each fixture carries one full frame. Every depth passed 7/7 clean control transfers.

| Depth | Standard | With retry | Recovered at 224 px | Incorrect accepted payloads |
|---|---:|---:|---:|---:|
| 1 | 24/32 | 32/32 | 8/8 | 0 |
| 2 | 24/32 | 32/32 | 8/8 | 0 |
| 3 | 24/32 | 32/32 | 8/8 | 0 |

All 24 standard failures reached correction at 1.68–1.69 estimated pixels per cell. The 72 larger images used only the first pass. The second experiment used different payloads, angles, tilt and noise with paired 224-pixel views. Each blur weight w applies the three-tap filter [w, 1 − 2w, w] along both axes.

| Blur weight | Standard | With retry | Failures with retry |
|---|---:|---:|---:|
| 0 | 36/36 | 36/36 | 0 |
| 0.18 | 22/36 | 36/36 | 0 |
| 0.25 | 0/36 | 36/36 | 0 |
| 0.28 | 0/36 | 24/36 | 12 |

All 36 deliberately obscured images were rejected. The strongest blur caused nine failures at depth 3, two at depth 2 and one at depth 1. These simulations share a warp and blur model. There are no physical throughput measurements yet.

### Local grid alignment

At four or more pixels per cell, if both previous passes fail, the `aligned` pass estimates local offsets in a 6 × 5 array of tiles. For each axis it measures edge strength at eight positions within a cell across multiple cells. The phase of the first harmonic gives the local centre offset. Unwrap neighbouring phases and interpolate offsets across the grid before adaptive colour classification. Calibration strips retain their original projection. Each of three passes checks up to four rotations and three depths, with one extra eight-colour candidate per aligned rotation (40 attempts maximum). Disable recovery for standard-only comparisons.

After an aligned eight-colour attempt fails, the `sharpened` retry uses the same samples. It boosts chroma differences from the four adjacent cells more than luminance differences. It estimates a palette across the whole grid before refining each band, so a weak local swatch can benefit from other regions. Each fit runs up to four rounds using regularised pooled within-colour covariance. All original frame checks and the final digest remain mandatory. The synthetic neighbour bleed test in tests/colour.cjs exercises this path without camera footage.

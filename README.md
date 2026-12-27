# CauliGlyph

An offline optical transport for arbitrary bytes. Turn a file into colour frames and recover it from those images on another device. It works with plain text, binary files, an empty file or the output of another application.

CauliGlyph preserves the supplied bytes. Compression is optional. [CauliCore](https://github.com/srgtcauliflour/CauliCore) can compress a file before transmission and restore the recovered capsule afterwards. Neither project imports the other at runtime.

## Try it

Use Node.js 20 or newer from this directory. No package install required. The output directory and output file must be new.

~~~sh
node cli.cjs send README.md frames 3
node cli.cjs receive frames restored.md
node tools/lab.cjs
~~~

Open **dist/CauliGlyph.html** locally in a browser with Web Crypto. Load the sample and press **Test decode** to verify the displayed frame. Save each frame as a PNG. In Decode, choose the images in any order. The reader keeps good frames while you retry missing ones. Reset before switching transfers. For continuous transfers use live scanning or open a saved video.

To try a photo, fill the view with the frame on a flat display and leave the white margins visible. Keep one black square in each quadrant, avoid glare and hold the camera steady. Test the original PNG first. These experimental frames require the CauliGlyph reader. The separate standard QR option covers short printable ASCII messages.

## Send a sequence and scan it

1. Open the generated **CauliGlyph.html** on the sender and receiver in browsers that run JavaScript and support Web Crypto. The page has no network dependencies.
2. On the sender select **8 colours** and **Play demo**. The 10,272-byte test opens in large view and loops through five frames automatically. Check for **Playing** and changing frame numbers before recording. Alternatively choose a file and **Generate frames**. Use **Enlarge** and **Play**. Single frames can stay still.
3. On the receiver choose **Decode → Start camera** and allow video access. Keep all four rings and the white border inside the square. The receiver can join at any frame. Try **1 second** per frame if views are missed. Other settings are 650 ms (default), 400 ms and 250 ms.
4. Watch the unique count and missing numbers. Leave playback looping until verification. **Stop scanning** releases the camera and keeps partial progress in this tab. Start again, use **Open video** to loop a local recording, or supply still photos to complete the same transfer.
5. When the digest verifies, capture stops. Choose **Save verified bytes** and restore the extension separately. Use **Reset** for another transfer. Reloading the page discards partial progress.

The browser must permit camera access in the current page context. A file preview or embedded viewer may block JavaScript, workers or the camera. Use a compatible browser, or select a local recording or stills when a camera is unavailable. Videos use browser-supported formats. Centre the code within the shorter video dimension. Playback and scanning stop when the page is hidden. The lab never requests a microphone. Live views are processed locally and discarded. Diagnostics exports apply to stills.

When you begin with live video or a recording, the result shows time to first accepted frame and time to verified completion. The clock starts when the preview plays and includes pauses once you have a frame. It excludes time before capture starts. Treat this as receiver timing only.

Each received frame is bound to the same payload ID, size and depth. Repeats cannot advance progress. Without repair frames, missing data frames must appear again. Live mode processes the latest view after each decode, so fast playback can require multiple loops.

## Optional cross-frame recovery

Enable **Add repair frames** before generating or playing a sequence. The receiver detects the extra frames automatically. Existing CC1 data images are unchanged. Use an updated reader for protected batches. Legacy batch readers may reject the extra CP1 images.

For every group of up to 80 data frames the sender adds one repair frame per five data frames, rounded up. Any 80 of a full group's 96 distinct frames suffice. A final group of seven sends two extra frames and needs any seven of those nine. Losses beyond one group's budget require more views from that group. If every data frame arrives the receiver can finish before the repairs play.

Use `node cli.cjs send input.bin frames 3 --repair` and `node cli.cjs receive frames output.bin`. In JavaScript use `await glyph.encode(bytes,{depth:3,repair:true})`. Render indices from zero through `tx.count-1`. The first `tx.dataCount` are CC1. The rest are CP1. On receive, `frame.total` counts data only. Check `frame.parity` before treating an index as a data offset. `assembly.recovered` counts reconstructed data frames. The final payload digest must match before saving.

## Test a camera or saved image

Run `npm run camera` and open **dist/CauliGlyph-Camera-Test.html** in a browser. The page includes three full-frame targets. Photograph each from another device, select the matching target and use **Choose photo**. The page checks the complete expected digest and can export a measurements-only report. It works offline.

Run `node tools/capture.cjs generate captures` to create and verify 21 deterministic control transfers. In **Decode**, select **Include capture diagnostics** to see the failure stage, corner count and estimated pixels per cell. With a single image you can save the tested pixels as a replay PNG, including failed attempts.

The first three photographs of a screen verified at 2, 4 and 8 colours. The eight-colour frame required a second pass that estimates colours from the data cells in horizontal bands. These are individual still-image results. Physical live scanning and sustained transfer speed remain untested.

Offline replays of individual full-resolution phone recordings recovered five symbols at each of two, four and eight colours. The eight-colour test recovered 11,247 bytes after local grid alignment. Keep the original recording resolution. See [the handoff](HANDOFF.md) for scope and limitations.

A later four-symbol-per-second recording recovered 44,800 bytes independently in both loops using the colour bleed retry. This is a recorded-video result. Live throughput remains unmeasured.

Use the [capture guide](CAPTURES.md) for the three-photo experiment, manifest, CLI replay, diagnostics API and measured synthetic results. No images are exported automatically.

## Capacity

| CLI depth | Colours per data cell | Payload per frame |
|---|---:|---:|
| 1 | 2 | 732 bytes |
| 2 | 4 | 1,496 bytes |
| 3 | 8 | 2,260 bytes |

Capacity accounts for metadata and error correction. Each frame uses a 112 × 112 grid, corner markers and colour calibration strips. An empty payload still produces one frame. All data must be received or reconstructed. Exact duplicates are accepted. Mixed transfers and corrupted images fail verification.

The batch CLI exports up to 2,048 frames and reads a single directory of up to 4,096 PNGs. Use 8-bit non-interlaced RGB or RGBA PNG, up to 5 megapixels and 32 MiB each. Browser import accepts still formats supported by the browser. The byte API caps payloads at 16 MiB plus 48 bytes. Filenames and timestamps are separate. Rename the output with its original extension.

## Embed the library

Use `require('./cauliglyph.js')` in Node, or load that file as a classic browser script and access `globalThis.CauliGlyph`. Input is Uint8Array, including Node Buffers. The core uses RGBA pixels without requiring a DOM. Node PNG import and export live in [png.cjs](png.cjs).

~~~js
const glyph = require('./cauliglyph.js')
async function roundTrip(bytes) {
  const tx = await glyph.encode(bytes, {depth: 3})
  const receiver = new glyph.Assembly()
  let output = null
  for (let i = tx.count - 1; i >= 0; i--) {
    const image = tx.frame(i)
    output = await receiver.add(glyph.readOptical(image))
  }
  return output
}
~~~

Each image has width, height and a Uint8ClampedArray named data in row-major RGBA order. Render frames lazily to avoid keeping a large stack in memory. For a batch, `await glyph.decode(images)` accepts an iterable or async iterable of images. For partial reception, Assembly.add returns null until the complete payload is verified.

To combine both projects, check them out side by side and run `node examples/with-core.cjs ../CauliCore`. For older CauliCast 0.2 images, the recovered file is an FC1 capsule. Open it in CauliCore to restore its contents.

## Verification and limits

Run `npm test` for binary round trips, simulated lab checks, Reed-Solomon correction, shuffled and duplicated frames, damaged regions and synthetic optical distortion. The hosted Linux job also tests photo imports and a five-frame synthetic video stream in headless Chrome. Set `CHROME_BIN` to a local Chrome executable to include it elsewhere. Optional `node tests/jpeg.cjs` uses ImageMagick 6 convert.

A bounded low-resolution retry recovered the 24 previously failing 224-pixel simulations. All 96 standard fixtures verified. A separate blur sweep verified 132/144, with 12 rejections at the heaviest blur. The simulations combine blur, rotation, perspective, tint and noise. Physical camera performance depends on the camera, lighting and display. See the [CC1 specification](FORMAT.md) for the layout and error correction.

Frames are unencrypted. The transfer identifier checks the payload against a truncated SHA-256 digest and cannot authenticate its sender. Keep original files until verification succeeds.

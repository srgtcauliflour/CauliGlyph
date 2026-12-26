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

Open **dist/CauliGlyph.html** locally in a browser with Web Crypto. Load the sample and press **Test decode** to verify the displayed frame. Save each frame as a PNG. In Decode, choose the images in any order. The reader keeps good frames while you retry missing ones. Reset before switching transfers. Play cycles through images for viewing. Input is via still images, without live camera access.

To try a photo, fill the view with the frame on a flat display and leave the white margins visible. Keep one black square in each quadrant, avoid glare and hold the camera steady. Test the original PNG first. These experimental frames require the CauliGlyph reader. The separate standard QR option covers short printable ASCII messages.

## Test a camera or saved image

Run `npm run camera` and open **dist/CauliGlyph-Camera-Test.html** in a browser. The page includes three full-frame targets. Photograph each from another device, select the matching target and use **Choose photo**. The page checks the complete expected digest and can export a measurements-only report. It works offline.

Run `node tools/capture.cjs generate captures` to create and verify 21 deterministic control transfers. In **Decode**, select **Include capture diagnostics** to see the failure stage, corner count and estimated pixels per cell. With a single image you can save the tested pixels as a replay PNG, including failed attempts.

The first three photographs of a screen verified at 2, 4 and 8 colours. The eight-colour frame required a second pass that estimates colours from the data cells in horizontal bands. These are individual still-image results. Live scanning and sustained transfer speed remain untested.

Use the [capture guide](CAPTURES.md) for the three-photo experiment, manifest, CLI replay, diagnostics API and measured synthetic results. No images are exported automatically.

## Capacity

| CLI depth | Colours per data cell | Payload per frame |
|---|---:|---:|
| 1 | 2 | 732 bytes |
| 2 | 4 | 1,496 bytes |
| 3 | 8 | 2,260 bytes |

Capacity accounts for metadata and error correction. Each frame uses a 112 × 112 grid, corner markers and colour calibration strips. An empty payload still produces one frame. All frames are required. Exact duplicates are accepted. Mixed transfers and corrupted images fail verification.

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

Each image has width, height and a Uint8ClampedArray named data in row-major RGBA order. Render frames lazily to avoid keeping a large stack in memory. For a batch, `await glyph.decode(images)` accepts an iterable or async iterable of images. For partial reception, Assembly.add returns null until all frames are verified.

To combine both projects, check them out side by side and run `node examples/with-core.cjs ../CauliCore`. For older CauliCast 0.2 images, the recovered file is an FC1 capsule. Open it in CauliCore to restore its contents.

## Verification and limits

Run `npm test` for binary round trips, simulated lab checks, Reed-Solomon correction, shuffled and duplicated frames, damaged regions and synthetic optical distortion. The hosted Linux job also runs a headless Chrome import test. Set `CHROME_BIN` to a local Chrome executable to include it elsewhere. Optional `node tests/jpeg.cjs` uses ImageMagick 6 convert.

A bounded low-resolution retry recovered the 24 previously failing 224-pixel simulations. All 96 standard fixtures verified. A separate blur sweep verified 132/144, with 12 rejections at the heaviest blur. The simulations combine blur, rotation, perspective, tint and noise. Physical camera performance depends on the camera, lighting and display. See the [CC1 specification](FORMAT.md) for the layout and error correction.

Frames are unencrypted. The transfer identifier checks the payload against a truncated SHA-256 digest and cannot authenticate its sender. Keep original files until verification succeeds.

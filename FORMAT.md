# CauliGlyph optical frame CC1

One square contains 112 × 112 cells. Coordinates start at the top left with x to the right and y down. Cell centres lie at half integers. Start with white. Draw black 8 × 8 squares centred on (6,6), (106,6), (106,106) and (6,106). Give each a centred white 4 × 4 hole. The reader estimates a projective transform from these four centres and tries cyclic orientations. Mirrored views are unsupported.

Draw eight 10 × 3 swatches from x=16 through 95 at y=9 and again at y=100. The palette in order is #1C2139, #EFEFE3, #16D3D9, #E92F41, #2B41E6, #F1D525, #D130CE and #2ACF42. The reader samples both rows and interpolates vertically. For each depth use only the first 2^depth colours for data. All swatches remain present.

Data occupies 96 columns from x=8 to 103 and 85 rows from y=14 to 98 inclusive. Walk across each row left to right from the top. Each cell represents 1, 2 or 3 bits, most significant first. No QR encoding or Base64 is applied to the payload. One transfer uses one depth. The decoder tries each depth and checks the header, parity and CRC.

| Bits per cell | Encoded bytes | RS blocks | Frame data before header and CRC | Payload capacity |
|---:|---:|---:|---:|---:|
| 1 | 1,020 | 4 | 764 | 732 |
| 2 | 2,040 | 8 | 1,528 | 1,496 |
| 3 | 3,060 | 12 | 2,292 | 2,260 |

For capacity C and payload size L, the frame count is max(1, ceil(L/C)). A frame with index I contains the next C payload bytes starting at I × C. The final frame is zero padded. An empty file has one frame containing a zero-length payload. Even a one-byte file needs no wrapper. The capacity above excludes the PNG file container.

All multibyte header fields and the CRC use little-endian byte order.

| Offset | Bytes | Meaning |
|---:|---:|---|
| 0 | 3 | ASCII CC1 |
| 3 | 1 | Depth 1, 2 or 3 |
| 4 | 4 | Total payload length L |
| 8 | 4 | Zero-based frame index I |
| 12 | 16 | First 16 bytes of SHA-256 of the entire payload |
| 28 | C | Frame payload, padded with zeros |
| 28 + C | 4 | CRC-32 of all previous frame bytes, including padding |

CRC uses reflected polynomial 0xedb88320, initial and final XOR 0xffffffff. Split each frame into consecutive 191-byte blocks. Apply systematic Reed-Solomon (255,191) over GF(256) with primitive polynomial 0x11d, alpha=2, generator roots alpha^0 through alpha^63, high-order coefficient first. Append 64 parity bytes per block. Read codeword byte zero from every block in order, then byte one from every block and so on. Correct up to 32 erroneous bytes per block. Damage concentrated in one block can fail earlier than the sum across blocks.

Before mapping the interleaved bytes to colours, XOR each with successive mask bytes. Initialise a uint32 state to 0x43535431 per frame. For each byte, XOR the state with itself shifted left by 13, then XOR the updated state with itself shifted right logically by 17, then XOR the result with itself shifted left by 5. Truncate each step to 32 bits. Use the low eight bits of the updated state. This process spreads flat colours and is reversible. It provides no secrecy.

On reception undo masking, deinterleave, correct blocks and verify the frame CRC. Reject indices outside range. Group by depth, length and transfer identifier. Ignore exact duplicates and reject conflicts. Without CP1, all data frames are required. Discard padding, verify the payload identifier. Return those exact bytes to the caller. CC1 block correction operates within a single frame.

## CP1 optional repair frames

The encoder sends the original N = max(1, ceil(L/C)) CC1 frames in order, followed by ceil(N/5) CP1 repair frames. The same optical encoding, palette, capacity C, depth, original file length L, file identifier, CRC, mask and inner block correction apply. Change header bytes 0–2 to ASCII CP1 (43 50 31 hex). The index at offset 8 is N + 16g + r, with zero-based group g and row r. Reject data indices outside [0,N) and repair indices outside [N,N+ceil(N/5)). Each repair payload is exactly C bytes.

Group g covers data indices 80g through min(N,80g+80) exclusive. Let k be its data count. For each row r from 0 through ceil(k/5)−1 and each byte position, XOR the field products of data column j and inverse((80+r) XOR j), for j from 0 through k−1. Use the same GF(256) as CC1. Zero-pad the final partial data frame. The two sets of Cauchy coordinates are disjoint. Every square submatrix is nonsingular.

Given m missing data columns, take m distinct valid rows from this group. XOR out known contributions and solve the m by m system for the unknown columns. Trim padding to L and check the original payload identifier. If fewer than m rows are available, wait for additional frames. Never release an unverified partial payload. Only verified frame indices count, once each. These checks detect corruption but do not authenticate a sender.

// Plain image helpers the Sell Your Soul Worker needs without the vision engine: base64 and reading a PNG or JPEG
// header for its size (used for image handles, the pixel caps and register_image). The engine itself runs in the
// Vision Soul, a closed, seller-run soul on its own server (vision.kotsulab.org).

export function bytesToBase64(bytes: Uint8Array): string {
  const CHUNK = 32_768;
  let binary = "";
  for (let i = 0; i < bytes.length; i += CHUNK) {
    const sub = bytes.subarray(i, Math.min(i + CHUNK, bytes.length));
    binary += String.fromCharCode(...sub);
  }
  return btoa(binary);
}

/** Fast magic-byte & header dimension sniffer for PNG / JPEG (zero pixel decode). */
export function sniffImageDimensions(bytes: Uint8Array): { width: number; height: number; mime: "image/png" | "image/jpeg" } | null {
  if (
    bytes.length >= 24 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47
  ) {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const width = view.getUint32(16, false);
    const height = view.getUint32(20, false);
    return width > 0 && height > 0 ? { width, height, mime: "image/png" } : null;
  }
  if (bytes.length >= 4 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    let i = 2;
    while (i + 8 < bytes.length) {
      if (bytes[i] !== 0xff) break;
      const marker = bytes[i + 1]!;
      if (marker === 0xd8 || marker === 0xd9 || (marker >= 0xd0 && marker <= 0xd7) || marker === 0x01) {
        i += 2;
        continue;
      }
      const segLen = ((bytes[i + 2]! << 8) | bytes[i + 3]!);
      if (segLen < 2 || i + 2 + segLen > bytes.length) break;
      // SOF0..SOF3, SOF5..SOF7, SOF9..SOF11, SOF13..SOF15
      const isSof =
        (marker >= 0xc0 && marker <= 0xc3) ||
        (marker >= 0xc5 && marker <= 0xc7) ||
        (marker >= 0xc9 && marker <= 0xcb) ||
        (marker >= 0xcd && marker <= 0xcf);
      if (isSof && segLen >= 7) {
        const height = (bytes[i + 5]! << 8) | bytes[i + 6]!;
        const width = (bytes[i + 7]! << 8) | bytes[i + 8]!;
        return width > 0 && height > 0 ? { width, height, mime: "image/jpeg" } : null;
      }
      i += 2 + segLen;
    }
  }
  return null;
}

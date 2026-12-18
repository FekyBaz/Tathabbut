// Minimal PNG reader shared by the screenshot checks: 8-bit RGB/RGBA, non-interlaced, which is
// what `adb exec-out screencap -p` produces.
import zlib from 'node:zlib';

export function decodePng(buffer) {
  if (buffer.readUInt32BE(0) !== 0x89504e47) throw new Error('not a PNG');
  let offset = 8;
  let width = 0;
  let height = 0;
  let channels = 4;
  const idat = [];
  while (offset < buffer.length) {
    const length = buffer.readUInt32BE(offset);
    const type = buffer.toString('ascii', offset + 4, offset + 8);
    const data = buffer.subarray(offset + 8, offset + 8 + length);
    if (type === 'IHDR') {
      width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
      const bitDepth = data[8];
      const colorType = data[9];
      const interlace = data[12];
      if (bitDepth !== 8) throw new Error('unsupported bit depth ' + bitDepth);
      if (interlace !== 0) throw new Error('interlaced PNG not supported');
      channels = colorType === 6 ? 4 : colorType === 2 ? 3 : 0;
      if (channels === 0) throw new Error('unsupported colour type ' + colorType);
    } else if (type === 'IDAT') {
      idat.push(data);
    } else if (type === 'IEND') {
      break;
    }
    offset += 12 + length;
  }
  const raw = zlib.inflateSync(Buffer.concat(idat));
  const stride = width * channels;
  const data = Buffer.alloc(stride * height);
  let pos = 0;
  for (let y = 0; y < height; y++) {
    const filter = raw[pos++];
    const line = raw.subarray(pos, pos + stride);
    pos += stride;
    const previous = y > 0 ? data.subarray((y - 1) * stride, y * stride) : Buffer.alloc(stride);
    const current = data.subarray(y * stride, (y + 1) * stride);
    for (let i = 0; i < stride; i++) {
      const a = i >= channels ? current[i - channels] : 0;
      const b = previous[i];
      const c = i >= channels ? previous[i - channels] : 0;
      const x = line[i];
      let value;
      switch (filter) {
        case 0: value = x; break;
        case 1: value = x + a; break;
        case 2: value = x + b; break;
        case 3: value = x + ((a + b) >> 1); break;
        case 4: {
          const p = a + b - c;
          const pa = Math.abs(p - a);
          const pb = Math.abs(p - b);
          const pc = Math.abs(p - c);
          value = x + (pa <= pb && pa <= pc ? a : pb <= pc ? b : c);
          break;
        }
        default: throw new Error('bad filter ' + filter);
      }
      current[i] = value & 0xff;
    }
  }
  return { width, height, channels, stride, data };
}

export function pixel(image, x, y) {
  const offset = y * image.stride + x * image.channels;
  return [image.data[offset], image.data[offset + 1], image.data[offset + 2]];
}

export function isDark(image, x, y, max) {
  if (x < 0 || y < 0 || x >= image.width || y >= image.height) return false;
  const [r, g, b] = pixel(image, x, y);
  return r <= max && g <= max && b <= max + 10;
}

/** How much of a rect is dark, 0..1. A cover is ~1; a revealed comment on a light card is near 0. */
export function darkFraction(image, [left, top, right, bottom]) {
  let dark = 0;
  let total = 0;
  for (let y = top; y <= bottom; y += 2) {
    for (let x = left; x <= right; x += 2) {
      total++;
      if (isDark(image, x, y, 70)) dark++;
    }
  }
  return total === 0 ? 0 : dark / total;
}

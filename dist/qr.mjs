/**
 * Zero-dependency ISO/IEC 18004 QR Code SVG encoder (Byte mode, ECC Level L, V1..V10).
 * Adapted directly from HeartBadge's own ProfileQrCode encoder (`heartbeat-landing/components/profile/qr-code.tsx`)
 * so pairing URLs render razor-sharp, camera-scannable SVG QR codes with zero external packages.
 */

const VERSION_SPECS_L = [
  { size: 0, dataCodewords: 0, eccPerBlock: 0, numBlocks1: 0, dataPerBlock1: 0, numBlocks2: 0, dataPerBlock2: 0, alignment: [] },
  { size: 21, dataCodewords: 19, eccPerBlock: 7, numBlocks1: 1, dataPerBlock1: 19, numBlocks2: 0, dataPerBlock2: 0, alignment: [] },
  { size: 25, dataCodewords: 34, eccPerBlock: 10, numBlocks1: 1, dataPerBlock1: 34, numBlocks2: 0, dataPerBlock2: 0, alignment: [6, 18] },
  { size: 29, dataCodewords: 55, eccPerBlock: 15, numBlocks1: 1, dataPerBlock1: 55, numBlocks2: 0, dataPerBlock2: 0, alignment: [6, 22] },
  { size: 33, dataCodewords: 80, eccPerBlock: 20, numBlocks1: 1, dataPerBlock1: 80, numBlocks2: 0, dataPerBlock2: 0, alignment: [6, 26] },
  { size: 37, dataCodewords: 108, eccPerBlock: 26, numBlocks1: 1, dataPerBlock1: 108, numBlocks2: 0, dataPerBlock2: 0, alignment: [6, 30] },
  { size: 41, dataCodewords: 136, eccPerBlock: 18, numBlocks1: 2, dataPerBlock1: 68, numBlocks2: 0, dataPerBlock2: 0, alignment: [6, 34] },
  { size: 45, dataCodewords: 156, eccPerBlock: 20, numBlocks1: 2, dataPerBlock1: 78, numBlocks2: 0, dataPerBlock2: 0, alignment: [6, 22, 38] },
  { size: 49, dataCodewords: 194, eccPerBlock: 24, numBlocks1: 2, dataPerBlock1: 97, numBlocks2: 0, dataPerBlock2: 0, alignment: [6, 24, 42] },
  { size: 53, dataCodewords: 232, eccPerBlock: 30, numBlocks1: 2, dataPerBlock1: 116, numBlocks2: 0, dataPerBlock2: 0, alignment: [6, 26, 46] },
  { size: 57, dataCodewords: 274, eccPerBlock: 18, numBlocks1: 2, dataPerBlock1: 68, numBlocks2: 2, dataPerBlock2: 69, alignment: [6, 28, 50] },
];

const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);
(() => {
  let x = 1;
  for (let i = 0; i < 255; i += 1) {
    GF_EXP[i] = x;
    GF_LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i += 1) {
    GF_EXP[i] = GF_EXP[i - 255];
  }
})();

function gfMul(a, b) {
  if (a === 0 || b === 0) return 0;
  return GF_EXP[GF_LOG[a] + GF_LOG[b]];
}

function rsGeneratorPoly(degree) {
  let poly = new Uint8Array([1]);
  for (let i = 0; i < degree; i += 1) {
    const next = new Uint8Array(poly.length + 1);
    const root = GF_EXP[i];
    for (let j = 0; j < poly.length; j += 1) {
      next[j] ^= poly[j];
      next[j + 1] ^= gfMul(poly[j], root);
    }
    poly = next;
  }
  return poly;
}

function rsEncode(data, eccLen) {
  const gen = rsGeneratorPoly(eccLen);
  const rem = new Uint8Array(eccLen);
  for (let i = 0; i < data.length; i += 1) {
    const factor = data[i] ^ rem[0];
    rem.copyWithin(0, 1);
    rem[eccLen - 1] = 0;
    if (factor !== 0) {
      for (let j = 0; j < eccLen; j += 1) {
        rem[j] ^= gfMul(gen[j + 1], factor);
      }
    }
  }
  return rem;
}

function encodeDataCodewords(bytes, version, spec) {
  const bits = [];
  const pushBits = (val, len) => {
    for (let i = len - 1; i >= 0; i -= 1) {
      bits.push((val >>> i) & 1);
    }
  };
  pushBits(0b0100, 4);
  pushBits(bytes.length, version < 10 ? 8 : 16);
  for (let i = 0; i < bytes.length; i += 1) {
    pushBits(bytes[i], 8);
  }
  const maxBits = spec.dataCodewords * 8;
  pushBits(0, Math.min(4, maxBits - bits.length));
  while (bits.length % 8 !== 0) bits.push(0);

  const codewords = new Uint8Array(spec.dataCodewords);
  for (let i = 0; i < bits.length / 8; i += 1) {
    let byte = 0;
    for (let b = 0; b < 8; b += 1) {
      byte = (byte << 1) | bits[i * 8 + b];
    }
    codewords[i] = byte;
  }
  const pads = [0xec, 0x11];
  let padIdx = 0;
  for (let i = bits.length / 8; i < spec.dataCodewords; i += 1) {
    codewords[i] = pads[padIdx];
    padIdx ^= 1;
  }
  return codewords;
}

function buildFinalMessage(dataCodewords, spec) {
  const dataBlocks = [];
  const eccBlocks = [];
  let offset = 0;
  for (let i = 0; i < spec.numBlocks1; i += 1) {
    const block = dataCodewords.subarray(offset, offset + spec.dataPerBlock1);
    offset += spec.dataPerBlock1;
    dataBlocks.push(block);
    eccBlocks.push(rsEncode(block, spec.eccPerBlock));
  }
  for (let i = 0; i < spec.numBlocks2; i += 1) {
    const block = dataCodewords.subarray(offset, offset + spec.dataPerBlock2);
    offset += spec.dataPerBlock2;
    dataBlocks.push(block);
    eccBlocks.push(rsEncode(block, spec.eccPerBlock));
  }
  const totalBlocks = dataBlocks.length;
  const maxDataLen = Math.max(spec.dataPerBlock1, spec.dataPerBlock2);
  const out = new Uint8Array(spec.dataCodewords + totalBlocks * spec.eccPerBlock);
  let pos = 0;
  for (let i = 0; i < maxDataLen; i += 1) {
    for (let b = 0; b < totalBlocks; b += 1) {
      if (i < dataBlocks[b].length) out[pos++] = dataBlocks[b][i];
    }
  }
  for (let i = 0; i < spec.eccPerBlock; i += 1) {
    for (let b = 0; b < totalBlocks; b += 1) {
      out[pos++] = eccBlocks[b][i];
    }
  }
  return out;
}

function formatBitsL(mask) {
  const data = (0b01 << 3) | mask;
  let rem = data << 10;
  for (let i = 14; i >= 10; i -= 1) {
    if ((rem >>> i) & 1) rem ^= 0x537 << (i - 10);
  }
  return ((data << 10) | rem) ^ 0x5412;
}

export function encodeQrMatrix(text) {
  const bytes = new TextEncoder().encode(String(text || ''));
  let version = 1;
  while (version <= 10) {
    const spec = VERSION_SPECS_L[version];
    const headerBytes = version < 10 ? 2 : 3;
    if (bytes.length + headerBytes <= spec.dataCodewords) break;
    version += 1;
  }
  if (version > 10) version = 10;
  const spec = VERSION_SPECS_L[version];
  const size = spec.size;

  const modules = Array.from({ length: size }, () => Array(size).fill(false));
  const isFunction = Array.from({ length: size }, () => Array(size).fill(false));

  const setFn = (r, c, dark) => {
    if (r < 0 || r >= size || c < 0 || c >= size) return;
    modules[r][c] = dark;
    isFunction[r][c] = true;
  };

  const drawFinder = (top, left) => {
    for (let dr = -1; dr <= 7; dr += 1) {
      for (let dc = -1; dc <= 7; dc += 1) {
        const inOuter = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6;
        const onBorder = dr === 0 || dr === 6 || dc === 0 || dc === 6;
        const inInner = dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4;
        setFn(top + dr, left + dc, inOuter && (onBorder || inInner));
      }
    }
  };
  drawFinder(0, 0);
  drawFinder(0, size - 7);
  drawFinder(size - 7, 0);

  for (let i = 8; i < size - 8; i += 1) {
    setFn(6, i, i % 2 === 0);
    setFn(i, 6, i % 2 === 0);
  }

  const align = spec.alignment;
  for (let i = 0; i < align.length; i += 1) {
    for (let j = 0; j < align.length; j += 1) {
      if ((i === 0 && j === 0) || (i === 0 && j === align.length - 1) || (i === align.length - 1 && j === 0)) {
        continue;
      }
      const cr = align[i];
      const cc = align[j];
      for (let dr = -2; dr <= 2; dr += 1) {
        for (let dc = -2; dc <= 2; dc += 1) {
          setFn(cr + dr, cc + dc, Math.max(Math.abs(dr), Math.abs(dc)) !== 1);
        }
      }
    }
  }

  setFn(size - 8, 8, true);
  for (let i = 0; i < 9; i += 1) {
    if (!isFunction[8][i]) isFunction[8][i] = true;
    if (!isFunction[i][8]) isFunction[i][8] = true;
  }
  for (let i = 0; i < 8; i += 1) {
    if (!isFunction[8][size - 1 - i]) isFunction[8][size - 1 - i] = true;
    if (!isFunction[size - 1 - i][8]) isFunction[size - 1 - i][8] = true;
  }

  const dataCw = encodeDataCodewords(bytes.subarray(0, spec.dataCodewords - 2), version, spec);
  const fullMsg = buildFinalMessage(dataCw, spec);

  let bitIdx = 0;
  const totalBits = fullMsg.length * 8;
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let vert = 0; vert < size; vert += 1) {
      for (let j = 0; j < 2; j += 1) {
        const c = right - j;
        const upward = ((right + 1) & 2) === 0;
        const r = upward ? size - 1 - vert : vert;
        if (!isFunction[r][c] && bitIdx < totalBits) {
          modules[r][c] = ((fullMsg[bitIdx >>> 3] >>> (7 - (bitIdx & 7))) & 1) === 1;
          bitIdx += 1;
        }
      }
    }
  }

  const mask = 0;
  for (let r = 0; r < size; r += 1) {
    for (let c = 0; c < size; c += 1) {
      if (!isFunction[r][c] && (r + c) % 2 === 0) {
        modules[r][c] = !modules[r][c];
      }
    }
  }

  const fmt = formatBitsL(mask);
  const bit = (i) => ((fmt >>> i) & 1) === 1;
  for (let i = 0; i <= 5; i += 1) setFn(8, i, bit(i));
  setFn(8, 7, bit(6));
  setFn(8, 8, bit(7));
  setFn(7, 8, bit(8));
  for (let i = 9; i < 15; i += 1) setFn(14 - i, 8, bit(i));
  for (let i = 0; i < 8; i += 1) setFn(size - 1 - i, 8, bit(i));
  for (let i = 8; i < 15; i += 1) setFn(8, size - 15 + i, bit(i));

  return modules;
}

export function renderQrSvg(value, label = 'HeartCode Pairing QR Code') {
  const matrix = encodeQrMatrix(value);
  const size = matrix.length;
  const quiet = 2;
  const vb = size + quiet * 2;
  let d = '';
  for (let r = 0; r < size; r += 1) {
    for (let c = 0; c < size; c += 1) {
      if (matrix[r][c]) d += `M${c + quiet},${r + quiet}h1v1h-1z`;
    }
  }
  const safeLabel = String(label).replace(/["<>]/g, '');
  return `<svg aria-label="${safeLabel}" role="img" shape-rendering="crispEdges" viewBox="0 0 ${vb} ${vb}" xmlns="http://www.w3.org/2000/svg"><rect fill="#ffffff" width="${vb}" height="${vb}" rx="2"/><path d="${d}" fill="#111315"/></svg>`;
}

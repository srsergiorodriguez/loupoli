/** One UTF-8 text entry to store in a PNG iTXt chunk. */
export interface PngTextEntry {
  readonly keyword: string;
  readonly text: string;
}

const PNG_SIGNATURE = new Uint8Array([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a
]);

const PNG_CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let index = 0; index < 256; index += 1) {
    let value = index;
    for (let bit = 0; bit < 8; bit += 1) {
      value = (value & 1) !== 0 ? 0xedb88320 ^ (value >>> 1) : value >>> 1;
    }
    table[index] = value >>> 0;
  }
  return table;
})();

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (let index = 0; index < bytes.length; index += 1) {
    crc = PNG_CRC_TABLE[(crc ^ bytes[index]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function readU32(bytes: Uint8Array, offset: number): number {
  return (
    bytes[offset] * 0x1000000 +
    (bytes[offset + 1] << 16) +
    (bytes[offset + 2] << 8) +
    bytes[offset + 3]
  ) >>> 0;
}

function writeU32(bytes: Uint8Array, offset: number, value: number): void {
  bytes[offset] = (value >>> 24) & 0xff;
  bytes[offset + 1] = (value >>> 16) & 0xff;
  bytes[offset + 2] = (value >>> 8) & 0xff;
  bytes[offset + 3] = value & 0xff;
}

function isPng(bytes: Uint8Array): boolean {
  if (bytes.length < 8) {
    return false;
  }
  for (let index = 0; index < PNG_SIGNATURE.length; index += 1) {
    if (bytes[index] !== PNG_SIGNATURE[index]) {
      return false;
    }
  }
  return true;
}

interface PngChunkRange {
  readonly type: string;
  readonly start: number;
  readonly dataStart: number;
  readonly end: number;
}

function pngChunkRanges(bytes: Uint8Array): PngChunkRange[] {
  if (!isPng(bytes)) {
    throw new Error('The render output is not a valid PNG.');
  }
  const chunks: PngChunkRange[] = [];
  let offset = 8;
  while (offset + 12 <= bytes.length) {
    const length = readU32(bytes, offset);
    const end = offset + 12 + length;
    if (end > bytes.length) {
      throw new Error('The PNG data is truncated.');
    }
    const type = String.fromCharCode(
      bytes[offset + 4],
      bytes[offset + 5],
      bytes[offset + 6],
      bytes[offset + 7]
    );
    chunks.push({
      type,
      start: offset,
      dataStart: offset + 8,
      end
    });
    offset = end;
    if (type === 'IEND') {
      break;
    }
  }
  if (chunks.length === 0 || chunks[0].type !== 'IHDR') {
    throw new Error('The PNG data has no IHDR chunk.');
  }
  return chunks;
}

function keywordAt(
  bytes: Uint8Array,
  dataStart: number,
  dataEnd: number
): string | null {
  const zero = bytes.subarray(dataStart, dataEnd).indexOf(0);
  if (zero < 0 || zero > 79) {
    return null;
  }
  return String.fromCharCode(
    ...bytes.subarray(dataStart, dataStart + zero)
  );
}

function iTXtText(
  bytes: Uint8Array,
  dataStart: number,
  dataEnd: number
): { keyword: string; text: string } | null {
  const zero = bytes.subarray(dataStart, dataEnd).indexOf(0);
  if (zero < 0 || zero > 79) {
    return null;
  }
  const keyword = String.fromCharCode(
    ...bytes.subarray(dataStart, dataStart + zero)
  );
  let cursor = dataStart + zero + 1;
  if (cursor + 2 > dataEnd) {
    return null;
  }
  const compressionFlag = bytes[cursor];
  cursor += 2;
  if (compressionFlag !== 0) {
    return null;
  }
  const languageEnd = bytes.subarray(cursor, dataEnd).indexOf(0);
  if (languageEnd < 0) {
    return null;
  }
  cursor += languageEnd + 1;
  const translatedEnd = bytes.subarray(cursor, dataEnd).indexOf(0);
  if (translatedEnd < 0) {
    return null;
  }
  cursor += translatedEnd + 1;
  return {
    keyword,
    text: new TextDecoder().decode(bytes.subarray(cursor, dataEnd))
  };
}

function makeChunk(type: string, data: Uint8Array): Uint8Array {
  const chunk = new Uint8Array(12 + data.length);
  writeU32(chunk, 0, data.length);
  for (let index = 0; index < 4; index += 1) {
    chunk[4 + index] = type.charCodeAt(index);
  }
  chunk.set(data, 8);
  writeU32(chunk, 8 + data.length, crc32(chunk.subarray(4, 8 + data.length)));
  return chunk;
}

function makeITXt(keyword: string, text: string): Uint8Array {
  const keywordBytes = new TextEncoder().encode(keyword);
  const textBytes = new TextEncoder().encode(text);
  // keyword, NUL, compression flag, compression method, empty language tag
  // and NUL, empty translated keyword and NUL, then the UTF-8 text.
  const data = new Uint8Array(keywordBytes.length + 5 + textBytes.length);
  let cursor = 0;
  data.set(keywordBytes, cursor);
  cursor += keywordBytes.length;
  data[cursor] = 0;
  cursor += 1;
  data[cursor] = 0;
  cursor += 1;
  data[cursor] = 0;
  cursor += 1;
  data[cursor] = 0;
  cursor += 1;
  data[cursor] = 0;
  cursor += 1;
  data.set(textBytes, cursor);
  return makeChunk('iTXt', data);
}

/** Read one UTF-8 iTXt entry from a PNG, or null when it is absent. */
export function readPngText(bytes: Uint8Array, keyword: string): string | null {
  try {
    for (const chunk of pngChunkRanges(bytes)) {
      if (chunk.type !== 'iTXt') {
        continue;
      }
      const entry = iTXtText(bytes, chunk.dataStart, chunk.end - 4);
      if (entry?.keyword === keyword) {
        return entry.text;
      }
    }
  } catch {
    // The caller is reading optional metadata from an arbitrary image.
  }
  return null;
}

/**
 * Add or replace iTXt entries immediately after IHDR.
 *
 * Existing image chunks are copied byte-for-byte. Existing text chunks with
 * the same keyword are removed so repeated writes produce a single entry.
 */
export function writePngText(
  bytes: Uint8Array,
  entries: readonly PngTextEntry[]
): Uint8Array {
  const chunks = pngChunkRanges(bytes);
  const replaced = new Set(entries.map((entry) => entry.keyword));
  const replacementChunks = entries.map((entry) =>
    makeITXt(entry.keyword, entry.text)
  );
  const additionsSize = replacementChunks.reduce(
    (total, chunk) => total + chunk.length,
    0
  );
  const kept = chunks.filter((chunk) => {
    if (chunk.type === 'iTXt') {
      const entry = iTXtText(bytes, chunk.dataStart, chunk.end - 4);
      if (entry && replaced.has(entry.keyword)) {
        return false;
      }
    } else if (chunk.type === 'tEXt' || chunk.type === 'zTXt') {
      const keyword = keywordAt(bytes, chunk.dataStart, chunk.end - 4);
      if (keyword && replaced.has(keyword)) {
        return false;
      }
    }
    return true;
  });
  const originalSize = kept.reduce(
    (total, chunk) => total + chunk.end - chunk.start,
    0
  );
  const output = new Uint8Array(
    PNG_SIGNATURE.length + originalSize + additionsSize
  );
  output.set(PNG_SIGNATURE, 0);
  let cursor = PNG_SIGNATURE.length;
  for (const chunk of kept) {
    output.set(bytes.subarray(chunk.start, chunk.end), cursor);
    cursor += chunk.end - chunk.start;
    if (chunk.type === 'IHDR') {
      for (const addition of replacementChunks) {
        output.set(addition, cursor);
        cursor += addition.length;
      }
    }
  }
  return output;
}

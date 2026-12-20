import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { inflateSync } from "node:zlib";
import {
  appendRawPrintFinish,
  decodeEscPosRaster,
  encodeEscPosRaster,
  formatKotPaymentStatusLine,
  getPrintThreshold,
  getPrintableWidthMm,
  isBlankRasterBitmap,
  normalizeDotsPerLine,
  normalizePrintDarkness,
  normalizePrintMethod,
  rasterizeLogoBitmap,
  rasterBitmapToRgba,
  trimTrailingWhiteRows,
  wrapTextByWords,
} from "../../electron/print-core.cjs";

const decodeRgbaPng = (png) => {
  let offset = 8;
  let width = 0;
  let height = 0;
  const imageData = [];

  while (offset < png.length) {
    const length = png.readUInt32BE(offset);
    const type = png.toString("ascii", offset + 4, offset + 8);
    const data = png.subarray(offset + 8, offset + 8 + length);
    if (type === "IHDR") {
      width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
      expect(data[8]).toBe(8);
      expect(data[9]).toBe(6);
    } else if (type === "IDAT") {
      imageData.push(data);
    }
    offset += length + 12;
  }

  const rowLength = width * 4;
  const inflated = inflateSync(Buffer.concat(imageData));
  const pixels = Buffer.alloc(rowLength * height);
  const paeth = (left, above, upperLeft) => {
    const estimate = left + above - upperLeft;
    const leftDistance = Math.abs(estimate - left);
    const aboveDistance = Math.abs(estimate - above);
    const upperLeftDistance = Math.abs(estimate - upperLeft);
    if (leftDistance <= aboveDistance && leftDistance <= upperLeftDistance) return left;
    return aboveDistance <= upperLeftDistance ? above : upperLeft;
  };

  for (let y = 0; y < height; y += 1) {
    const sourceRow = y * (rowLength + 1);
    const targetRow = y * rowLength;
    const filter = inflated[sourceRow];
    for (let x = 0; x < rowLength; x += 1) {
      const raw = inflated[sourceRow + x + 1];
      const left = x >= 4 ? pixels[targetRow + x - 4] : 0;
      const above = y > 0 ? pixels[targetRow - rowLength + x] : 0;
      const upperLeft = y > 0 && x >= 4 ? pixels[targetRow - rowLength + x - 4] : 0;
      const predictor = filter === 1 ? left
        : filter === 2 ? above
          : filter === 3 ? Math.floor((left + above) / 2)
            : filter === 4 ? paeth(left, above, upperLeft)
              : 0;
      pixels[targetRow + x] = (raw + predictor) & 0xff;
    }
  }

  return { width, height, pixels };
};

describe("USB raw print core", () => {
  it("wraps chef notes at spaces without splitting words", () => {
    expect(wrapTextByWords("Make the fries masala", 10)).toEqual(["Make the", "fries", "masala"]);
    expect(wrapTextByWords("extraordinarily longword blah", 8)).toEqual(["extraordinarily", "longword", "blah"]);
  });

  it("formats KOT payment status across the available receipt width", () => {
    const dueLine = formatKotPaymentStatusLine("due", 40);
    const paidLine = formatKotPaymentStatusLine("paid", 24);

    expect(dueLine).toBe(`Payment Status${" ".repeat(23)}Due`);
    expect(dueLine).toHaveLength(40);
    expect(paidLine).toBe(`Payment Status${" ".repeat(6)}Paid`);
    expect(paidLine).toHaveLength(24);
  });

  it("keeps the original blue transparent logo for app screens", () => {
    const png = readFileSync(new URL("../../public/Logo.png", import.meta.url));
    const { width, height, pixels } = decodeRgbaPng(png);
    let transparentPixels = 0;
    let visiblePixels = 0;
    let blueVisiblePixels = 0;

    for (let offset = 0; offset < pixels.length; offset += 4) {
      const [red, green, blue, alpha] = pixels.subarray(offset, offset + 4);
      if (alpha === 0) transparentPixels += 1;
      if (alpha > 16) {
        visiblePixels += 1;
        if (blue > red + 30 && blue > green + 30) blueVisiblePixels += 1;
      }
    }

    expect({ width, height }).toEqual({ width: 274, height: 199 });
    expect(transparentPixels).toBeGreaterThan(1000);
    expect(blueVisiblePixels).toBeGreaterThan(1000);
    expect(blueVisiblePixels / visiblePixels).toBeGreaterThan(0.5);
  });

  it("keeps a separate dark transparent logo asset for receipt printing", () => {
    const png = readFileSync(new URL("../../public/Logo-print.png", import.meta.url));
    const { width, height, pixels } = decodeRgbaPng(png);
    let transparentPixels = 0;
    let visiblePixels = 0;
    let darkVisiblePixels = 0;

    for (let offset = 0; offset < pixels.length; offset += 4) {
      const [red, green, blue, alpha] = pixels.subarray(offset, offset + 4);
      if (alpha === 0) transparentPixels += 1;
      if (alpha > 16) {
        visiblePixels += 1;
        if (red < 32 && green < 32 && blue < 32) darkVisiblePixels += 1;
      }
    }

    expect({ width, height }).toEqual({ width: 274, height: 199 });
    expect(transparentPixels).toBeGreaterThan(1000);
    expect(darkVisiblePixels).toBeGreaterThan(1000);
    expect(darkVisiblePixels / visiblePixels).toBeGreaterThan(0.5);
  });

  it("starts with ESC @ and ends with feed then cut", () => {
    const bytes = appendRawPrintFinish(Buffer.from([0x1d, 0x76, 0x30, 0x00]));
    expect([...bytes.subarray(0, 2)]).toEqual([0x1b, 0x40]);
    expect([...bytes.subarray(-7)]).toEqual([0x1b, 0x64, 0x03, 0x1d, 0x56, 0x42, 0x00]);
  });

  it("detects an all-white raster bitmap", () => {
    expect(isBlankRasterBitmap(Buffer.alloc(4 * 10), 10)).toBe(true);
    const bitmap = Buffer.alloc(4 * 10);
    bitmap[0] = 0;
    bitmap[3] = 255;
    expect(isBlankRasterBitmap(bitmap, 10)).toBe(false);
  });

  it("defaults saved printer names to direct printing", () => {
    expect(normalizePrintMethod("direct")).toBe("direct");
    expect(normalizePrintMethod("windows")).toBe("windows");
    expect(normalizePrintMethod()).toBe("direct");
  });

  it("normalizes the selected print width and software darkness safely", () => {
    expect([576, 512, 384].map((width) => normalizeDotsPerLine(width))).toEqual([576, 512, 384]);
    expect(normalizeDotsPerLine("384")).toBe(384);
    expect(normalizeDotsPerLine(500)).toBe(576);
    expect(normalizeDotsPerLine(undefined, 384)).toBe(384);
    expect([0, 50, 100].map(normalizePrintDarkness)).toEqual([0, 50, 100]);
    expect(normalizePrintDarkness(-10)).toBe(0);
    expect(normalizePrintDarkness(120)).toBe(100);
    expect(normalizePrintDarkness("invalid")).toBe(50);
    expect([0, 50, 100].map(getPrintThreshold)).toEqual([140, 160, 180]);
  });

  it("uses logo darkness when converting transparent and gray custom PNG pixels", () => {
    const rgba = Buffer.from([
      0, 0, 0, 0,
      150, 150, 150, 255,
    ]);

    const lightLogo = rasterizeLogoBitmap(2, 1, rgba, 0);
    const darkLogo = rasterizeLogoBitmap(2, 1, rgba, 100);

    expect(lightLogo).toHaveLength(1);
    expect(darkLogo).toHaveLength(1);
    expect(lightLogo[0] & 0x80).toBe(0);
    expect(darkLogo[0] & 0x80).toBe(0);
    expect(lightLogo[0] & 0x40).toBe(0);
    expect(darkLogo[0] & 0x40).not.toBe(0);
  });

  it("preserves the multi-row grayscale dithering pattern", () => {
    const grayscaleValues = [140, 145, 150, 155, 160, 165, 170, 175, 175, 170, 165, 160, 155, 150, 145, 140];
    const rgba = Buffer.from(grayscaleValues.flatMap((value) => [value, value, value, 255]));

    expect(rasterizeLogoBitmap(8, 2, rgba, 50)).toEqual(Buffer.from([0xa9, 0x15]));
  });

  it("preserves pixel placement across multiple decoded raster rows", () => {
    const bytesPerRow = 576 / 8;
    const bitmap = Buffer.alloc(bytesPerRow * 2);
    bitmap[0] = 0x80;
    bitmap[bytesPerRow + 1] = 0x40;

    const rgba = rasterBitmapToRgba(576, 2, bitmap);
    const rowTwoStart = 576 * 4;

    expect([...rgba.subarray(0, 4)]).toEqual([0, 0, 0, 255]);
    expect([...rgba.subarray(rowTwoStart, rowTwoStart + 4)]).toEqual([255, 255, 255, 255]);
    expect([...rgba.subarray(rowTwoStart + 9 * 4, rowTwoStart + 10 * 4)]).toEqual([0, 0, 0, 255]);
  });

  it("rejects malformed custom logo bitmap dimensions", () => {
    expect(() => rasterizeLogoBitmap(0, 1, Buffer.alloc(0))).toThrow(/dimensions/i);
    expect(() => rasterizeLogoBitmap(1, 0, Buffer.alloc(0))).toThrow(/dimensions/i);
    expect(() => rasterizeLogoBitmap(1, 1, Buffer.alloc(3))).toThrow(/dimensions/i);
    expect(() => rasterizeLogoBitmap(1, 1, [])).toThrow(/dimensions/i);
  });

  it("maps dots per line to the printer's physical 8-dots-per-mm width", () => {
    expect([576, 512, 384].map(getPrintableWidthMm)).toEqual([72, 64, 48]);
    expect(() => getPrintableWidthMm(500)).toThrow(/dots per line/i);
  });

  it("converts decoded ESC/POS bits into the same black and white picture", () => {
    const bitmap = Buffer.from([0x80, 0x40]);
    const rgba = rasterBitmapToRgba(384, 1, Buffer.concat([
      Buffer.concat([bitmap, Buffer.alloc(46)]),
    ]));
    expect(rgba.length).toBe(384 * 4);
    expect([...rgba.subarray(0, 8)]).toEqual([0, 0, 0, 255, 255, 255, 255, 255]);
    expect([...rgba.subarray(32, 40)]).toEqual([255, 255, 255, 255, 0, 0, 0, 255]);
    expect([...rgba.subarray(-4)]).toEqual([255, 255, 255, 255]);
    expect(() => rasterBitmapToRgba(576, 1, Buffer.alloc(1))).toThrow(/width and height/i);
    expect(() => rasterBitmapToRgba(500, 1, Buffer.alloc(63))).toThrow(/width and height/i);
    expect(() => rasterBitmapToRgba(576, 0, Buffer.alloc(0))).toThrow(/width and height/i);
    expect(() => rasterBitmapToRgba(576, 1, [])).toThrow(/width and height/i);
  });

  it("rejects invalid and blank raster sizes", () => {
    expect(isBlankRasterBitmap(null, 576)).toBe(true);
    expect(isBlankRasterBitmap(Buffer.alloc(4), 0)).toBe(true);
    expect(isBlankRasterBitmap(Buffer.alloc(576 * 4), 576)).toBe(true);
  });

  it("accepts Uint-like text in an ESC/POS frame", () => {
    expect(appendRawPrintFinish([0x01, 0x02]).length).toBe(11);
  });

  it("uses alpha compositing and the dark-pixel threshold across the whole raster", () => {
    const transparentBlack = Buffer.from([0, 0, 0, 0]);
    expect(isBlankRasterBitmap(transparentBlack, 1)).toBe(true);

    const thresholdGray = Buffer.from([245, 245, 245, 255]);
    expect(isBlankRasterBitmap(thresholdGray, 1)).toBe(true);

    const lastDarkPixel = Buffer.from([
      255, 255, 255, 255,
      255, 255, 255, 255,
      0, 0, 0, 255,
    ]);
    expect(isBlankRasterBitmap(lastDarkPixel, 3)).toBe(false);
    expect(isBlankRasterBitmap(Buffer.from([100, 0, 0, 255]), 1)).toBe(false);
    expect(isBlankRasterBitmap(Buffer.from([0, 200, 0, 255]), 1)).toBe(false);
    expect(isBlankRasterBitmap(Buffer.from([200, 200, 200, 128]), 1)).toBe(false);
  });

  it("uses the blue channel's luminance weight for blue-only pixels", () => {
    expect(isBlankRasterBitmap(Buffer.from([0, 0, 255, 255]), 1)).toBe(false);
  });

  it("rejects rasters with a zero-height or invalid-width geometry", () => {
    expect(isBlankRasterBitmap(Buffer.alloc(0), 1)).toBe(true);
    expect(isBlankRasterBitmap(Buffer.alloc(4), Number.MAX_SAFE_INTEGER + 1)).toBe(true);
    expect(isBlankRasterBitmap(Buffer.from([0, 0, 0, 255, 0]), 1)).toBe(true);
  });

  it("encodes and decodes supported raster widths in strips of at most 255 rows", () => {
    for (const width of [576, 512, 384]) {
      const bytesPerRow = width / 8;
      const height = 256;
      const bitmap = Buffer.alloc(bytesPerRow * height);
      bitmap[0] = 0x80;
      bitmap[bytesPerRow - 1] = 0x01;
      bitmap[bytesPerRow * 255 - 1] = 0xff;
      bitmap[bytesPerRow * (height - 1)] = 0x40;

      const encoded = encodeEscPosRaster(width, height, bitmap);
      const decoded = decodeEscPosRaster(encoded);

      expect(decoded).toEqual({ width, height, bitmap });
      expect([...encoded.subarray(0, 4)]).toEqual([0x1d, 0x76, 0x30, 0x00]);
      expect(encoded[6]).toBe(255);
      expect(encoded[encoded.length - (bytesPerRow + 8) + 6]).toBe(1);
    }

    const exactly255Rows = encodeEscPosRaster(576, 255, Buffer.alloc(576 / 8 * 255));
    expect(decodeEscPosRaster(exactly255Rows).height).toBe(255);
    const incompleteSecondStrip = Buffer.from([0x1d, 0x76, 0x30, 0x00, 1, 0, 1, 0, 0, 0x1d, 0x76, 0x30, 0x00, 1, 0, 1]);
    expect(() => decodeEscPosRaster(incompleteSecondStrip)).toThrow("Invalid GS v 0 raster command at byte 9.");
  });

  it("trims trailing white rows while preserving requested bottom padding", () => {
    const bitmap = Buffer.from([
      0, 0, 0, 255,
      255, 255, 255, 255,
      0, 0, 0, 255,
      255, 255, 255, 255,
      255, 255, 255, 255,
    ]);

    expect(trimTrailingWhiteRows(bitmap, 1, 1)).toEqual({
      height: 4,
      bitmap: bitmap.subarray(0, 16),
    });
  });

  it("rejects a raster width not supported by the printer profiles", () => {
    expect(() => encodeEscPosRaster(500, 1, Buffer.alloc(63))).toThrow(/dots per line/i);
  });

  it("rejects invalid raster geometry and malformed ESC/POS strips", () => {
    expect(() => encodeEscPosRaster(576, 0, Buffer.alloc(0))).toThrow(/height/i);
    expect(() => encodeEscPosRaster(576, 1, Buffer.alloc(71))).toThrow(/width and height/i);
    expect(() => decodeEscPosRaster(null)).toThrow(/Buffer/i);
    expect(() => decodeEscPosRaster(Buffer.alloc(0))).toThrow(/No GS v 0/i);
    expect(() => decodeEscPosRaster(Buffer.from([0x00]))).toThrow(/Invalid GS v 0/i);
    expect(() => decodeEscPosRaster(Buffer.from([0, 0x76, 0x30, 0, 1, 0, 1, 0, 0]))).toThrow(/Invalid GS v 0/i);
    expect(() => decodeEscPosRaster(Buffer.from([0x1d, 0, 0x30, 0, 1, 0, 1, 0, 0]))).toThrow(/Invalid GS v 0/i);
    expect(() => decodeEscPosRaster(Buffer.from([0x1d, 0x76, 0, 0, 1, 0, 1, 0, 0]))).toThrow(/Invalid GS v 0/i);
    expect(() => decodeEscPosRaster(Buffer.from([0x1d, 0x76, 0x30, 0, 1, 0, 1]))).toThrow(/Invalid GS v 0/i);
    expect(() => decodeEscPosRaster(Buffer.from([0x1d, 0x76, 0x30, 0x01, 1, 0, 1, 0, 0]))).toThrow(/mode/i);
    expect(() => decodeEscPosRaster(Buffer.from([0x1d, 0x76, 0x30, 0x00, 0, 0, 1, 0]))).toThrow(/dimensions/i);
    expect(() => decodeEscPosRaster(Buffer.from([0x1d, 0x76, 0x30, 0x00, 1, 0, 2, 0, 0]))).toThrow(/incomplete/i);

    const firstStrip = encodeEscPosRaster(576, 1, Buffer.alloc(72));
    const differentWidthStrip = encodeEscPosRaster(512, 1, Buffer.alloc(64));
    expect(() => decodeEscPosRaster(Buffer.concat([firstStrip, differentWidthStrip]))).toThrow(/dimensions/i);

    const highByteHeader = Buffer.alloc(8 + 256 * 256);
    highByteHeader.set([0x1d, 0x76, 0x30, 0x00, 0, 1, 0, 1]);
    expect(decodeEscPosRaster(highByteHeader)).toMatchObject({ width: 2048, height: 256 });
  });

  it("rejects invalid trim inputs and leaves all-white images unchanged", () => {
    expect(() => trimTrailingWhiteRows(null, 1)).toThrow(/dimensions/i);
    expect(() => trimTrailingWhiteRows(Buffer.alloc(4), 0)).toThrow(/dimensions/i);
    expect(() => trimTrailingWhiteRows(Buffer.alloc(4), -1)).toThrow(/dimensions/i);
    expect(() => trimTrailingWhiteRows(Buffer.alloc(4), 1, -1)).toThrow(/padding/i);
    const white = Buffer.alloc(12, 255);
    expect(trimTrailingWhiteRows(white, 1)).toEqual({ height: 3, bitmap: white });
    expect(() => trimTrailingWhiteRows(Buffer.alloc(0), 1)).toThrow(/dimensions/i);
    expect(() => trimTrailingWhiteRows(Buffer.alloc(5), 1)).toThrow(/dimensions/i);
    expect(() => trimTrailingWhiteRows(Buffer.alloc(4), 1, 0.5)).toThrow(/padding/i);

    const firstRowInk = Buffer.alloc(24, 255);
    firstRowInk.set([0, 0, 0, 255], 0);
    expect(trimTrailingWhiteRows(firstRowInk, 2)).toEqual({
      height: 1,
      bitmap: firstRowInk.subarray(0, 8),
    });
  });
});

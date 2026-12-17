import { describe, expect, it } from "vitest";
import {
  appendRawPrintFinish,
  isBlankRasterBitmap,
  normalizePrintMethod,
} from "../../electron/print-core.cjs";

describe("USB raw print core", () => {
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
  });

  it("uses the blue channel's luminance weight for blue-only pixels", () => {
    expect(isBlankRasterBitmap(Buffer.from([0, 0, 255, 255]), 1)).toBe(false);
  });

  it("rejects rasters with a zero-height or invalid-width geometry", () => {
    expect(isBlankRasterBitmap(Buffer.alloc(0), 1)).toBe(true);
    expect(isBlankRasterBitmap(Buffer.alloc(4), Number.MAX_SAFE_INTEGER + 1)).toBe(true);
  });
});

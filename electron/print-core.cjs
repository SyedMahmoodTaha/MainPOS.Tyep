const normalizePrintMethod = (value) => value === "windows" ? "windows" : "direct";

const wrapTextByWords = (value, maxWidth) => {
    const width = Math.max(1, Math.floor(Number(maxWidth) || 1));
    const lines = [];
    for (const paragraph of String(value ?? "").split(/\r?\n/)) {
        let line = "";
        for (const word of paragraph.split(/\s+/).filter(Boolean)) {
            if (!line) line = word;
            else if (line.length + word.length + 1 <= width) line += ` ${word}`;
            else {
                lines.push(line);
                line = word;
            }
        }
        if (line) lines.push(line);
    }
    return lines.length ? lines : [""];
};

const appendRawPrintFinish = (receiptBytes) => Buffer.concat([
    Buffer.from([0x1b, 0x40]),
    Buffer.isBuffer(receiptBytes) ? receiptBytes : Buffer.from(receiptBytes),
    Buffer.from([0x1b, 0x64, 0x03]),
    Buffer.from([0x1d, 0x56, 0x42, 0x00]),
]);

const supportedDotsPerLine = new Set([576, 512, 384]);
const normalizeDotsPerLine = (value, fallback = 576) => {
    const dots = Number(value);
    if (supportedDotsPerLine.has(dots)) return dots;
    const fallbackDots = Number(fallback);
    return supportedDotsPerLine.has(fallbackDots) ? fallbackDots : 576;
};
const normalizePrintDarkness = (value, fallback = 50) => {
    const number = Number(value);
    const defaultValue = Number.isFinite(Number(fallback)) ? Number(fallback) : 50;
    const normalized = Number.isFinite(number) ? number : defaultValue;
    return Math.round(Math.min(100, Math.max(0, normalized)));
};
const formatKotPaymentStatusLine = (paymentStatus, width = 48) => {
    const label = "Payment Status";
    const status = paymentStatus === "paid" ? "Paid" : "Due";
    const lineWidth = Math.max(1, Math.floor(Number(width) || 48));
    const spacing = Math.max(1, lineWidth - label.length - status.length);
    return `${label}${" ".repeat(spacing)}${status}`;
};
const getPrintThreshold = (darkness) => 140 + (normalizePrintDarkness(darkness) * 0.4);
const getPrintableWidthMm = (dotsPerLine) => {
    if (!supportedDotsPerLine.has(dotsPerLine)) {
        throw new RangeError(`Unsupported dots per line: ${dotsPerLine}.`);
    }
    return dotsPerLine / 8;
};

const rasterizeLogoBitmap = (width, height, rgba, darkness = 75) => {
    if (!Number.isSafeInteger(width) || width <= 0
        || !Number.isSafeInteger(height) || height <= 0
        || !Buffer.isBuffer(rgba)
        || rgba.length !== width * height * 4) {
        throw new RangeError("Logo bitmap dimensions are invalid.");
    }

    const bytesPerRow = Math.ceil(width / 8);
    const raster = Buffer.alloc(bytesPerRow * height);
    const threshold = 130 + (normalizePrintDarkness(darkness, 75) * 0.4);
    let currentErrors = new Float32Array(width + 2);
    let nextErrors = new Float32Array(width + 2);

    for (let y = 0; y < height; y += 1) {
        for (let x = 0; x < width; x += 1) {
            const pixelIndex = (y * width + x) * 4;
            const alpha = rgba[pixelIndex + 3] / 255;
            const luminance = (
                rgba[pixelIndex] * 0.299
                + rgba[pixelIndex + 1] * 0.587
                + rgba[pixelIndex + 2] * 0.114
            ) * alpha + 255 * (1 - alpha);
            const errorIndex = x + 1;
            const adjustedLuminance = Math.min(255, Math.max(0, luminance + currentErrors[errorIndex]));
            const quantized = adjustedLuminance < threshold ? 0 : 255;
            const error = adjustedLuminance - quantized;

            if (quantized === 0) raster[y * bytesPerRow + Math.floor(x / 8)] |= 0x80 >> (x % 8);
            currentErrors[errorIndex + 1] += error * (7 / 16);
            nextErrors[errorIndex - 1] += error * (3 / 16);
            nextErrors[errorIndex] += error * (5 / 16);
            nextErrors[errorIndex + 1] += error * (1 / 16);
        }

        const previousErrors = currentErrors;
        currentErrors = nextErrors;
        nextErrors = previousErrors;
        nextErrors.fill(0);
    }

    return raster;
};

const encodeEscPosRaster = (width, height, bitmap) => {
    if (!supportedDotsPerLine.has(width)) {
        throw new RangeError(`Unsupported dots per line: ${width}.`);
    }
    if (!Number.isSafeInteger(height) || height <= 0) {
        throw new RangeError("Raster height must be a positive whole number.");
    }
    const bytesPerRow = width / 8;
    if (!Buffer.isBuffer(bitmap) || bitmap.length !== bytesPerRow * height) {
        throw new RangeError("Raster data does not match its width and height.");
    }

    const commands = [];
    for (let row = 0; row < height; row += 255) {
        const stripRows = Math.min(255, height - row);
        commands.push(
            Buffer.from([
                0x1d, 0x76, 0x30, 0x00,
                bytesPerRow & 0xff, (bytesPerRow >> 8) & 0xff,
                stripRows & 0xff, (stripRows >> 8) & 0xff,
            ]),
            bitmap.subarray(row * bytesPerRow, (row + stripRows) * bytesPerRow),
        );
    }
    return Buffer.concat(commands);
};

const decodeEscPosRaster = (bytes) => {
    if (!Buffer.isBuffer(bytes)) throw new TypeError("Raster commands must be a Buffer.");
    let offset = 0;
    let bytesPerRow = 0;
    let height = 0;
    const strips = [];

    while (offset < bytes.length) {
        if (bytes.length - offset < 8
            || bytes[offset] !== 0x1d
            || bytes[offset + 1] !== 0x76
            || bytes[offset + 2] !== 0x30) {
            throw new Error(`Invalid GS v 0 raster command at byte ${offset}.`);
        }
        if (bytes[offset + 3] !== 0x00) throw new Error("Unsupported GS v 0 raster mode.");
        const stripBytesPerRow = bytes[offset + 4] + (bytes[offset + 5] << 8);
        const stripRows = bytes[offset + 6] + (bytes[offset + 7] << 8);
        if (!stripBytesPerRow || !stripRows || (bytesPerRow && stripBytesPerRow !== bytesPerRow)) {
            throw new Error("Invalid GS v 0 raster dimensions.");
        }
        const dataStart = offset + 8;
        const dataEnd = dataStart + stripBytesPerRow * stripRows;
        if (dataEnd > bytes.length) throw new Error("GS v 0 raster data is incomplete.");
        bytesPerRow = stripBytesPerRow;
        height += stripRows;
        strips.push(bytes.subarray(dataStart, dataEnd));
        offset = dataEnd;
    }

    if (!strips.length) throw new Error("No GS v 0 raster commands were found.");
    return { width: bytesPerRow * 8, height, bitmap: Buffer.concat(strips) };
};

const rasterBitmapToRgba = (width, height, bitmap) => {
    if (!supportedDotsPerLine.has(width)
        || !Number.isSafeInteger(height)
        || height <= 0
        || !Buffer.isBuffer(bitmap)
        || bitmap.length !== (width / 8) * height) {
        throw new RangeError("Raster data does not match its width and height.");
    }

    const rgba = Buffer.alloc(width * height * 4);
    for (let y = 0; y < height; y += 1) {
        for (let x = 0; x < width; x += 1) {
            const isBlack = (bitmap[y * (width / 8) + Math.floor(x / 8)] & (0x80 >> (x % 8))) !== 0;
            const pixel = (y * width + x) * 4;
            const color = isBlack ? 0 : 255;
            rgba[pixel] = color;
            rgba[pixel + 1] = color;
            rgba[pixel + 2] = color;
            rgba[pixel + 3] = 255;
        }
    }
    return rgba;
};

const trimTrailingWhiteRows = (bitmap, width, keepBottomRows = 0) => {
    if (!Buffer.isBuffer(bitmap)) throw new RangeError("Bitmap dimensions are invalid.");
    if (!Number.isSafeInteger(width) || width <= 0) throw new RangeError("Bitmap dimensions are invalid.");
    if (bitmap.length === 0 || bitmap.length % (width * 4) !== 0) throw new RangeError("Bitmap dimensions are invalid.");
    if (!Number.isSafeInteger(keepBottomRows) || keepBottomRows < 0) {
        throw new RangeError("Bottom padding must be a non-negative whole number.");
    }

    const height = bitmap.length / (width * 4);
    let lastInkRow = -1;
    for (let row = height - 1; row >= 0; row -= 1) {
        const rowStart = row * width * 4;
        if (!isBlankRasterBitmap(bitmap.subarray(rowStart, rowStart + width * 4), width)) {
            lastInkRow = row;
            break;
        }
    }
    if (lastInkRow < 0) return { height, bitmap };
    const trimmedHeight = Math.min(height, lastInkRow + 1 + keepBottomRows);
    return {
        height: trimmedHeight,
        bitmap: bitmap.subarray(0, trimmedHeight * width * 4),
    };
};

const isBlankRasterBitmap = (bitmap, width) => {
    if (!Buffer.isBuffer(bitmap) || !Number.isSafeInteger(width) || width <= 0) return true;
    const height = bitmap.length / (width * 4);
    if (!Number.isSafeInteger(height) || height <= 0) return true;
    for (let index = 0; index < bitmap.length; index += 4) {
        const red = bitmap[index];
        const green = bitmap[index + 1];
        const blue = bitmap[index + 2];
        const alpha = bitmap[index + 3] / 255;
        const luminance = (red * 0.299 + green * 0.587 + blue * 0.114) * alpha + 255 * (1 - alpha);
        if (luminance < 245) return false;
    }
    return true;
};

module.exports = {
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
};

const normalizePrintMethod = (value) => value === "windows" ? "windows" : "direct";

const appendRawPrintFinish = (receiptBytes) => Buffer.concat([
    Buffer.from([0x1b, 0x40]),
    Buffer.isBuffer(receiptBytes) ? receiptBytes : Buffer.from(receiptBytes),
    Buffer.from([0x1b, 0x64, 0x03]),
    Buffer.from([0x1d, 0x56, 0x42, 0x00]),
]);

const isBlankRasterBitmap = (bitmap, width) => {
    if (!Buffer.isBuffer(bitmap) || !Number.isSafeInteger(width) || width <= 0) return true;
    const height = bitmap.length / (width * 4);
    if (!Number.isFinite(height) || height <= 0) return true;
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
    isBlankRasterBitmap,
    normalizePrintMethod,
};

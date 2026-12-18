export const createPrinterTestSheet = (paperWidth) => {
    const rollWidth = Number(paperWidth) === 58 ? 58 : 80;
    const printableWidth = rollWidth === 58 ? 48 : 72;
    const rulerMarks = Array.from({ length: 11 }, (_, index) => (
        `<span>${index * (printableWidth / 10)} mm</span>`
    )).join("");
    return `<!doctype html><html><head><meta charset="utf-8"><meta name="color-scheme" content="light"><style>
        * { box-sizing: border-box; color-scheme: light; }
        html { width: ${rollWidth}mm; margin: 0; padding: 0; background: #fff; }
        body { width: ${printableWidth}mm; margin: 0 auto; padding: 3mm; background: #fff; color: #000; font: 12px Arial, sans-serif; }
        .frame { border: 1px solid #000; padding: 2mm; }
        h1 { margin: 0 0 2mm; text-align: center; font-size: 16px; }
        .bar { height: 7mm; margin: 2mm 0; background: #000; }
        .gradient { height: 7mm; margin: 2mm 0; background: linear-gradient(to right, #fff, #000); border: 1px solid #000; }
        .logo { height: 25mm; margin: 2mm auto; text-align: center; }
        .logo img { max-width: 40mm; max-height: 25mm; object-fit: contain; }
        .small { font-size: 9px; } .medium { font-size: 14px; } .large { font-size: 20px; font-weight: 700; }
        .ruler { display: flex; justify-content: space-between; border-top: 1px solid #000; margin-top: 3mm; padding-top: 1mm; font-size: 7px; }
        .sample { display: flex; justify-content: space-between; border-bottom: 1px dashed #000; padding: 1mm 0; }
    </style></head><body><div class="frame">
        <h1>Tyep POS Printer Test</h1>
        <p>Solid black bar</p><div class="bar"></div>
        <p>Black-to-white gradient</p><div class="gradient"></div>
        <p>Logo</p><div class="logo"><img alt="Lassi Shop logo" src="Logo.png"></div>
        <p class="small">Small text: receipt details 1234567890</p>
        <p class="medium">Medium text: Grand Total Rs. 400</p>
        <p class="large">Large text: PRINT TEST</p>
        <div class="sample"><span>Item 1</span><span>Qty 2</span><span>Rs. 123.00</span></div>
        <div class="ruler">${rulerMarks}</div>
    </div></body></html>`;
};

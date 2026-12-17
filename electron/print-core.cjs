const { spawn } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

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

const rawSpoolerPowerShell = String.raw`
$ErrorActionPreference = "Stop"
$DataFile=[Environment]::GetEnvironmentVariable("TYEP_PRINT_DATA")
$PrinterName=[Environment]::GetEnvironmentVariable("TYEP_PRINTER_NAME")
Add-Type @"
using System;
using System.Runtime.InteropServices;
public static class TyepWinSpool {
  [StructLayout(LayoutKind.Sequential, CharSet=CharSet.Unicode)]
  public class DOC_INFO_1 {
    [MarshalAs(UnmanagedType.LPWStr)] public string pDocName;
    [MarshalAs(UnmanagedType.LPWStr)] public string pOutputFile;
    [MarshalAs(UnmanagedType.LPWStr)] public string pDatatype;
  }
  [DllImport("winspool.drv", SetLastError=true, CharSet=CharSet.Unicode)]
  public static extern bool OpenPrinter(string pPrinterName, out IntPtr phPrinter, IntPtr pDefaults);
  [DllImport("winspool.drv", SetLastError=true, CharSet=CharSet.Unicode)]
  public static extern bool StartDocPrinter(IntPtr hPrinter, int level, DOC_INFO_1 pDocInfo, out uint jobId);
  [DllImport("winspool.drv", SetLastError=true)]
  public static extern bool StartPagePrinter(IntPtr hPrinter);
  [DllImport("winspool.drv", SetLastError=true)]
  public static extern bool WritePrinter(IntPtr hPrinter, IntPtr pBytes, int count, out int written);
  [DllImport("winspool.drv", SetLastError=true)]
  public static extern bool EndPagePrinter(IntPtr hPrinter);
  [DllImport("winspool.drv", SetLastError=true)]
  public static extern bool EndDocPrinter(IntPtr hPrinter);
  [DllImport("winspool.drv", SetLastError=true)]
  public static extern bool ClosePrinter(IntPtr hPrinter);
  [DllImport("kernel32.dll")]
  public static extern uint GetLastError();
}
"@
$hPrinter=[IntPtr]::Zero
$jobId=0
$startedPage=$false
$startedDoc=$false
$pinned=$null
try {
  if (-not [TyepWinSpool]::OpenPrinter($PrinterName, [ref]$hPrinter, [IntPtr]::Zero)) {
    throw "OpenPrinter failed for '$PrinterName' (error $([TyepWinSpool]::GetLastError()))."
  }
  $doc=New-Object TyepWinSpool+DOC_INFO_1
  $doc.pDocName="Tyep POS"
  $doc.pOutputFile=$null
  $doc.pDatatype="RAW"
  if (-not [TyepWinSpool]::StartDocPrinter($hPrinter, 1, $doc, [ref]$jobId)) {
    throw "StartDocPrinter failed for '$PrinterName' (error $([TyepWinSpool]::GetLastError()))."
  }
  $startedDoc=$true
  if (-not [TyepWinSpool]::StartPagePrinter($hPrinter)) {
    throw "StartPagePrinter failed (error $([TyepWinSpool]::GetLastError()))."
  }
  $startedPage=$true
  $bytes=[System.IO.File]::ReadAllBytes($DataFile)
  if ($bytes.Length -eq 0) { throw "The print data is empty." }
  $pinned=[System.Runtime.InteropServices.GCHandle]::Alloc($bytes, [System.Runtime.InteropServices.GCHandleType]::Pinned)
  $written=0
  if (-not [TyepWinSpool]::WritePrinter($hPrinter, $pinned.AddrOfPinnedObject(), $bytes.Length, [ref]$written)) {
    throw "WritePrinter failed (error $([TyepWinSpool]::GetLastError()))."
  }
  if ($written -ne $bytes.Length) { throw "Printer accepted $written of $($bytes.Length) bytes." }
  if (-not [TyepWinSpool]::EndPagePrinter($hPrinter)) {
    throw "EndPagePrinter failed (error $([TyepWinSpool]::GetLastError()))."
  }
  $startedPage=$false
  if (-not [TyepWinSpool]::EndDocPrinter($hPrinter)) {
    throw "EndDocPrinter failed (error $([TyepWinSpool]::GetLastError()))."
  }
  $startedDoc=$false
  Write-Output "TYEP_RAW_PRINT_OK job=$jobId bytes=$written"
} finally {
  if ($pinned) { $pinned.Free() }
  if ($startedPage -and $hPrinter -ne [IntPtr]::Zero) { [TyepWinSpool]::EndPagePrinter($hPrinter) }
  if ($startedDoc -and $hPrinter -ne [IntPtr]::Zero) { [TyepWinSpool]::EndDocPrinter($hPrinter) }
  if ($hPrinter -ne [IntPtr]::Zero) { [TyepWinSpool]::ClosePrinter($hPrinter) }
}
`;

const sendRawToWindowsPrinter = (printerName, receiptBytes, { timeoutMs = 15000 } = {}) => new Promise((resolve, reject) => {
    if (process.platform !== "win32") {
        reject(new Error("Direct raw printing is available only on Windows."));
        return;
    }
    if (typeof printerName !== "string" || !printerName.trim()) {
        reject(new Error("No Windows printer name is saved. Choose it in Printer Settings."));
        return;
    }
    if (!Buffer.isBuffer(receiptBytes) || receiptBytes.length === 0) {
        reject(new Error("The print data is empty. The bill was not printed."));
        return;
    }

    const tempDirectory = fs.mkdtempSync(path.join(os.tmpdir(), "tyep-print-"));
    const dataFile = path.join(tempDirectory, "print.bin");
    fs.writeFileSync(dataFile, receiptBytes);
    const encodedScript = Buffer.from(rawSpoolerPowerShell, "utf16le").toString("base64");

    let settled = false;
    const child = spawn("powershell.exe", [
        "-NoProfile",
        "-NonInteractive",
        "-ExecutionPolicy",
        "Bypass",
        "-EncodedCommand",
        encodedScript,
    ], {
        windowsHide: true,
        stdio: ["ignore", "pipe", "pipe"],
        env: {
            ...process.env,
            TYEP_PRINT_DATA: dataFile,
            TYEP_PRINTER_NAME: printerName,
        },
    });

    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (chunk) => { stdout += chunk.toString(); });
    child.stderr.on("data", (chunk) => { stderr += chunk.toString(); });
    const cleanup = () => {
        try { fs.rmSync(tempDirectory, { recursive: true, force: true }); } catch {}
    };
    const timer = setTimeout(() => {
        if (settled) return;
        settled = true;
        child.kill();
        cleanup();
        reject(new Error(`The print job timed out after ${Math.round(timeoutMs / 1000)} seconds. The printer may be offline or busy.`));
    }, timeoutMs);

    child.on("error", (error) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        cleanup();
        reject(new Error(`Could not start the Windows print spooler: ${error.message}`));
    });
    child.on("close", (code) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        cleanup();
        if (code === 0 && stdout.includes("TYEP_RAW_PRINT_OK")) {
            resolve({ printer: printerName, method: "direct", bytes: receiptBytes.length });
            return;
        }
        const reason = (stderr || stdout).trim();
        reject(new Error(reason
            ? `Could not print directly to "${printerName}": ${reason}`
            : `Could not print directly to "${printerName}". Check that the printer exists and is online.`));
    });
});

module.exports = {
    appendRawPrintFinish,
    isBlankRasterBitmap,
    normalizePrintMethod,
    sendRawToWindowsPrinter,
};

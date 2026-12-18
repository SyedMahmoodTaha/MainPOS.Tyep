import net from "node:net";
import { describe, expect, it } from "vitest";
import { appendRawPrintFinish } from "../../electron/print-core.cjs";
import { recordGeneratedCases } from "../helpers/record-generated-cases.js";

describe("fake Ethernet printer pipeline", () => {
  it("records and decodes 3000 complete ESC/POS jobs", async () => {
    const jobs = 3000;
    const raster = Buffer.alloc(576 * 4);
    raster[0] = 255;
    raster[1] = 255;
    raster[2] = 255;
    raster[3] = 255;
    const rasterCommand = Buffer.from([0x1d, 0x76, 0x30, 0x00]);
    const job = appendRawPrintFinish(Buffer.concat([rasterCommand, raster]));
    const server = net.createServer();
    await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
    const address = server.address();
    const received = new Promise((resolve, reject) => {
      server.once("connection", (socket) => {
        const chunks = [];
        socket.on("data", (chunk) => chunks.push(chunk));
        socket.on("end", () => resolve(Buffer.concat(chunks)));
        socket.on("error", reject);
      });
    });

    await new Promise((resolve, reject) => {
      const socket = net.createConnection({ host: "127.0.0.1", port: address.port });
      socket.on("connect", () => {
        for (let index = 0; index < jobs; index += 1) socket.write(job);
        socket.end(resolve);
      });
      socket.on("error", reject);
    });

    const data = await received;
    expect(data.length).toBe(job.length * jobs);
    for (let offset = 0; offset < data.length; offset += job.length) {
      const printedJob = data.subarray(offset, offset + job.length);
      expect([...printedJob.subarray(0, 2)]).toEqual([0x1b, 0x40]);
      expect(printedJob.includes(rasterCommand)).toBe(true);
      expect([...printedJob.subarray(-4)]).toEqual([0x1d, 0x56, 0x42, 0x00]);
    }
    await new Promise((resolve) => server.close(resolve));
    recordGeneratedCases("C", "fake-printer-jobs", jobs);
  }, 30_000);
});

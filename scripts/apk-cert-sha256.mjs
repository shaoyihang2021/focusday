import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

const apk = readFileSync(process.argv[2]);
const eocd = apk.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
if (eocd < 0) throw new Error("找不到 APK 的 EOCD");
const cdOffset = apk.readUInt32LE(eocd + 16);
const magic = apk.subarray(cdOffset - 16, cdOffset).toString("latin1");
if (magic !== "APK Sig Block 42") throw new Error("找不到 APK Signing Block");
const blockSize = Number(apk.readBigUInt64LE(cdOffset - 24));
const blockStart = cdOffset - blockSize - 8;

function readLengthPrefixed(buffer, offset) {
  const length = buffer.readUInt32LE(offset);
  return [buffer.subarray(offset + 4, offset + 4 + length), offset + 4 + length];
}

const digests = new Set();
let offset = blockStart + 8;
while (offset < cdOffset - 24) {
  const pairSize = Number(apk.readBigUInt64LE(offset));
  const pairId = apk.readUInt32LE(offset + 8);
  const value = apk.subarray(offset + 12, offset + 8 + pairSize);
  offset += 8 + pairSize;
  if (pairId !== 0x7109871a && pairId !== 0xf05368c0) continue;

  const [signers] = readLengthPrefixed(value, 0);
  let signerOffset = 0;
  while (signerOffset < signers.length) {
    let signer;
    [signer, signerOffset] = readLengthPrefixed(signers, signerOffset);
    const [signedData] = readLengthPrefixed(signer, 0);
    const [, afterDigests] = readLengthPrefixed(signedData, 0);
    const [certificates] = readLengthPrefixed(signedData, afterDigests);
    let certificateOffset = 0;
    while (certificateOffset < certificates.length) {
      let certificate;
      [certificate, certificateOffset] = readLengthPrefixed(certificates, certificateOffset);
      digests.add(createHash("sha256").update(certificate).digest("hex"));
    }
  }
}

if (digests.size === 0) throw new Error("APK 中没有找到签名证书");
for (const digest of digests) console.log(digest);

import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";

// Pure-Node standard ZipCrypto (Traditional PKWARE Encryption) ZIP creator.
// Produces standard .zip files readable natively by Windows Explorer, 7-Zip, and unzip.

const CRC32_TABLE = new Uint32Array(256);
for (let i = 0; i < 256; i++) {
	let c = i;
	for (let k = 0; k < 8; k++) {
		c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
	}
	CRC32_TABLE[i] = c >>> 0;
}

function crc32(buf) {
	let crc = 0xffffffff;
	for (let i = 0; i < buf.length; i++) {
		crc = CRC32_TABLE[(crc ^ buf[i]) & 0xff] ^ (crc >>> 8);
	}
	return (crc ^ 0xffffffff) >>> 0;
}

function crc32Byte(crc, byte) {
	return (CRC32_TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8)) >>> 0;
}

function zipCryptoEncrypt(data, password, checkByte) {
	let k0 = 0x12345678;
	let k1 = 0x23456789;
	let k2 = 0x34567890;

	const updateKeys = (byte) => {
		k0 = crc32Byte(k0, byte);
		k1 = (k1 + (k0 & 0xff)) >>> 0;
		k1 = (Math.imul(k1, 134775813) + 1) >>> 0;
		k2 = crc32Byte(k2, k1 >>> 24);
	};

	const decryptByte = () => {
		const temp = (k2 | 2) >>> 0;
		return (Math.imul(temp, temp ^ 1) >>> 8) & 0xff;
	};

	const passBuf = Buffer.from(password, "utf8");
	for (let i = 0; i < passBuf.length; i++) {
		updateKeys(passBuf[i]);
	}

	const header = crypto.randomBytes(12);
	header[11] = checkByte & 0xff;

	const out = Buffer.alloc(12 + data.length);
	for (let i = 0; i < 12; i++) {
		const b = header[i];
		const enc = b ^ decryptByte();
		updateKeys(b);
		out[i] = enc;
	}
	for (let i = 0; i < data.length; i++) {
		const b = data[i];
		const enc = b ^ decryptByte();
		updateKeys(b);
		out[12 + i] = enc;
	}
	return out;
}

export function createEncryptedZip(entryName, rawBuffer, password) {
	const nameBuf = Buffer.from(entryName, "utf8");
	const crc = crc32(rawBuffer);
	const compressed = zlib.deflateRawSync(rawBuffer, { level: 6 });
	const checkByte = (crc >>> 24) & 0xff;
	const encrypted = zipCryptoEncrypt(compressed, password, checkByte);

	const now = new Date();
	const dosTime =
		((now.getHours() & 0x1f) << 11) |
		((now.getMinutes() & 0x3f) << 5) |
		((now.getSeconds() >> 1) & 0x1f);
	const dosDate =
		(((Math.max(now.getFullYear(), 1980) - 1980) & 0x7f) << 9) |
		(((now.getMonth() + 1) & 0x0f) << 5) |
		(now.getDate() & 0x1f);

	// Local File Header
	const lfh = Buffer.alloc(30);
	lfh.writeUInt32LE(0x04034b50, 0); // signature
	lfh.writeUInt16LE(20, 4); // version needed
	lfh.writeUInt16LE(0x0801, 6); // general purpose bit flag: encrypted (0x01) + UTF-8 (0x0800)
	lfh.writeUInt16LE(8, 8); // compression method: deflate
	lfh.writeUInt16LE(dosTime, 10);
	lfh.writeUInt16LE(dosDate, 12);
	lfh.writeUInt32LE(crc, 14);
	lfh.writeUInt32LE(encrypted.length, 18);
	lfh.writeUInt32LE(rawBuffer.length, 22);
	lfh.writeUInt16LE(nameBuf.length, 26);
	lfh.writeUInt16LE(0, 28); // extra field length

	// Central Directory Header
	const cdh = Buffer.alloc(46);
	cdh.writeUInt32LE(0x02014b50, 0); // signature
	cdh.writeUInt16LE(20, 4); // version made by
	cdh.writeUInt16LE(20, 6); // version needed
	cdh.writeUInt16LE(0x0801, 8); // flags
	cdh.writeUInt16LE(8, 10); // deflate
	cdh.writeUInt16LE(dosTime, 12);
	cdh.writeUInt16LE(dosDate, 14);
	cdh.writeUInt32LE(crc, 16);
	cdh.writeUInt32LE(encrypted.length, 20);
	cdh.writeUInt32LE(rawBuffer.length, 24);
	cdh.writeUInt16LE(nameBuf.length, 28);
	cdh.writeUInt16LE(0, 30); // extra length
	cdh.writeUInt16LE(0, 32); // comment length
	cdh.writeUInt16LE(0, 34); // disk start
	cdh.writeUInt16LE(0, 36); // internal attrs
	cdh.writeUInt32LE(0, 38); // external attrs
	cdh.writeUInt32LE(0, 42); // relative offset of local header

	const cdOffset = lfh.length + nameBuf.length + encrypted.length;
	const cdSize = cdh.length + nameBuf.length;

	// End of Central Directory Record
	const eocd = Buffer.alloc(22);
	eocd.writeUInt32LE(0x06054b50, 0);
	eocd.writeUInt16LE(0, 4);
	eocd.writeUInt16LE(0, 6);
	eocd.writeUInt16LE(1, 8);
	eocd.writeUInt16LE(1, 10);
	eocd.writeUInt32LE(cdSize, 12);
	eocd.writeUInt32LE(cdOffset, 16);
	eocd.writeUInt16LE(0, 20);

	return Buffer.concat([lfh, nameBuf, encrypted, cdh, nameBuf, eocd]);
}

export function encodePasswordBytes(password, key = 0x5a) {
	return Array.from(Buffer.from(password, "utf8")).map(
		(b, i) => b ^ ((key + i * 7) & 0xff),
	);
}

// CLI usage:
//   node scripts/easter-egg-tools.mjs pack <inputFile> <outputZip> <password>
//   node scripts/easter-egg-tools.mjs encode-pass <password>
const [, , cmd, ...args] = process.argv;
if (cmd === "pack") {
	const [inputPath, outputPath, password] = args;
	if (!inputPath || !outputPath || !password) {
		console.error(
			"Usage: node scripts/easter-egg-tools.mjs pack <inputFile> <outputZip> <password>",
		);
		process.exit(1);
	}
	const raw = fs.readFileSync(inputPath);
	const zipBuf = createEncryptedZip(path.basename(inputPath), raw, password);
	fs.mkdirSync(path.dirname(outputPath), { recursive: true });
	fs.writeFileSync(outputPath, zipBuf);
	console.log(`Packed ${inputPath} -> ${outputPath} (${zipBuf.length} bytes)`);
} else if (cmd === "encode-pass") {
	const [password] = args;
	if (!password) {
		console.error(
			"Usage: node scripts/easter-egg-tools.mjs encode-pass <password>",
		);
		process.exit(1);
	}
	console.log(JSON.stringify(encodePasswordBytes(password)));
}

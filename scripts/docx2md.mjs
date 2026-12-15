import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import mammoth from "mammoth";
import TurndownService from "turndown";
import * as turndownPluginGfm from "turndown-plugin-gfm";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");
const inboxDir = path.join(rootDir, "docx-inbox");
const doneDir = path.join(inboxDir, "done");
const postsDir = path.join(rootDir, "src", "content", "posts");

const MIME_TO_EXT = {
	"image/png": "png",
	"image/jpeg": "jpg",
	"image/jpg": "jpg",
	"image/gif": "gif",
	"image/webp": "webp",
	"image/svg+xml": "svg",
	"image/bmp": "bmp",
};

function toSlug(name) {
	return name
		.replace(/[\s\\/:*?"<>|]+/g, "-")
		.replace(/-+/g, "-")
		.replace(/^-|-$/g, "");
}

function getToday() {
	const now = new Date();
	const y = now.getFullYear();
	const m = String(now.getMonth() + 1).padStart(2, "0");
	const d = String(now.getDate()).padStart(2, "0");
	return `${y}-${m}-${d}`;
}

function normalizeHtmlTables(html) {
	return html.replace(/<table>([\s\S]*?)<\/table>/gi, (tableHtml, inner) => {
		if (/<thead[\s>]/i.test(inner) || /<th[\s>]/i.test(inner)) {
			return tableHtml;
		}
		const match = inner.match(/<tr[^>]*>([\s\S]*?)<\/tr>/i);
		if (!match) return tableHtml;
		const headerCells = match[1]
			.replace(/<td(\b[^>]*)>/gi, "<th$1>")
			.replace(/<\/td>/gi, "</th>")
			.replace(/<\/?p[^>]*>/gi, "");
		const rest = inner
			.slice(match.index + match[0].length)
			.replace(/<\/?tbody[^>]*>/gi, "")
			.replace(/<\/p>\s*<p[^>]*>/gi, "<br>")
			.replace(/<\/?p[^>]*>/gi, "");
		return `<table><thead><tr>${headerCells}</tr></thead><tbody>${rest}</tbody></table>`;
	});
}

function createTurndown() {
	const service = new TurndownService({
		headingStyle: "atx",
		codeBlockStyle: "fenced",
		bulletListMarker: "-",
	});
	const gfm = turndownPluginGfm.gfm || turndownPluginGfm.default?.gfm;
	if (gfm) {
		service.use(gfm);
	}
	return service;
}

async function convertFile(filePath, fileName) {
	const baseName = path.basename(fileName, path.extname(fileName));
	const slug = toSlug(baseName) || `post-${Date.now()}`;
	const targetDir = path.join(postsDir, slug);

	if (fs.existsSync(targetDir)) {
		console.log(`[跳过] 目标目录已存在，未覆盖: src/content/posts/${slug}`);
		return { status: "skipped", slug };
	}

	fs.mkdirSync(targetDir, { recursive: true });

	let imageCount = 0;
	try {
		const result = await mammoth.convertToHtml(
			{ path: filePath },
			{
				convertImage: mammoth.images.imgElement(async (image) => {
					imageCount += 1;
					const ext = MIME_TO_EXT[image.contentType] || "png";
					const imgName = `img-${imageCount}.${ext}`;
					const base64 = await image.read("base64");
					fs.writeFileSync(
						path.join(targetDir, imgName),
						Buffer.from(base64, "base64"),
					);
					return { src: `./${imgName}` };
				}),
			},
		);

		const turndown = createTurndown();
		const markdownBody = turndown.turndown(normalizeHtmlTables(result.value)).trim();
		const today = getToday();

		const frontmatter = [
			"---",
			`title: ${JSON.stringify(baseName)}`,
			`published: ${today}`,
			'description: ""',
			"tags: []",
			'category: ""',
			"draft: true",
			"---",
			"",
			"<!-- 请补全 description、tags、category 等字段，确认排版无误后将 draft 改为 false 即可发布 -->",
			"",
			"",
		].join("\n");

		fs.writeFileSync(
			path.join(targetDir, "index.md"),
			`${frontmatter}${markdownBody}\n`,
			"utf8",
		);

		fs.mkdirSync(doneDir, { recursive: true });
		fs.renameSync(filePath, path.join(doneDir, fileName));

		const imgNote = imageCount > 0 ? `（含 ${imageCount} 张图片）` : "";
		console.log(`[成功] ${fileName} -> src/content/posts/${slug}/index.md ${imgNote}`);
		return { status: "converted", slug, imageCount };
	} catch (err) {
		fs.rmSync(targetDir, { recursive: true, force: true });
		console.error(`[失败] ${fileName}: ${err.message}`);
		return { status: "failed", slug };
	}
}

async function main() {
	fs.mkdirSync(inboxDir, { recursive: true });

	const files = fs
		.readdirSync(inboxDir, { withFileTypes: true })
		.filter((entry) => entry.isFile() && entry.name.toLowerCase().endsWith(".docx") && !entry.name.startsWith("~$"))
		.map((entry) => entry.name);

	if (files.length === 0) {
		console.log("docx-inbox/ 中没有待转换的 .docx 文件。");
		return;
	}

	console.log(`发现 ${files.length} 个 .docx 文件，开始转换...`);
	let converted = 0;
	let skipped = 0;
	let failed = 0;

	for (const fileName of files) {
		const res = await convertFile(path.join(inboxDir, fileName), fileName);
		if (res.status === "converted") converted += 1;
		else if (res.status === "skipped") skipped += 1;
		else failed += 1;
	}

	console.log(`转换完成：成功 ${converted}，跳过 ${skipped}，失败 ${failed}。`);
}

main();

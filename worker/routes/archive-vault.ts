import { type Env, jsonResponse } from "../types";

const DEFAULT_ARCHIVE_FLAG = "flag{http_headers_304_basic_range_master}";
const ARCHIVE_ETAG = '"v1-archive"';
const VAULT_USER = "archivist";
const VAULT_PASS = "cnss_http_304";
// btoa("archivist:cnss_http_304") === "YXJjaGl2aXN0OmNuc3NfaHR0cF8zMDQ="
const EXPECTED_BASIC_TOKEN = "YXJjaGl2aXN0OmNuc3NfaHR0cF8zMDQ=";

function getArchiveFlag(env: Env): string {
	return (
		(env as Env & { CTF_ARCHIVE_FLAG?: string }).CTF_ARCHIVE_FLAG?.trim() ||
		DEFAULT_ARCHIVE_FLAG
	);
}

function getVaultSecretBytes(env: Env): Uint8Array {
	const flag = getArchiveFlag(env);
	const text = `[CNSS ARCHIVE VAULT]\nStatus: UNLOCKED\nFlag: ${flag}\n`;
	return new TextEncoder().encode(text);
}

export async function handleArchiveVault(
	request: Request,
	env: Env,
	action: string,
): Promise<Response> {
	// Flag 校验接口：POST /api/ctf/archive/verify
	if (request.method === "POST" && action === "/verify") {
		let body: { flag?: string } = {};
		try {
			body = (await request.json()) as { flag?: string };
		} catch {
			return jsonResponse({ ok: false, error: "请求体不是合法 JSON" }, 400);
		}
		const expected = getArchiveFlag(env);
		const submitted = (body.flag ?? "").trim();
		const correct = submitted === expected;
		return jsonResponse({
			ok: true,
			correct,
			message: correct
				? "恭喜通关《档案馆》！你已经掌握了 Link 发现、ETag/304 协商缓存、Basic 认证与 Range/206 分片传输！"
				: "Flag 不正确哦，记得完整复制 flag{...} 再试一次~",
		});
	}

	if (request.method !== "GET") {
		return jsonResponse({ ok: false, error: "Method Not Allowed" }, 405);
	}

	// 第 1 站：GET /api/ctf/archive 或 /api/ctf/archive/
	if (action === "" || action === "/") {
		return jsonResponse(
			{
				ok: true,
				stage: "lobby",
				title: "CNSS 数字化档案馆 · 公开大厅",
				message:
					"普通访客只能看到大厅公告。真正通往内部档案槽的路标，没有写在正文里，而是藏在 HTTP 响应头中。",
				publicRecords: [
					{ id: "ARC-001", name: "2026 档案馆开放时间表", access: "public" },
					{ id: "ARC-002", name: "HTTP 协议馆藏索引规范", access: "public" },
				],
			},
			200,
			{
				Link: '</api/ctf/archive/slot>; rel="child"; title="internal-slot"',
				"X-Archive-Hint":
					"Look at the Link response header to find the next endpoint.",
			},
		);
	}

	// 第 2 站：GET /api/ctf/archive/slot（真实 ETag + If-None-Match -> 304 Not Modified）
	if (action === "/slot") {
		const ifNoneMatch = (request.headers.get("if-none-match") ?? "").trim();

		if (ifNoneMatch === ARCHIVE_ETAG) {
			// 标准 HTTP 304 响应：无响应体，凭据藏在响应头中！
			return new Response(null, {
				status: 304,
				headers: {
					ETag: ARCHIVE_ETAG,
					"Cache-Control": "max-age=0, must-revalidate",
					"X-Archive-Credential": `${VAULT_USER}:${VAULT_PASS}`,
					Link: '</api/ctf/archive/vault>; rel="next"; title="secret-vault-basic-auth"',
					"X-Archive-Note":
						"304 Not Modified has no body, but headers carry the vault key!",
				},
			});
		}

		const forgotQuotes = ifNoneMatch === ARCHIVE_ETAG.replace(/"/g, "");
		return jsonResponse(
			{
				ok: true,
				stage: "slot",
				title: "内部档案槽 · 借阅记录",
				message: forgotQuotes
					? '你发送了 If-None-Match，但忘记保留 ETag 两侧的双引号了！标准 ETag 语法要求必须原样携带双引号（如 "v1-archive"）。'
					: "档案槽当前返回了 200 OK 和一个 ETag 版本标签。尝试在请求头中携带 If-None-Match 与之比对，触发 304 协商缓存分支吧！",
			},
			200,
			{
				ETag: ARCHIVE_ETAG,
				"Cache-Control": "max-age=0, must-revalidate",
				Link: '</api/ctf/archive/vault>; rel="next"; title="secret-vault"',
			},
		);
	}

	// 第 3 & 4 站：GET /api/ctf/archive/vault（真实 401 Basic Auth + 416/206 Range 分片）
	if (action === "/vault") {
		const auth = (request.headers.get("authorization") ?? "").trim();
		const expectedHeader = `Basic ${EXPECTED_BASIC_TOKEN}`;

		if (auth !== expectedHeader) {
			return jsonResponse(
				{
					ok: false,
					stage: "vault-locked",
					error: "401 Unauthorized: 需要 HTTP Basic 认证才能进入密室保险库。",
					hint: "请使用 304 响应头拿到的 用户名:密码 做 Base64 编码，放入请求头 Authorization: Basic <Base64>（工作台支持一键生成）。",
				},
				401,
				{
					"WWW-Authenticate": 'Basic realm="CNSS Archive Vault"',
				},
			);
		}

		const payload = getVaultSecretBytes(env);
		const total = payload.length;
		const rangeHeader = (request.headers.get("range") ?? "").trim();

		if (!rangeHeader) {
			return jsonResponse(
				{
					ok: false,
					stage: "vault-range-required",
					error:
						"416 Range Not Satisfiable: 保险库机密文件启用了分片保护，不允许整包直接拉取！",
					hint: `查看响应头 Content-Range 获知文件总字节数（${total} 字节），再携带请求头 Range: bytes=0-${total - 1} 进行范围读取！`,
				},
				416,
				{
					"Accept-Ranges": "bytes",
					"Content-Range": `bytes */${total}`,
				},
			);
		}

		const match = rangeHeader.match(/^bytes=(\d+)-(\d*)$/i);
		if (!match) {
			return jsonResponse(
				{
					ok: false,
					error: `Range 格式不正确，请使用类似 bytes=0-${total - 1} 的格式。`,
				},
				416,
				{
					"Accept-Ranges": "bytes",
					"Content-Range": `bytes */${total}`,
				},
			);
		}

		const start = Number.parseInt(match[1], 10);
		const rawEnd = match[2] ? Number.parseInt(match[2], 10) : total - 1;
		const end = Math.min(rawEnd, total - 1);

		if (start < 0 || start >= total || start > end) {
			return jsonResponse(
				{
					ok: false,
					error: `请求范围越界：文件总长度为 ${total} 字节（合法下标 0-${total - 1}）。`,
				},
				416,
				{
					"Accept-Ranges": "bytes",
					"Content-Range": `bytes */${total}`,
				},
			);
		}

		const slice = payload.slice(start, end + 1);
		return new Response(slice, {
			status: 206,
			headers: {
				"content-type": "text/plain; charset=utf-8",
				"cache-control": "no-store",
				"Accept-Ranges": "bytes",
				"Content-Range": `bytes ${start}-${end}/${total}`,
				"X-Archive-Unlocked": "true",
			},
		});
	}

	return jsonResponse(
		{
			ok: false,
			error: "Archive endpoint not found",
			path: `/api/ctf/archive${action}`,
		},
		404,
	);
}

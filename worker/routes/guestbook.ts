import { isAdminAuthorized } from "../auth";
import { type Env, jsonResponse } from "../types";

const MAX_AUTHOR_LEN = 20;
const MAX_CONTENT_LEN = 120;
const MAX_LIST_LIMIT = 100;

interface GuestbookRow {
	id: number;
	author: string;
	content: string;
	created_at: string;
}

let tableEnsured = false;

async function ensureGuestbookTable(db: D1Database): Promise<void> {
	if (tableEnsured) return;
	await db
		.prepare(
			`CREATE TABLE IF NOT EXISTS guestbook_messages (
				id INTEGER PRIMARY KEY AUTOINCREMENT,
				author TEXT NOT NULL,
				content TEXT NOT NULL,
				created_at TEXT NOT NULL
			)`,
		)
		.run();
	tableEnsured = true;
}

function charCount(text: string): number {
	return Array.from(text).length;
}

/**
 * 留言板路由模块（挂载在 /api/guestbook 与 /api/guestbook/*）
 * - GET    /api/guestbook      获取留言列表（最新在前）
 * - POST   /api/guestbook      发布留言（需署名，正文 <= 120 字）
 * - DELETE /api/guestbook/:id  删除指定留言（需管理员鉴权）
 */
export async function handleGuestbookRoutes(
	request: Request,
	env: Env,
	subPath: string,
): Promise<Response> {
	if (!env.DB) {
		return jsonResponse(
			{
				ok: false,
				error: "Database not configured",
				message:
					"留言板数据库尚未绑定，请在 Cloudflare 控制台创建 D1 数据库并绑定为 DB。",
			},
			503,
		);
	}

	await ensureGuestbookTable(env.DB);

	// GET /api/guestbook
	if (request.method === "GET" && (subPath === "" || subPath === "/")) {
		const { results } = await env.DB.prepare(
			"SELECT id, author, content, created_at FROM guestbook_messages ORDER BY id DESC LIMIT ?",
		)
			.bind(MAX_LIST_LIMIT)
			.all<GuestbookRow>();

		return jsonResponse({
			ok: true,
			messages: results ?? [],
		});
	}

	// POST /api/guestbook
	if (request.method === "POST" && (subPath === "" || subPath === "/")) {
		let body: { author?: unknown; content?: unknown };
		try {
			body = (await request.json()) as { author?: unknown; content?: unknown };
		} catch {
			return jsonResponse({ ok: false, error: "请求体不是合法的 JSON" }, 400);
		}

		const author = typeof body.author === "string" ? body.author.trim() : "";
		const content =
			typeof body.content === "string" ? body.content.trim() : "";

		if (!author) {
			return jsonResponse({ ok: false, error: "请填写署名" }, 400);
		}
		if (charCount(author) > MAX_AUTHOR_LEN) {
			return jsonResponse(
				{ ok: false, error: `署名不能超过 ${MAX_AUTHOR_LEN} 字` },
				400,
			);
		}
		if (!content) {
			return jsonResponse({ ok: false, error: "请填写留言内容" }, 400);
		}
		if (charCount(content) > MAX_CONTENT_LEN) {
			return jsonResponse(
				{ ok: false, error: `留言内容不能超过 ${MAX_CONTENT_LEN} 字` },
				400,
			);
		}

		const createdAt = new Date().toISOString();
		const result = await env.DB.prepare(
			"INSERT INTO guestbook_messages (author, content, created_at) VALUES (?, ?, ?)",
		)
			.bind(author, content, createdAt)
			.run();

		const id = Number(result.meta.last_row_id);
		return jsonResponse(
			{
				ok: true,
				message: {
					id,
					author,
					content,
					created_at: createdAt,
				},
			},
			201,
		);
	}

	// DELETE /api/guestbook/:id
	if (request.method === "DELETE") {
		if (!isAdminAuthorized(request, env)) {
			return jsonResponse(
				{ ok: false, error: "无删除权限，请先验证管理员密钥" },
				401,
			);
		}

		const match = subPath.match(/^\/(\d+)$/);
		if (!match) {
			return jsonResponse({ ok: false, error: "无效的留言 ID" }, 400);
		}
		const id = Number(match[1]);

		const result = await env.DB.prepare(
			"DELETE FROM guestbook_messages WHERE id = ?",
		)
			.bind(id)
			.run();

		if ((result.meta.changes ?? 0) === 0) {
			return jsonResponse({ ok: false, error: "留言不存在或已被删除" }, 404);
		}

		return jsonResponse({ ok: true, deletedId: id });
	}

	return jsonResponse(
		{
			ok: false,
			error: "Method or route not allowed",
			path: `/api/guestbook${subPath}`,
		},
		405,
	);
}

export interface Env {
	/** Cloudflare Workers Static Assets 静态资源绑定（对应 ./dist） */
	ASSETS: Fetcher;

	/** Cloudflare D1 数据库绑定（用于留言板等持久化功能） */
	DB?: D1Database;

	/**
	 * 以下为敏感配置（Secrets）：
	 * - 本地开发写在 .dev.vars（已加入 .gitignore，绝不提交到 Git）
	 * - 线上在 Cloudflare 控制台 Workers -> 设置 -> 变量和机密 中配置
	 */
	ADMIN_TOKEN?: string;
	CTF_FLAG?: string;

	/** 后续需要键值存储时可在 wrangler.jsonc 中添加绑定并在此启用 */
	// KV?: KVNamespace;
}

export function jsonResponse(
	data: unknown,
	status = 200,
	extraHeaders?: Record<string, string>,
): Response {
	return new Response(JSON.stringify(data, null, 2), {
		status,
		headers: {
			"content-type": "application/json; charset=utf-8",
			"cache-control": "no-store",
			...extraHeaders,
		},
	});
}

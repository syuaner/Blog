export interface Env {
	/** Cloudflare Workers Static Assets 静态资源绑定（对应 ./dist） */
	ASSETS: Fetcher;

	/**
	 * 以下为敏感配置（Secrets）：
	 * - 本地开发写在 .dev.vars（已加入 .gitignore，绝不提交到 Git）
	 * - 线上在 Cloudflare 控制台 Workers -> 设置 -> 变量和机密 中配置
	 */
	ADMIN_TOKEN?: string;
	CTF_FLAG?: string;

	/**
	 * 后续需要持久化存储（如排行榜、动态开关、友链审批）时，
	 * 在 wrangler.jsonc 中解除对应绑定注释并在此启用：
	 */
	// DB?: D1Database;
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

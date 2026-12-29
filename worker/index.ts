import { handleAdminRoutes } from "./routes/admin";
import { handleCtfRoutes } from "./routes/ctf";
import { handleGuestbookRoutes } from "./routes/guestbook";
import { type Env, jsonResponse } from "./types";

export default {
	async fetch(request: Request, env: Env): Promise<Response> {
		const url = new URL(request.url);
		const { pathname } = url;

		if (pathname.startsWith("/api/")) {
			// 统一处理基础健康检查
			if (request.method === "GET" && pathname === "/api/health") {
				return jsonResponse({
					ok: true,
					service: "fucalos-blog-worker",
					timestamp: new Date().toISOString(),
				});
			}

			// 留言板模块
			if (
				pathname === "/api/guestbook" ||
				pathname.startsWith("/api/guestbook/")
			) {
				const subPath = pathname.slice("/api/guestbook".length);
				return handleGuestbookRoutes(request, env, subPath);
			}

			// CTF 与彩蛋模块
			if (pathname === "/api/ctf" || pathname.startsWith("/api/ctf/")) {
				const subPath = pathname.slice("/api/ctf".length);
				return handleCtfRoutes(request, env, subPath);
			}

			// 网站管理后台模块（内置鉴权）
			if (pathname === "/api/admin" || pathname.startsWith("/api/admin/")) {
				const subPath = pathname.slice("/api/admin".length);
				return handleAdminRoutes(request, env, subPath);
			}

			return jsonResponse(
				{
					ok: false,
					error: "API route not found",
					path: pathname,
				},
				404,
			);
		}

		// 非 /api/* 请求直接交回静态博客资产
		return env.ASSETS.fetch(request);
	},
} satisfies ExportedHandler<Env>;

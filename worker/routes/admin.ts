import { type Env, jsonResponse } from "../types";

/**
 * 管理员鉴权检查：
 * 1. 若前面配置了 Cloudflare Zero Trust Access，存在 Cf-Access-Authenticated-User-Email 头即放行；
 * 2. 否则校验请求头 Authorization: Bearer <ADMIN_TOKEN>（与环境变量 ADMIN_TOKEN 常量时间比对）。
 * 3. 若两者都未配置，默认拒绝所有请求，防止空密钥裸奔。
 */
function isAuthorized(request: Request, env: Env): boolean {
	const cfAccessEmail = request.headers.get("Cf-Access-Authenticated-User-Email");
	if (cfAccessEmail && cfAccessEmail.trim().length > 0) {
		return true;
	}

	const expected = env.ADMIN_TOKEN?.trim();
	if (!expected) {
		return false;
	}

	const authHeader = request.headers.get("Authorization") ?? "";
	if (!authHeader.startsWith("Bearer ")) {
		return false;
	}

	const provided = authHeader.slice(7).trim();
	if (provided.length !== expected.length) {
		return false;
	}

	// 简单常量时间比较，避免时序侧信道
	let diff = 0;
	for (let i = 0; i < expected.length; i++) {
		diff |= provided.charCodeAt(i) ^ expected.charCodeAt(i);
	}
	return diff === 0;
}

/**
 * 网站管理后台路由模块（挂载在 /api/admin/*）
 * 后续可在此扩展：
 * - 动态开关彩蛋 / 配置项（配合 KV / D1）
 * - 友链审核 / 访客与解谜统计
 * - 通过 GitHub API 发布或编辑文章
 */
export async function handleAdminRoutes(
	request: Request,
	env: Env,
	subPath: string,
): Promise<Response> {
	if (!isAuthorized(request, env)) {
		return jsonResponse(
			{
				ok: false,
				error: "Unauthorized",
				hint: "Provide valid Bearer token or protect /api/admin/* via Cloudflare Access.",
			},
			401,
		);
	}

	if (request.method === "GET" && (subPath === "" || subPath === "/status")) {
		return jsonResponse({
			ok: true,
			module: "admin",
			hasCtfFlag: Boolean(env.CTF_FLAG),
			timestamp: new Date().toISOString(),
		});
	}

	return jsonResponse(
		{
			ok: false,
			error: "Not Found",
			path: `/api/admin${subPath}`,
		},
		404,
	);
}

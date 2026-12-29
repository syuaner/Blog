import type { Env } from "./types";

/**
 * 管理员鉴权检查：
 * 1. 若前面配置了 Cloudflare Zero Trust Access，存在 Cf-Access-Authenticated-User-Email 头即放行；
 * 2. 否则校验请求头 Authorization: Bearer <ADMIN_TOKEN>（与环境变量 ADMIN_TOKEN 常量时间比对）。
 * 3. 若两者都未配置，默认拒绝所有请求，防止空密钥裸奔。
 */
export function isAdminAuthorized(request: Request, env: Env): boolean {
	const cfAccessEmail = request.headers.get(
		"Cf-Access-Authenticated-User-Email",
	);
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

	let diff = 0;
	for (let i = 0; i < expected.length; i++) {
		diff |= provided.charCodeAt(i) ^ expected.charCodeAt(i);
	}
	return diff === 0;
}

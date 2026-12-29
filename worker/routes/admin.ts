import { isAdminAuthorized } from "../auth";
import { type Env, jsonResponse } from "../types";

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
	if (!isAdminAuthorized(request, env)) {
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
			hasDb: Boolean(env.DB),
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

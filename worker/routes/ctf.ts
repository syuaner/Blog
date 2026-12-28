import { type Env, jsonResponse } from "../types";

/**
 * CTF / 彩蛋路由模块（挂载在 /api/ctf/*）
 * 后续可在此扩展：
 * - /api/ctf/calc  模拟 Jinja2 SSTI（八进制转义 + 虚拟对象树）
 * - /api/ctf/hint  自定义 HTTP 响应头 / 304 彩蛋
 * - /api/ctf/verify Flag 校验与排行榜记录
 */
export async function handleCtfRoutes(
	request: Request,
	_env: Env,
	subPath: string,
): Promise<Response> {
	if (request.method === "GET" && (subPath === "" || subPath === "/ping")) {
		return jsonResponse(
			{
				ok: true,
				module: "ctf",
				message: "CTF egg engine is ready.",
			},
			200,
			{
				"X-Fucalos-Egg": "stay-curious",
			},
		);
	}

	return jsonResponse(
		{
			ok: false,
			error: "Not Found",
			path: `/api/ctf${subPath}`,
		},
		404,
	);
}

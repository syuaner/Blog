import { type Env, jsonResponse } from "../types";
import { handleArchiveVault } from "./archive-vault";
import { handleCrazyThursday } from "./crazy-thursday";
import { handleMagicCalculator } from "./magic-calculator";

/**
 * CTF / 彩蛋路由模块（挂载在 /api/ctf/*）
 */
export async function handleCtfRoutes(
	request: Request,
	env: Env,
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

	if (
		subPath === "/crazy-thursday" ||
		subPath.startsWith("/crazy-thursday/")
	) {
		const action = subPath.slice("/crazy-thursday".length);
		return handleCrazyThursday(request, env, action);
	}

	if (subPath === "/archive" || subPath.startsWith("/archive/")) {
		const action = subPath.slice("/archive".length);
		return handleArchiveVault(request, env, action);
	}

	if (subPath === "/calc" || subPath.startsWith("/calc/")) {
		const action = subPath.slice("/calc".length);
		return handleMagicCalculator(request, env, action);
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

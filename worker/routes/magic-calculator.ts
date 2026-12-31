import { type Env, jsonResponse } from "../types";

const DEFAULT_CALC_FLAG = "flag{jinja2_octal_escape_magic_calc}";

function getCalcFlag(env: Env): string {
	return (
		(env as Env & { CTF_CALC_FLAG?: string }).CTF_CALC_FLAG?.trim() ||
		DEFAULT_CALC_FLAG
	);
}

/**
 * 安全的纯递归下降算术求值器（绝不使用 eval / Function）
 * 支持：数字、+ - * /、括号、一元正负号
 */
function safeEvalMath(expr: string): number {
	const cleaned = expr.replace(/\s+/g, "");
	if (!cleaned || !/^[0-9+\-*/().]+$/.test(cleaned)) {
		throw new Error("算术表达式包含非法字符");
	}

	let pos = 0;

	function parseExpr(): number {
		let left = parseTerm();
		while (pos < cleaned.length && (cleaned[pos] === "+" || cleaned[pos] === "-")) {
			const op = cleaned[pos++];
			const right = parseTerm();
			left = op === "+" ? left + right : left - right;
		}
		return left;
	}

	function parseTerm(): number {
		let left = parseFactor();
		while (pos < cleaned.length && (cleaned[pos] === "*" || cleaned[pos] === "/")) {
			const op = cleaned[pos++];
			const right = parseFactor();
			if (op === "/") {
				if (right === 0) throw new Error("除数不能为 0");
				left = left / right;
			} else {
				left = left * right;
			}
		}
		return left;
	}

	function parseFactor(): number {
		if (cleaned[pos] === "+") {
			pos++;
			return parseFactor();
		}
		if (cleaned[pos] === "-") {
			pos++;
			return -parseFactor();
		}
		if (cleaned[pos] === "(") {
			pos++;
			const val = parseExpr();
			if (cleaned[pos] !== ")") throw new Error("括号未闭合");
			pos++;
			return val;
		}
		const start = pos;
		while (pos < cleaned.length && /[0-9.]/.test(cleaned[pos])) {
			pos++;
		}
		if (start === pos) throw new Error("语法错误：缺少数字");
		const num = Number(cleaned.slice(start, pos));
		if (!Number.isFinite(num)) throw new Error("无效数字");
		return num;
	}

	const result = parseExpr();
	if (pos !== cleaned.length) {
		throw new Error("语法错误：存在多余字符");
	}
	return Number(result.toFixed(8));
}

/**
 * 模拟 Jinja2 字符串词法分析器的八进制转义解码（例如 \146 -> 'f'）
 */
function decodeOctalEscapes(raw: string): string {
	return raw.replace(/\\([0-7]{1,3})/g, (_, oct: string) => {
		const code = Number.parseInt(oct, 8);
		return code >= 0 && code <= 255 ? String.fromCharCode(code) : _;
	});
}

/**
 * 提取单引号或双引号字符串字面量，并解码其中的八进制转义
 */
function parseQuotedString(token: string): string | null {
	const t = token.trim();
	if (
		t.length >= 2 &&
		((t.startsWith("'") && t.endsWith("'")) ||
			(t.startsWith('"') && t.endsWith('"')))
	) {
		return decodeOctalEscapes(t.slice(1, -1));
	}
	return null;
}

export async function handleMagicCalculator(
	request: Request,
	env: Env,
	action: string,
): Promise<Response> {
	// Flag 校验接口：POST /api/ctf/calc/verify
	if (request.method === "POST" && action === "/verify") {
		let body: { flag?: string } = {};
		try {
			body = (await request.json()) as { flag?: string };
		} catch {
			return jsonResponse({ ok: false, error: "请求体不是合法 JSON" }, 400);
		}
		const expected = getCalcFlag(env);
		const submitted = (body.flag ?? "").trim();
		const correct = submitted === expected;
		return jsonResponse({
			ok: true,
			correct,
			message: correct
				? "恭喜通关《Magic Calculator》！你已经掌握了模板注入探测、下标替代点号与八进制转义绕过字符白名单！"
				: "Flag 不正确哦，记得完整复制 flag{...} 再试一次~",
		});
	}

	if (request.method !== "POST" && request.method !== "GET") {
		return jsonResponse({ ok: false, error: "Method Not Allowed" }, 405);
	}

	let rawExpr = "";
	if (request.method === "POST") {
		try {
			const body = (await request.json()) as { expr?: string };
			rawExpr = String(body.expr ?? "").slice(0, 260);
		} catch {
			return jsonResponse({ ok: false, error: "请求体不是合法 JSON" }, 400);
		}
	} else {
		const url = new URL(request.url);
		rawExpr = (url.searchParams.get("expr") ?? "").slice(0, 260);
	}

	const trimmed = rawExpr.trim();
	if (!trimmed) {
		return jsonResponse({
			ok: false,
			error: "请输入算式或魔法表达式~",
		});
	}

	// 检测是否包含 Jinja2 模板语法 {{ ... }}
	const tplMatch = trimmed.match(/^\{\{([\s\S]+)\}\}$/);

	// 1. 普通计算器模式（不含 {{ ... }}）
	if (!tplMatch) {
		try {
			const val = safeEvalMath(trimmed);
			return jsonResponse({
				ok: true,
				mode: "math",
				output: String(val),
				debug: {
					rawInput: trimmed,
					detectedTemplate: false,
					blockedChars: [],
					decodedExpr: trimmed,
				},
			});
		} catch (err) {
			return jsonResponse({
				ok: false,
				mode: "math",
				error: `计算失败：${err instanceof Error ? err.message : "表达式不合法"}`,
				hint: "普通模式仅支持数字与 + - * / ( )；如果你想探测模板注入（SSTI），试试用 {{ 7*7 }} 包裹表达式！",
				debug: {
					rawInput: trimmed,
					detectedTemplate: false,
					blockedChars: [],
					decodedExpr: trimmed,
				},
			});
		}
	}

	// 2. 模板引擎模式（模拟 Flask / Jinja2 SSTI + 字符白名单结界）
	const inner = tplMatch[1].trim();

	// 魔法结界：禁止直接出现英文字母 a-zA-Z 和点号 .
	const forbiddenMatches = inner.match(/[a-zA-Z.]/g);
	if (forbiddenMatches && forbiddenMatches.length > 0) {
		const uniqueForbidden = Array.from(new Set(forbiddenMatches));
		return jsonResponse({
			ok: false,
			mode: "ssti",
			wafBlocked: true,
			error: `魔法结界拦截：模板表达式内禁止直接出现英文字母或点号 '.'！（拦截字符：${uniqueForbidden.join(", ")}）`,
			hint: "点号 '.' 可以用中括号 ['...'] 替代；英文字母可以在引号内用八进制转义还原，例如 '\\146\\154\\141\\147' 代表 'flag'！",
			debug: {
				rawInput: trimmed,
				detectedTemplate: true,
				blockedChars: uniqueForbidden,
				decodedExpr: null,
			},
		});
	}

	// 只允许白名单字符：0-9 + - * / \ ( ) [ ] _ ' " 空格
	const invalidChars = inner.match(/[^0-9+\-*/\\()[\]_' "\t]/g);
	if (invalidChars && invalidChars.length > 0) {
		return jsonResponse({
			ok: false,
			mode: "ssti",
			wafBlocked: true,
			error: `魔法结界拦截：存在不允许的特殊符号（${Array.from(new Set(invalidChars)).join(", ")}）`,
			debug: {
				rawInput: trimmed,
				detectedTemplate: true,
				blockedChars: Array.from(new Set(invalidChars)),
				decodedExpr: null,
			},
		});
	}

	// 模拟 Jinja2 词法阶段：还原字符串中的八进制转义
	const decodedInner = decodeOctalEscapes(inner);
	const debug = {
		rawInput: trimmed,
		detectedTemplate: true,
		blockedChars: [],
		decodedExpr: `{{ ${decodedInner} }}`,
	};

	// 2-A. 纯数学模板探测，例如 {{ 7*7 }}
	if (/^[0-9+\-*/()\s]+$/.test(inner)) {
		try {
			const val = safeEvalMath(inner);
			return jsonResponse({
				ok: true,
				mode: "ssti",
				output: String(val),
				note: "✨ 模板表达式 {{ ... }} 成功执行！你已经确认这里存在服务端模板注入（SSTI）。试试访问魔法上下文对象 _ 或探测它的 keys！",
				debug,
			});
		} catch (err) {
			return jsonResponse({
				ok: false,
				mode: "ssti",
				error: `模板算术错误：${err instanceof Error ? err.message : "语法错误"}`,
				debug,
			});
		}
	}

	// 2-B. 直接输出字符串字面量，例如 {{ '\146\154\141\147' }}
	const directStr = parseQuotedString(inner);
	if (directStr !== null) {
		return jsonResponse({
			ok: true,
			mode: "ssti",
			output: directStr,
			note: `八进制转义成功还原出了字符串 "${directStr}"！现在试着把它作为下标传给魔法上下文对象 _，例如 _['...']！`,
			debug,
		});
	}

	// 2-C. 直接查看 _ 对象本身：{{ _ }}
	if (inner === "_") {
		return jsonResponse({
			ok: true,
			mode: "ssti",
			output: "<MagicContext object (use _['keys'] to inspect attributes)>",
			note: "发现了内置魔法上下文对象 _ ！但字母和点号被结界禁用了，试试用中括号 + 八进制转义访问 _['keys'] 看看里面藏了什么~",
			debug,
		});
	}

	// 2-D. 下标属性访问：_['...'] 或 ''['...']
	const bracketMatch = inner.match(/^(_|''|""|\(''\)|\(""\))\[(.+)\]$/);
	if (bracketMatch) {
		const targetObj = bracketMatch[1];
		const keyStr = parseQuotedString(bracketMatch[2]);

		if (keyStr === null) {
			return jsonResponse({
				ok: false,
				mode: "ssti",
				error: "下标内需要传入带引号的字符串（如 _['\\153\\145\\171\\163']）。",
				debug,
			});
		}

		// 兼容原题老手探测 ''['__class__']
		if (targetObj !== "_") {
			if (keyStr === "__class__") {
				return jsonResponse({
					ok: true,
					mode: "ssti",
					output: "<class 'str'>",
					note: "老手认证！''['__class__'] 成功触发下标回退 getattr！为了安全，本沙箱把秘密放在了全局变量 _ 里，试试 _['keys'] 或 _['flag'] 吧~",
					debug,
				});
			}
			return jsonResponse({
				ok: true,
				mode: "ssti",
				output: `<str.${keyStr} (sandboxed)>`,
				note: "提示：本沙箱的秘密存放在全局变量 _ 中，试试 _['keys']！",
				debug,
			});
		}

		// 访问 _[keyStr]
		const normalizedKey = keyStr.trim().toLowerCase();
		if (normalizedKey === "keys" || normalizedKey === "__dict__" || normalizedKey === "dir") {
			return jsonResponse({
				ok: true,
				mode: "ssti",
				output: '["author", "hint", "flag"]',
				note: "🎉 成功列出魔法上下文 _ 的全部键名！接下来用同样的方法，把 flag 转成八进制读取 _['flag'] 吧！",
				debug,
			});
		}
		if (normalizedKey === "author") {
			return jsonResponse({
				ok: true,
				mode: "ssti",
				output: "UESTC CNSS-moder (adapted by Fucalos)",
				debug,
			});
		}
		if (normalizedKey === "hint") {
			return jsonResponse({
				ok: true,
				mode: "ssti",
				output: "Flag 就藏在 _['flag'] 里，记得把 flag 四个字母转成八进制转义哦！",
				debug,
			});
		}
		if (normalizedKey === "flag" || normalizedKey === "config") {
			return jsonResponse({
				ok: true,
				mode: "ssti",
				output: getCalcFlag(env),
				note: "🎊 恭喜成功绕过无字母结界，读出了藏在模板沙箱里的 Flag！快复制到下方提交验证吧！",
				debug,
			});
		}

		return jsonResponse({
			ok: true,
			mode: "ssti",
			output: `Undefined (属性 '${keyStr}' 不存在)`,
			note: "提示：可以先把 'keys' 转成八进制，访问 _['keys'] 查看有哪些可用属性。",
			debug,
		});
	}

	return jsonResponse({
		ok: false,
		mode: "ssti",
		error: `模板引擎无法解析表达式：{{ ${decodedInner} }}`,
		hint: "支持格式：{{ 7*7 }}、{{ _ }}、{{ _['\\153\\145\\171\\163'] }}、{{ _['\\146\\154\\141\\147'] }}。",
		debug,
	});
}

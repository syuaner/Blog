import { type Env, jsonResponse } from "../types";

interface MenuRow {
	col1: string | number;
	col2: string | number;
	col3: string | number;
	col4: string | number;
}

const MENU_ITEMS: MenuRow[] = [
	{ col1: 1, col2: "黄金脆皮鸡", col3: 29, col4: 99 },
	{ col1: 2, col2: "香辣鸡翅 4 块", col3: 19, col4: 88 },
	{ col1: 3, col2: "劲爆鸡米花", col3: 15, col4: 66 },
	{ col1: 4, col2: "葡式蛋挞 6 只", col3: 29, col4: 50 },
	{ col1: 5, col2: "疯狂星期四全家桶", col3: 50, col4: 4 },
];

const DEFAULT_FLAG = "flag{v_me_50_crazy_thursday_waf_bypass}";
const WAF_KEYWORDS = ["union", "select", "from", "where"];

/**
 * 模拟 PHP 单趟不区分大小写删除型 WAF（str_ireplace）
 * 例如：ununionion -> union，sselectelect -> select
 */
function applySinglePassWaf(raw: string): {
	filtered: string;
	removed: string[];
} {
	let filtered = raw;
	const removed: string[] = [];

	for (const kw of WAF_KEYWORDS) {
		const re = new RegExp(kw, "gi");
		if (re.test(filtered)) {
			removed.push(kw);
			filtered = filtered.replace(re, "");
		}
	}

	return { filtered, removed };
}

function getSecretRows(env: Env): MenuRow[] {
	const flag = env.CTF_FLAG?.trim() || DEFAULT_FLAG;
	return [
		{
			col1: 1,
			col2: flag,
			col3: 50,
			col4: 1,
		},
	];
}

function splitSqlColumns(exprList: string): string[] {
	const cols: string[] = [];
	let cur = "";
	let quote: "'" | '"' | null = null;
	let depth = 0;

	for (let i = 0; i < exprList.length; i++) {
		const ch = exprList[i];
		if (quote) {
			cur += ch;
			if (ch === quote) quote = null;
			continue;
		}
		if (ch === "'" || ch === '"') {
			quote = ch;
			cur += ch;
			continue;
		}
		if (ch === "(") depth++;
		if (ch === ")") depth = Math.max(0, depth - 1);
		if (ch === "," && depth === 0) {
			cols.push(cur.trim());
			cur = "";
			continue;
		}
		cur += ch;
	}
	if (cur.trim().length > 0) cols.push(cur.trim());
	return cols;
}

function evalLiteral(token: string): string | number {
	const trimmed = token.trim();
	if (/^0x[0-9a-f]+$/i.test(trimmed)) {
		const hex = trimmed.slice(2);
		if (hex.length % 2 === 0 && hex.length > 0) {
			let decoded = "";
			for (let i = 0; i < hex.length; i += 2) {
				decoded += String.fromCharCode(Number.parseInt(hex.slice(i, i + 2), 16));
			}
			return decoded;
		}
		return Number.parseInt(hex, 16);
	}
	if (
		(trimmed.startsWith("'") && trimmed.endsWith("'")) ||
		(trimmed.startsWith('"') && trimmed.endsWith('"'))
	) {
		return trimmed.slice(1, -1);
	}
	if (/^-?\d+(\.\d+)?$/.test(trimmed)) {
		return Number(trimmed);
	}
	if (/^database\(\)$/i.test(trimmed)) {
		return "kfc_thursday";
	}
	if (/^version\(\)$/i.test(trimmed)) {
		return "8.0.36-cnss-sandbox";
	}
	if (/^user\(\)$/i.test(trimmed)) {
		return "kfc_guest@localhost";
	}
	return trimmed;
}

export async function handleCrazyThursday(
	request: Request,
	env: Env,
	action: string,
): Promise<Response> {
	// Flag 校验接口：POST /api/ctf/crazy-thursday/verify
	if (request.method === "POST" && action === "/verify") {
		let body: { flag?: string } = {};
		try {
			body = (await request.json()) as { flag?: string };
		} catch {
			return jsonResponse({ ok: false, error: "请求体不是合法 JSON" }, 400);
		}
		const expected = env.CTF_FLAG?.trim() || DEFAULT_FLAG;
		const submitted = (body.flag ?? "").trim();
		const correct = submitted === expected;
		return jsonResponse({
			ok: true,
			correct,
			message: correct
				? "恭喜通关《疯狂星期四 PLAN》！你已经掌握了单趟删除型 WAF 的双写绕过与 UNION 注入！"
				: "Flag 不正确哦，记得完整复制 flag{...} 再试一次~",
		});
	}

	// 菜品查询接口：GET /api/ctf/crazy-thursday?q=...
	if (request.method !== "GET") {
		return jsonResponse({ ok: false, error: "Method Not Allowed" }, 405);
	}

	const url = new URL(request.url);
	const rawQuery = (url.searchParams.get("q") ?? "").slice(0, 260);

	// 1. 黑名单拦截 information_schema（复刻原题）
	if (/information/i.test(rawQuery)) {
		return jsonResponse({
			ok: false,
			wafBlocked: true,
			error:
				"WAF 拦截：检测到敏感词 `information`，禁止直接查询 information_schema！（提示：可以尝试 mysql.innodb_table_stats 或查看分级提示）",
			debug: {
				rawInput: rawQuery,
				wafRemoved: ["information (blocked)"],
				afterWaf: rawQuery,
				sql: null,
			},
		});
	}

	// 2. 单趟删除型 WAF
	const { filtered, removed } = applySinglePassWaf(rawQuery);
	const finalSql = `SELECT id, name, price, stock FROM menu WHERE name LIKE '%${filtered}%'`;

	const debug = {
		rawInput: rawQuery,
		wafRemoved: removed,
		afterWaf: filtered,
		sql: finalSql,
	};

	// 3. 普通查询（不含单引号，直接按 LIKE 匹配菜单）
	if (!filtered.includes("'")) {
		const keyword = filtered.trim().toLowerCase();
		const matched = keyword
			? MENU_ITEMS.filter((item) =>
					String(item.col2).toLowerCase().includes(keyword),
				)
			: MENU_ITEMS;

		return jsonResponse({
			ok: true,
			totalRows: matched.length,
			row: matched[0] ?? null,
			note:
				matched.length === 0
					? "没有找到对应的疯狂星期四菜品。"
					: matched.length > 1
						? `共命中 ${matched.length} 条记录，页面仅展示第 1 条。`
						: null,
			debug,
		});
	}

	// 4. 含单引号 -> 解析注入逻辑
	const firstQuoteIdx = filtered.indexOf("'");
	const prefix = filtered.slice(0, firstQuoteIdx);
	const afterQuote = filtered.slice(firstQuoteIdx + 1).trim();

	// 检查是否有注释符闭合尾部的 %'
	const commentMatch = afterQuote.match(/^(.*?)(?:#|--\s.*|--$)$/);
	if (!commentMatch) {
		return jsonResponse({
			ok: false,
			sqlError: true,
			error: `mysqli_sql_exception: You have an error in your SQL syntax; check the manual that corresponds to your MySQL server version for the right syntax to use near '${afterQuote.slice(0, 28)}%' at line 1`,
			hint:
				removed.length > 0
					? `观察调试面板：关键词 [${removed.join(", ")}] 被单趟 WAF 删掉了，且别忘了在末尾加上 # 或 -- 注释掉后面的 %'！`
					: "检测到单引号破坏了 SQL 语法，试试在末尾加上 # 注释掉原本的 %'。",
			debug,
		});
	}

	const injectedClause = commentMatch[1].trim();
	const normalMatches = prefix
		? MENU_ITEMS.filter((item) =>
				String(item.col2).toLowerCase().includes(prefix.toLowerCase()),
			)
		: MENU_ITEMS;

	// 仅闭合注释，无 UNION
	if (injectedClause === "") {
		return jsonResponse({
			ok: true,
			totalRows: normalMatches.length,
			row: normalMatches[0] ?? null,
			note:
				normalMatches.length === 0
					? "前半句查询命中 0 行（成功清空了原始结果集！接下来可以拼接 UNION SELECT）。"
					: `前半句命中 ${normalMatches.length} 条记录，页面仅展示第 1 条。`,
			debug,
		});
	}

	// 检查是否是 UNION SELECT 语句
	const unionMatch = injectedClause.match(
		/^union\s+select\s+(.+?)(?:\s+from\s+([a-zA-Z0-9_.]+))?(?:\s+where\s+(.+))?$/i,
	);

	if (!unionMatch) {
		return jsonResponse({
			ok: false,
			sqlError: true,
			error: `mysqli_sql_exception: You have an error in your SQL syntax; check the manual near '${injectedClause.slice(0, 32)}' at line 1`,
			hint:
				removed.length > 0
					? `提示：WAF 单趟删除了 [${removed.join(", ")}]，导致拼出来的 SQL 残缺。试试「双写」绕过，例如 ununionion sselectelect！`
					: "SQL 语法不合法。尝试构造 UNION SELECT 联合查询。",
			debug,
		});
	}

	const selectExpr = unionMatch[1].trim();
	const tableName = unionMatch[2]?.trim().toLowerCase();
	const cols = splitSqlColumns(selectExpr);

	// 处理 SELECT * FROM <table>
	let injectedRows: MenuRow[] = [];

	if (selectExpr === "*") {
		if (!tableName) {
			return jsonResponse({
				ok: false,
				sqlError: true,
				error: "mysqli_sql_exception: No tables used",
				debug,
			});
		}
		if (tableName === "menu") {
			injectedRows = [...MENU_ITEMS];
		} else if (tableName === "vme50_secret") {
			injectedRows = getSecretRows(env);
		} else {
			return jsonResponse({
				ok: false,
				sqlError: true,
				error: `mysqli_sql_exception: Table 'kfc_thursday.${tableName}' doesn't exist`,
				debug,
			});
		}
	} else {
		// 列数必须等于 4（复刻 UNION 列数探测）
		if (cols.length !== 4) {
			return jsonResponse({
				ok: false,
				sqlError: true,
				error:
					"mysqli_sql_exception: The used SELECT statements have a different number of columns",
				hint: `当前 UNION SELECT 指定了 ${cols.length} 列，与原查询列数不匹配，请调整列数再试！`,
				debug,
			});
		}

		if (!tableName) {
			injectedRows = [
				{
					col1: evalLiteral(cols[0]),
					col2: evalLiteral(cols[1]),
					col3: evalLiteral(cols[2]),
					col4: evalLiteral(cols[3]),
				},
			];
		} else if (
			tableName === "mysql.innodb_table_stats" ||
			tableName === "sys.schema_object_overview"
		) {
			const resolveMeta = (expr: string) => {
				if (/table_name|object_name|group_concat/i.test(expr)) {
					return "menu, vme50_secret";
				}
				return evalLiteral(expr);
			};
			injectedRows = [
				{
					col1: resolveMeta(cols[0]),
					col2: resolveMeta(cols[1]),
					col3: resolveMeta(cols[2]),
					col4: resolveMeta(cols[3]),
				},
			];
		} else if (tableName === "vme50_secret") {
			const secretRow = getSecretRows(env)[0];
			const resolveSecret = (expr: string) => {
				if (/^(secret_code|flag|code|secret|name)$/i.test(expr)) {
					return secretRow.col2;
				}
				if (/^id$/i.test(expr)) return secretRow.col1;
				if (/^(price|vme)$/i.test(expr)) return secretRow.col3;
				if (/^(stock|note)$/i.test(expr)) return secretRow.col4;
				return evalLiteral(expr);
			};
			injectedRows = [
				{
					col1: resolveSecret(cols[0]),
					col2: resolveSecret(cols[1]),
					col3: resolveSecret(cols[2]),
					col4: resolveSecret(cols[3]),
				},
			];
		} else if (tableName === "menu") {
			injectedRows = [...MENU_ITEMS];
		} else {
			return jsonResponse({
				ok: false,
				sqlError: true,
				error: `mysqli_sql_exception: Table 'kfc_thursday.${tableName}' doesn't exist`,
				debug,
			});
		}
	}

	const combined = [...normalMatches, ...injectedRows];
	const firstRow = combined[0] ?? null;

	// 如果正常菜品排在注入结果前面，给出原题 zzz' 技巧的友好提示
	const maskedByNormalRows =
		normalMatches.length > 0 && injectedRows.length > 0;

	return jsonResponse({
		ok: true,
		totalRows: combined.length,
		row: firstRow,
		note: maskedByNormalRows
			? `SQL 注入成功执行，共返回 ${combined.length} 行，但页面只展示第 1 行（被前面的普通菜品挡住了）！提示：试试用不存在的词开头（如 zzz'）清空前半句的结果集。`
			: "UNION 查询已成功返回结果！",
		debug,
	});
}

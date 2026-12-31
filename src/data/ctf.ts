export type CtfDifficulty = "Easy" | "Medium" | "Hard";
export type CtfStatus = "ready" | "wip";

export interface CtfChallenge {
	/** 唯一标识，建议与页面路由一致，如 "magic-calculator" */
	id: string;
	/** 题目名称 */
	title: string;
	/** 题型分类，如 "Web"、"Misc"、"Web + Misc" */
	category: string;
	/** 难度等级 */
	difficulty: CtfDifficulty;
	/** 题目一句话简介或背景故事 */
	description: string;
	/** 考点标签，如 ["SSTI", "八进制绕过"] */
	tags: string[];
	/** 题目页面路由，例如 "/ctf/magic-calculator/" */
	url: string;
	/** 状态：ready（可挑战）或 wip（制作中） */
	status: CtfStatus;
	/** 原题出处/灵感来源（可选） */
	source?: string;
}

/**
 * CTF 复刻题目列表
 * 新增题目步骤：
 * 1. 在 src/pages/ctf/<id>.astro 新建题目交互页；
 * 2. 若需后端交互，在 worker/routes/ctf.ts 注册 /api/ctf/<id> 接口；
 * 3. 在下方数组添加一条记录即可自动展示在 /ctf/ 大厅。
 *
 * 添加示例：
 * {
 *   id: "magic-calculator",
 *   title: "Magic Calculator",
 *   category: "Web",
 *   difficulty: "Medium",
 *   description: "只能输入数字和符号的魔法计算器，试着读出藏在沙箱里的 Flag。",
 *   tags: ["Jinja2", "SSTI", "八进制绕过"],
 *   url: "/ctf/magic-calculator/",
 *   status: "ready",
 *   source: "CNSS 复刻",
 * },
 */
export const ctfChallenges: CtfChallenge[] = [
	{
		id: "crazy-thursday",
		title: "疯狂星期四 PLAN",
		category: "Web",
		difficulty: "Easy",
		description:
			"疯狂星期四点餐查询系统的数据库里藏着一张神秘表！附带实时 SQL/WAF 调试面板与分级提示，带你体验单趟删除型 WAF 的双写绕过与 UNION 联合注入。",
		tags: ["SQL注入", "WAF双写绕过", "UNION查询"],
		url: "/ctf/crazy-thursday/",
		status: "ready",
		source: "idea来源：UESTC CNSS-moder",
	},
	{
		id: "archive-vault",
		title: "数字化档案馆",
		category: "Web",
		difficulty: "Easy",
		description:
			"基于真实 HTTP 协议的交互式探案：通过内置侦探工作台（或 curl）依次利用 Link 头发现、ETag/304 协商缓存、Basic 认证与 Range/206 分片读取密室 Flag。",
		tags: ["HTTP协议", "ETag/304", "Basic认证", "Range/206"],
		url: "/ctf/archive-vault/",
		status: "ready",
		source: "idea来源：UESTC CNSS-moder",
	},
	{
		id: "magic-calculator",
		title: "Magic Calculator",
		category: "Web",
		difficulty: "Medium",
		description:
			"只能输入数字和符号的魔法计算器！内置八进制转义小助手与词法调试面板，体验 Jinja2 SSTI 模板注入、中括号替代点号与八进制绕过无字母结界。",
		tags: ["Jinja2", "SSTI", "八进制绕过"],
		url: "/ctf/magic-calculator/",
		status: "ready",
		source: "idea来源：UESTC CNSS-moder",
	},
];

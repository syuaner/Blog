export type GameStatus = "ready" | "wip";

export interface MiniGame {
	/** 唯一标识，建议与页面路由一致 */
	id: string;
	/** 游戏名称 */
	title: string;
	/** 游戏类型标签，如 "街机"、"弹幕"、"益智" */
	genre: string;
	/** 一句话简介 */
	description: string;
	/** 特色标签 */
	tags: string[];
	/** 站内游玩页路由，例如 "/playground/cat-snake/" */
	url: string;
	/** 独立全屏地址（可选，例如 "/games/cat-snake/index.html"） */
	standaloneUrl?: string;
	/** 状态：ready（可玩）或 wip（制作中） */
	status: GameStatus;
	/** 可选备注/灵感来源 */
	note?: string;
}

/**
 * Playground 小游戏列表
 * 新增小游戏步骤：
 * 1. 纯静态 HTML5 游戏放进 public/games/<id>/，并在 src/pages/playground/<id>.astro 建内嵌游玩页；
 * 2. 在下方数组登记一条记录即可自动展示在 /playground/ 的「小游戏」板块。
 */
export const miniGames: MiniGame[] = [
	{
		id: "cat-snake",
		title: "贪吃猫 · 单人无尽模式",
		genre: "抽象街机",
		description:
			"参考《绝区零》「蛇对蛇」的抽象 HTML5 贪吃蛇：操纵「极其猫」在 48×32 大棋盘上吃小猪变长，躲避砖块与刺球，智斗白龙娘、克克与大肥鱼，解锁 8 个递增阶段！",
		tags: ["HTML5 Canvas", "贪吃蛇", "抽象", "单人无尽"],
		url: "/playground/cat-snake/",
		standaloneUrl: "/games/cat-snake/index.html",
		status: "ready",
		note: "方向键 / WASD 转向 · Space 冲刺",
	},
];

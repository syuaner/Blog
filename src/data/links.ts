export interface FriendLink {
	/** 好友昵称或站点名称 */
	name: string;
	/** 博客网址（需带 https://） */
	url: string;
	/** 一句话简介 */
	description: string;
	/** 头像图片链接（可选，不填时自动显示名称首字） */
	avatar?: string;
	/** 可选标签，例如 "同校"、"CTF"、"前端" */
	tag?: string;
}

export interface ArticleLink {
	/** 文章或网页标题 */
	title: string;
	/** 网页地址（需带 https://） */
	url: string;
	/** 简短摘要或推荐理由（可选） */
	description?: string;
	/** 分类标签，例如 "安全"、"AI"、"工具"、"随笔" */
	category?: string;
	/** 来源或作者（可选） */
	source?: string;
}

/**
 * 好友的博客（友链）
 * 添加示例：
 * {
 *   name: "好友昵称",
 *   url: "https://example.com",
 *   description: "一句话介绍对方的小站",
 *   avatar: "https://example.com/avatar.png",
 *   tag: "CTF",
 * },
 */
export const friendLinks: FriendLink[] = [
	{
		name: "Seahappy 的博客",
		url: "https://lhl-blog.pages.dev/",
		description: "也是一个交流平台",
	},
	{
		name: "朝西的窗",
		url: "https://azusaaa.com/",
		description: "好友的个人博客",
	},
	{
		name: "Noir-0814",
		url: "https://noir-0814.github.io/",
		description: "个人博客与技术文档",
	},
	{
		name: "月白小筑",
		url: "https://www.bluish-white.top/",
		description: "把日子过成一首明亮的诗",
	},
	{
		name: "pigeon的拟态日常",
		url: "https://pigeon-blog-4es.pages.dev/",
		description: "个人博客与交互实验室",
	},
	{
		name: "November Notes",
		url: "https://nov-ember.github.io/november-notes/",
		description: "好友的个人笔记与博客",
	},
	{
		name: "ChickenHu's Blog",
		url: "https://chickiehu.pages.dev/",
		description: "好友的个人博客",
	},
	{
		name: "HYW's Schema",
		url: "https://blog.hyw67.workers.dev/",
		description: "好友的个人博客",
	},
	{
		name: "寒叶的小站",
		url: "https://hanye.netlify.app/",
		description: "充满好奇心的学生，不懈造梦的人。",
	},
];

/**
 * 收录的各类网页文章与资源
 * 添加示例：
 * {
 *   title: "一篇很棒的技术文章",
 *   url: "https://example.com/post",
 *   description: "一句话说明值得收藏的原因",
 *   category: "技术",
 *   source: "作者或站点名",
 * },
 */
export const articleLinks: ArticleLink[] = [];

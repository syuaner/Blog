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
export const friendLinks: FriendLink[] = [];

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

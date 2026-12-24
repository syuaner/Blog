# 芙卡的小站 (Fucalos's Blog)

个人博客仓库，基于 [Astro](https://astro.build/) 与 [Fuwari](https://github.com/saicaca/fuwari) 主题深度定制，部署于 Cloudflare Workers Static Assets。

## 站点内容

- **技术笔记**：CTF 解题 WriteUp、网络安全与 AI 相关学习记录、论文与技术资料精读
- **生活随笔 & 碎碎念**：日常记录、游戏体验与随想
- **图集（`/gallery/`）**：瀑布流图片收藏墙，支持按子目录自动分组与 PhotoSwipe 原图放大
- **外链（`/links/`）**：好友博客与外部好文收藏，支持站内快捷表单跳转 GitHub Issues 申请友链

## 特色定制

- 全宽三分布局吸顶导航栏 + 亚克力毛玻璃（Acrylic / Backdrop Blur）全站界面
- 2K 60fps 轻量化动态视频背景（含 2K 首帧兜底图与深浅色自适应柔光蒙版）
- 首页文章置顶机制（`pinned: true`）与置顶徽章
- 内置 `pnpm docx` 脚本，支持将 `.docx` 文档一键转为 Markdown 并自动提取配图
- Pagefind 站内中文全文搜索、RSS 订阅、Sitemap 与深浅色 / 主题色切换

## 常用命令

```bash
# 安装依赖
pnpm install

# 启动本地开发预览（默认 http://localhost:4321）
pnpm dev

# 将 docx-inbox/ 中的 Word 文档转为 Markdown 文章
pnpm docx

# 构建静态站点与 Pagefind 搜索索引
pnpm build
```

更多本地写作与配置说明见 [使用说明.md](./使用说明.md)。

## 申请友链

欢迎交换友链！可直接访问博客「外链」页面填写快捷表单，或点击 [提交友链申请 Issue](https://github.com/syuaner/Blog/issues/new?template=friend-link.yml)。

## 致谢与许可

本项目基于 [Fuwari](https://github.com/saicaca/fuwari)（MIT License）与 [Astro](https://astro.build/) 构建，感谢开源社区的优秀作品。

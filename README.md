# zhw233 的项目与博客

用 Astro 和 Markdown 维护的个人网站。每个项目和每篇文章各用一个 Markdown 文件。首页默认展示前两个项目和最近三篇文章。

## 本机预览

使用 Node.js 24（仓库的 `.nvmrc` 和 GitHub Actions 使用同一主版本）。首次克隆或更新依赖后，在仓库根目录运行以下命令，打开终端显示的本机地址。

```sh
npm ci
npm run dev
```

## 项目结构

Astro 根据 [内容模型](src/content.config.ts) 读取 Markdown。[查询函数](src/lib/entries.ts) 负责过滤草稿和排序，[页面](src/pages/) 只选择要展示的内容。项目和博客共用 [列表筛选](src/components/EntryList.astro) 和 [详情布局](src/layouts/EntryLayout.astro)，站点导航、分享信息和页脚统一放在 [SiteLayout](src/layouts/SiteLayout.astro)。

| 想改的内容 | 文件或目录 |
| --- | --- |
| 首页大标题和浏览器标签页标题 | [src/pages/index.astro](src/pages/index.astro) 中的 `<h1>` 和 `<SiteLayout title={...}>` |
| 署名、GitHub 链接、首页简介和展示数量 | [src/lib/site.ts](src/lib/site.ts) |
| 项目标题、排序、图标、技术栈和介绍 | [src/content/projects/](src/content/projects/) |
| 博客文章、日期、分类和标签 | `src/content/blog/`，创建首篇文章时自动建目录 |
| 新文章和新项目的默认内容 | [templates/](templates/) |
| 首页布局、卡片和文章列表 | [首页](src/pages/index.astro)、[ProjectCard](src/components/ProjectCard.astro)、[PostRow](src/components/PostRow.astro) |
| 博客和项目评论 | [评论区](src/components/Comments.astro)、[仓库与分类](src/lib/site.ts)、[允许嵌入评论的来源](giscus.json) |
| 全站配色、导航、页面宽度和正文排版 | [tokens.css](src/styles/tokens.css)、[global.css](src/styles/global.css) 和 [prose.css](src/styles/prose.css)，组件的局部样式随组件放置 |
| 站点图标、首页插画和可下载附件 | [public/favicon.png](public/favicon.png)、[public/media/](public/media/) 和按需创建的 `public/files/` |
| 内容创建与构建检查 | [scripts/](scripts/) |

### 写一篇博客

在仓库根目录运行以下命令。把 `hello` 换成短一点的英文文件名，用小写字母、数字和连字符，保留 `index` 给列表页。同名文件不会被覆盖。若已启动本地预览，在另一个终端只运行第一条命令即可。

```sh
npm run new:blog -- hello
npm run dev
```

1. 编辑新建的 `src/content/blog/hello.md`。命令自动填写本机当天的日期，正文写在第二个 `---` 下方。正文有两个或更多 `##` 标题时会自动生成折叠目录。
2. 打开终端显示的本机地址，点击「博客」再点文章标题，或直接访问 `/blog/hello/`。保存后页面会自动刷新。修改标题不会改变网址，改文件名会。
3. 写好后改成 `draft: false`，运行 `npm run build` 检查，再用 `npm run preview` 看正式构建的效果。两条命令都只在本机运行。

```md
---
title: 给这个网站写一篇新文章
summary: 一条命令建好草稿，写完先在本地看一遍。
date: 2026-12-16
category: 站点维护
tags: [Astro, Markdown]
draft: true
---

从这里开始写正文。
```

按 `date` 从新到旧排序，同一天按文件名排序。分类直接写在 `category`，有两个及以上分类时，博客列表会自动显示筛选按钮。`tags` 可省略。日期仅用于显示和排序，未来日期不会延迟发布。

**草稿范围**　`npm run dev` 的首页、博客列表和详情页会标明草稿。正式构建会排除 `draft: true` 的文章。没有公开文章时，首页隐藏「最近文章」，博客列表保留空白提示。公开仓库里提交过的 Markdown 源文件和 `public/` 中的附件仍能被访问，私人草稿请留在本机。

博客目录里还没有 Markdown 文件时，Astro 会提示 `blog` 集合为空。此时仍可正常预览和构建。

### 新增项目

在本机运行以下命令，会用[项目模板](templates/project.md)创建 `src/content/projects/my-tool.md`。同名文件会得到提示。

```sh
npm run new:project -- my-tool
```

项目的标题、简介和排序来自文件开头两个 `---` 之间的信息，下面可以写运行方式。文件名使用小写英文、数字和连字符。保留文件名和目录即可沿用简历里的项目链接。

1. 填好 `title`、一句话的 `summary` 和 `category`。
2. 保持 `draft: true`，运行 `npm run dev`，在本机打开 `/projects/my-tool/` 看草稿。首页和项目列表只展示已公开的项目。
3. 写好后改成 `draft: false`。项目按 `order` 从小到大排，默认 100，排序相同时按项目 ID 排列。列表出现两种或更多分类时，自动显示分类筛选按钮。
4. 运行 `npm run build` 检查。首页、列表和详情页会自动生成。正文有两个或更多 `##` 标题时会显示折叠目录。

### 配图、附件与源码

图片放进 `public/media/`，需要提供下载时再创建 `public/files/`。在 Markdown 正文里用以 `/` 开头的站内路径。仓库名由构建过程补上，同一篇正文也可以用在独立域名。

```md
![用笔记本电脑的蓝发猫耳少女和熟睡的小白猫](/media/desk.webp)
[ImgShift 项目](/projects/imgshift/)
```

在文件顶部填写素材时，路径从 `public/` 内部开始写，例如 `media/desk.webp`。以下字段都可按需添加。

| 内容 | 可选字段 |
| --- | --- |
| 卡片图标 | `icon` 可选 `code`（默认）、`chart` 或 `image`。有封面时优先显示封面，其次是对照图中的压缩样张。 |
| 项目 | `stack` 是技术栈列表，`repo` 是完整的源码仓库网址，`sourceDownload` 是可下载的本地源码包。`cover.path` 和 `cover.alt` 指定缩略图及其说明。 |
| 图像对照项目 | `comparison.original`、`comparison.compressed` 和 `comparison.alt` 指定两份样张和说明。详情页可以切换两张图，体积按实际文件计算。 |

## 评论区

博客和项目详情页默认开启评论，草稿不显示评论区。运行 `npm run dev` 或按默认配置构建后预览，打开本机的 `/projects/imgshift/` 即可查看正文下方的评论区。本机和拉取请求预览不会连接 Giscus，登录按钮不可用。

[编辑框样式](src/styles/comment-box.css)由离线预览和线上评论区共用。Giscus 在独立的 iframe 里显示评论，[评论主题](src/styles/giscus.css)通过[浅色](src/styles/giscus-light.css)和[深色](src/styles/giscus-dark.css)两个入口加载，跟随网站的外观切换。迁移托管服务时，需允许 `https://giscus.app` 跨域读取本站主题 CSS 和字体。

- 在 Markdown 文件顶部添加 `comments: false` 可隐藏该页评论区。已有的公开讨论仍保留在 GitHub 上。
- 默认用内容类型和文件 ID 严格匹配讨论，例如 `projects/imgshift` 和 `blog/imgshift` 各有独立的评论。修改标题、正文或域名不改变匹配关系。
- 把 `imgshift.md` 改名时，在新文件顶部添加 `commentId: imgshift` 即可沿用原讨论。只填旧 ID，保留原有子目录，省略类型前缀和 `.md`。构建会检查评论标识是否重复。

### 首次启用线上评论

1. 在公开仓库 `zhw-233/zhw-233.github.io` 启用 Discussions，创建名为 `Comments` 的公告类型分类。为该仓库安装 [Giscus 应用](https://github.com/apps/giscus)。
2. 在 [Giscus 配置页](https://giscus.app/zh-CN) 选中上述仓库和分类，从生成的脚本中复制 `data-repo-id` 和 `data-category-id` 的值。
3. 打开仓库的 **Settings → Secrets and variables → Actions → Variables**，依次将这两个值保存为 `PUBLIC_GISCUS_REPO_ID` 和 `PUBLIC_GISCUS_CATEGORY_ID`。它们会出现在网页中，只填写这两个公开 ID。无需个人访问令牌。
4. 下次构建发布后生效。缺少任一 ID 时，正式站点隐藏评论区。若更换站点域名，请同步更新 [giscus.json](giscus.json) 的 `origins`，填写带协议的来源地址，省略路径和末尾斜杠。

访客无需登录即可阅读。使用 GitHub 授权 Giscus 后可以评论、回复或添加表情回应。首次互动时 Giscus 会创建对应的讨论。用户名、头像和留言公开可见，维护者可在 GitHub Discussions 中管理评论。登录状态由 Giscus 使用浏览器本地存储中的加密令牌维持，详见 [Giscus 隐私说明](https://github.com/giscus/giscus/blob/main/PRIVACY-POLICY.md)。

## 检查发布版本

```sh
npm run build
npm run preview
```

`dist/` 是生成的静态站点。构建会检查页面中引用的站内地址、标题锚点、图片和下载文件。遇到无效链接时，终端会列出出错页面和目标地址。

构建允许 HTTP、HTTPS、`mailto:` 和 `tel:` 链接，项目的 `repo` 只接受 HTTP 或 HTTPS。正式页面启用内容安全策略（CSP），外部脚本只允许 Giscus 客户端。代码块用 Prism 的 CSS 类着色，样式见 [prose.css](src/styles/prose.css)。

`svgo@4.1.0` 的构建依赖通过 `overrides` 固定为已修复的 `css-what@8.1.0`。升级 SVGO 后可运行 `npm ls css-what` 和 `npm audit`，确认上游依赖已包含修复后再移除这项覆盖。

检查脚本还会列出 `public/media/` 和 `public/files/` 中未被正式页面的 `href`、`src` 或 `og:image` 直接引用的文件。此提示不会中断构建，也不会删除文件。清理前请核对草稿、CSS、脚本以及外部直接使用的链接。

要在本机模拟仓库名为 `personal-site` 的路径，可以运行以下命令，再访问终端显示的 `/personal-site/` 地址。

```sh
BASE_PATH=/personal-site/ npm run build
BASE_PATH=/personal-site/ npm run preview
```

`SITE_URL` 可选，用正式来源地址（例如 `https://zhw-233.github.io`）生成规范链接和分享图片的完整地址。GitHub Actions 会从 Pages 设置读取正式地址和路径。

## 发布到 GitHub Pages

`main` 保存网站源码。把改动提交到本地 `main` 后运行 `git push`，GitHub Actions 会自动构建网站、检查站内链接，并在检查通过后把 `dist/` 部署到线上。直接在 GitHub 上提交到 `main` 也会触发同一流程。[线上网站](https://zhw-233.github.io/) · [部署记录](https://github.com/zhw-233/zhw-233.github.io/actions/workflows/pages.yml)

面向 `main` 的拉取请求会在 `/preview/` 路径下进行构建和链接检查。需要重新发布当前版本时，可在 **Actions → Portfolio Pages → Run workflow** 选择 `main`。[发布工作流](.github/workflows/pages.yml)

仓库的 **Settings → Pages → Build and deployment → Source** 使用 **GitHub Actions**。本地生成的 `dist/`、`node_modules/` 和 `.astro/` 已加入 Git 忽略列表。

## 现有素材

[标签页图标和页眉头像](public/favicon.png)与[首页插画](public/media/desk.webp)使用同一个原创角色，由图像生成工具制作，随站点本地加载。[界面图标](src/components/Icon.astro)使用内联 SVG。西文字体 Geist 随网站本地加载。[字体授权](public/licenses/Geist-OFL.txt)

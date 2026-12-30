# 小站是怎样工作的

这份文档记录仓库中跨模块协作的关键实现、设计理由与兼容性边界，供改动代码前快速定位联动面。日常写作与维护操作见 [README](../README.md)，验证步骤见 [验证手册](verification.md)。

文中会明确区分**设计目标**与**当前已知限制**，避免把尚未补齐的边界当成已有保护。

## 内容如何变成页面

- **两个集合与草稿规则**　项目和博客分别位于 `src/content/projects/` 与 `src/content/blog/`，字段定义在 [content.config.ts](../src/content.config.ts)。两个集合都默认 `draft: true`，只有显式写 `draft: false` 才公开。查询与排序集中在 [entries.ts](../src/lib/entries.ts)：开发模式下 `listPosts()` 包含博客草稿，首页与博客列表都会显示；`listProjects()` 默认不含草稿，项目草稿只通过详情页路由在开发模式预览。
- **文件名、ID 与评论标识**　文件名决定网址，Giscus 讨论标识为 `<collection>/<commentId ?? id>`，改名时用 `commentId` 接回原讨论。[content-rules.ts](../src/lib/content-rules.ts) 禁止在 frontmatter 中使用 `slug`、禁止保留的 `index` 文件名，并在加载阶段拦截大小写不敏感的 ID 冲突；[astro.config.mjs](../astro.config.mjs) 同时设置 `prerenderConflictBehavior: 'error'`（详见 [BUG-005](bugs.md#bug-005-内容-id-冲突不可见字符文本与项目媒体路径缺少边界校验)）。
- **日期校验与更新日期**　[blog-loader.ts](../src/lib/blog-loader.ts) 包装博客集合加载器：当 Astro 把未加引号的 YAML/TOML 日期解析为 `Date` 时，重新读取原文保留原始日历日期字符串（YAML 使用 `core` schema，TOML 解析 AST），避免 `2026-02-30` 被 JS 滚月。公开文章未手写 `updated` 时，[last-edit-date.ts](../src/lib/last-edit-date.ts) 读取 `git log --follow --raw` 比较前后 blob ID，忽略纯改名和纯权限改动（详见 [BUG-001](bugs.md#bug-001-只改文件权限也会刷新文章更新日期)）。CI 必须保留 `fetch-depth: 0`。
- **项目媒体与分享图**　[project-media.ts](../src/lib/project-media.ts) 在项目未设 `cover` 时回退到 `comparison.compressed`，统计文件大小前校验路径留在 `public/` 内且目标为普通文件（拒绝目录与符号链接）。公开条目的 1200×630 PNG 分享图由 [share/[...id].png.ts](../src/pages/share/[...id].png.ts) 与 [share-image.ts](../src/lib/share-image.ts) 在构建期生成，固定使用 `jiki-fonts` 随包字体、空 [share-fonts.conf](../src/lib/share-fonts.conf) 与 [share-paper.svg](../src/lib/share-paper.svg)，以保证 macOS 与 Linux 构建产物一致，不依赖系统字体；草稿不生成分享图。
- **公开内容联动面**　新增、修改或下架公开条目，会同时影响首页、列表页、相邻文章导航、分享图以及 [VisitMemory.astro](../src/components/VisitMemory.astro) 内嵌的全站版本目录。

## 路径、锚点与静态检查

- **三种路径写法不要混用**：
  - 组件和页面代码中：通过 [sitePath](../src/lib/site.ts) 拼接 `import.meta.env.BASE_URL`。
  - Markdown 正文中：站内链接与图片从 `/` 写起；当 `BASE_PATH` 非空时，[astro.config.mjs](../astro.config.mjs) 的 `siteLinks` 同时处理 Markdown 元素与正文原生 HTML 起始标签的根路径属性（`a`/`area`/`use`/`image` 的 `href`、`img`/`source` 的 `src`/`srcset`、`video` 的 `src`/`poster`、`audio`/`track`/`input[type="image"]` 的 `src`），不重解析原生 HTML，从而保留手写锚点与 `<pre>` 自定义属性。
  - frontmatter 资源字段（`cover.path`、`comparison.*`、`sourceDownload`）：写成相对 `public/` 的路径，不加前导 `/`。
- **站点地址与斜杠策略**　`SITE_URL` 决定 `canonical`、`giscus:backlink` 与社交卡片的绝对地址，`BASE_PATH` 决定子路径前缀，`trailingSlash: 'ignore'` 兼容有/无尾斜杠访问。
- **保留 DOM ID 与目录**　布局固定 ID `top`、`main`、`theme-toggle`、`comments` 登记在 [heading-ids.mjs](../scripts/heading-ids.mjs) 的 `used` 集合中。**在详情页新增固定 DOM ID 时，必须同步更新该集合**，避免和正文标题撞 ID。脚注生成的隐藏标题 `<h2 id="footnote-label" class="sr-only">` 会被 `heading-ids.mjs`、[HeadingLinks.astro](../src/components/HeadingLinks.astro) 和 [EntryLayout.astro](../src/layouts/EntryLayout.astro)（经 `tocSections()` 同时排除无可见文字的纯图片标题，见 [BUG-006](bugs.md#bug-006-正文脚注和纯图片二级标题会污染目录)）跳过。
- **静态检查边界**　`npm run build` 末尾执行 [check-site.mjs](../scripts/check-site.mjs)，检查隐藏文件与符号链接、CSP 为直接位于 `<head>` 内的单个 `content-security-policy` 关键字且早于首个 `<script>`（[BUG-003](bugs.md#bug-003-构建检查会放过早于内容安全策略加载的脚本)、[BUG-007](bugs.md#bug-007-子路径部署漏改正文原生-html-资源静态检查存在-csp孤立-html-与分享图盲区)）、空白/重复 ID、重复 `data-comment-term`、限定合法元素的 `href`/`src`/`srcset`（含描述符校验）/`poster` 与锚点、分享图 PNG 真实存在且与公开详情页严格一一对应、启用 Giscus 时的双主题 CSS，以及 `public/` 未被公开页面引用的文件（仅从非 `public/` 页面及 `standaloneFiles` 起算引用）。

## 主题、CSP 与评论区

- **首屏主题与严格 CSP**　[initial-theme.js](../src/lib/initial-theme.js) 通过 [astro.config.mjs](../astro.config.mjs) 的 `head-inline` 集成注入，这样 Astro 会自动为其生成 CSP 哈希并保证排在 CSP `meta` 之后。代码高亮选用 `@astrojs/markdown-satteri` + Prism，正是因为 Prism 输出类名而非内联 `style=` 属性，使 CSP 无需放开 `'unsafe-inline'`。
- **主题优先级**　首页 `?night=1` 预览（不改写本地存储；在访客于本页手动切换前，[theme.ts](../src/lib/theme.ts) 保证 bfcache 恢复与跨标签同步不覆盖预览，见 [BUG-009](bugs.md#bug-009-夜景预览-night1-在页面缓存恢复或跨标签同步后失去深色效果)）→ `localStorage['zhw-theme']` 手动选择 → 首页当地时间 0:00–4:59 自动夜景（[NightSky.astro](../src/components/NightSky.astro)）→ 系统配色。浅色模式下若处于深夜时段，星空与文案仍按浅色变量保留显示。
- **Giscus 评论设计**　[Comments.astro](../src/components/Comments.astro) 与 [comments.ts](../src/lib/comments.ts) 在开发模式、缺少 `Astro.site` 或域名不在 [giscus.json](../giscus.json) 中时渲染离线预览，与线上评论框共用 [comment-box.css](../src/styles/comment-box.css)；按生产域名构建却在本地不同域名预览时展示明确提示。线上默认按需点击加载（OAuth 返回带 `?giscus=` 时自动加载），借助 [SiteLayout.astro](../src/layouts/SiteLayout.astro) 的 `<meta name="giscus:backlink">` 在 `strict-origin` referrer 下提供页面链接。加载态以 `aria-disabled`/`aria-busy` 保留按钮焦点；在途脚本超时重试顺延等待避免双脚本竞争，已挂载后重试通过重新挂载 `client.js` 让 Giscus 自行创建并绑定新 `iframe`（[BUG-010](bugs.md#bug-010-评论区超时重试存在竞态且加载时丢失键盘焦点)）。主题切换通过监听 `#theme-toggle[data-dark]` 向 `https://giscus.app` 发送带精确目标 origin 的 `postMessage`，切到 [giscus-light.css](../src/styles/giscus-light.css) 或 [giscus-dark.css](../src/styles/giscus-dark.css) 以保留未发送的草稿；接收消息时同时校验 `event.origin` 与 `iframe.contentWindow`。

## 浏览器中的状态与兼容性

### 跨组件联动契约

改动任意一侧时，必须检查另一侧是否仍满足下表约束：

| 发出方 | 接收方 | 必须保留的行为 |
| --- | --- | --- |
| [PageInspector.astro](../src/components/PageInspector.astro) | [VisitMemory.astro](../src/components/VisitMemory.astro) | 进入透视前触发 `beforeinspect` 刷新并暂停进度监听；退出后触发 `afterinspect` 停掉平滑滚动并等页面稳定或用户接管后恢复（[BUG-002](bugs.md#bug-002-退出透视后立即翻页书签漏记新位置)）。直达 `?inspect=1` 时初始状态不误记进度。 |
| [PageInspector.astro](../src/components/PageInspector.astro) | 页面交互与 [ImagePreview.astro](../src/components/ImagePreview.astro) | 打开图片预览对话框时不响应透视；打开透视时给主体区域设 `inert`，跳过 `.prose *` 内部元素防止正文伪造源码框。 |
| [VisitMemory.astro](../src/components/VisitMemory.astro) | [PaperBackground.astro](../src/components/PaperBackground.astro) | 仅在距离上次访问满 30 分钟的新来访时设置 `html[data-returning]`，触发猫爪脚印动画；同一次来访刷新不重播。 |
| [ThemeToggle.astro](../src/components/ThemeToggle.astro) | [Comments.astro](../src/components/Comments.astro)、[PageInspector.astro](../src/components/PageInspector.astro) | 维护 `#theme-toggle[data-dark]` 与 `html[data-theme]`；评论区据此同步主题，透视面板据此刷新色板。 |
| [initial-theme.js](../src/lib/initial-theme.js) | [NightSky.astro](../src/components/NightSky.astro)、[index.astro](../src/pages/index.astro) | 首屏渲染前确定 `data-night` 与 `data-theme`，避免白屏闪烁和图文错配。 |

### 查询参数契约

| 参数 | 作用页面 | 预期行为与清理时机 |
| --- | --- | --- |
| `night=1` | 首页 | 白天试看深色夜景，不修改 `zhw-theme`；不自动清除参数。 |
| `inspect=1` | 全站 | 载入后直接进入透视模式；退出透视时通过 `history.replaceState` 移除。 |
| `resume=1` | 公开博客详情 | 无 hash 时载入后跳回书签位置，并立即通过 `history.replaceState` 移除。 |
| `giscus` | 公开详情 | GitHub 登录回调参数，触发自动加载并交由 Giscus 自身消费清理。 |

[HeadingLinks.astro](../src/components/HeadingLinks.astro) 复制章节链接时必须剥离查询参数，避免把 `giscus`、`night` 等参数带进分享链接。

### 访客本地存储兼容边界

- `zhw-theme`：字符串 `'light'` 或 `'dark'`。
- `zhw-visit-v1:<base>`：按部署路径隔离的 JSON，记录 `last`、`previous`、`seen`、`bookmark`、`bookmarkRevision` 与可选 `catalogTime`；[visits.ts](../src/lib/visits.ts) 兼容缺少 `bookmarkRevision` 或 `catalogTime` 的早期记录，并在旧页面通过 bfcache 恢复（`catalogTime` 较旧）时保留新目录写入的已读记录与书签（[BUG-008](bugs.md#bug-008-旧页面缓存恢复会清除新文章书签且书签恢复与宽屏短文存在边界缺陷)）。
- 所有 `localStorage` 读写必须在存储禁用、隐私模式或配额耗尽时静默降级，不影响正常阅读；正文底边进入视口即判读完，可自动清理窄屏留下的短文旧书签。
- **已知限制**：`builtAt` 依赖构建机时钟单调递增（若部署回滚或时钟倒退，新构建可能被已有更高时间戳的记录判旧）；多标签页极短窗口同时读改写 `localStorage` 仍受 Web Storage 缺少跨进程锁的固有特性限制；顶部进度条从页顶起算，书签进度从正文顶端贴近视口起算，中短文章两者百分比存在起算差异。

## 构建、依赖与部署

- **构建与权限隔离**　[.github/workflows/pages.yml](../.github/workflows/pages.yml) 将 `build` 与 `deploy` 分为两个作业，最小化权限并设置 `persist-credentials: false`。
- **预览与正式差异**　PR 构建固定使用 `BASE_PATH=/preview/` 与 `SITE_URL=https://preview.invalid`（评论呈离线预览，不部署）；仅 `main` 分支从 `actions/configure-pages` 读取真实地址并发布 `dist/`。
- **依赖维护**　[package.json](../package.json) 固定直接依赖版本，且对 `svgo@4.1.0` 覆盖了 `css-select` 与 `css-what` 以修复间接漏洞。升级 SVGO 后，须通过 `npm ls svgo css-select domutils css-what` 与 `npm audit` 确认上游已包含修复，再删掉覆盖。

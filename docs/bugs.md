# Bug 记录

这里记录小站遇到的问题、修复办法和回归验证。处理步骤见 [AI 协作约定](../AGENTS.md)。这是公开文档，复现数据请先脱敏。

## 如何更新

- 新问题复制下方模板，放在「记录」最上方。编号取已有最大编号加一，日期用实际登记日。已有问题再次出现时，沿用原编号，追加日期和复现条件，保留上次修复结论。同一次排查发现的多个现象若根因相同，合并登记在同一编号下。
- 按进度标记为「待复现」「待修复」「待验证」或「已验证」。未解决时写明下一步，原因不明就写「待查」。单元测试、模拟检查与真实浏览器结果分开注明，未完成的验证不写成通过；已验证只表示所列检查通过，部署情况另行确认。

```md
### BUG-NNN 简短描述可观察到的现象

YYYY-MM-DD · 待复现

- **复现** 页面或环境、最少操作、实际结果和预期结果。
- **原因** 已确认的触发条件与原因。
- **修复** 改动位置和做法，可附提交或 PR 链接。
- **验证** 测试命令或手动步骤、实际结果。尚未通过时写明下一步。
```

## 记录

BUG-001 至 BUG-003 按原修复提交日期补录。2026-12-24 在 Node.js 24 下用对应的回归用例分别测试了修复前后的模块，旧实现均失败，修复后均通过。

### BUG-010 评论区超时重试存在竞态且加载时丢失键盘焦点

2026-12-30 · 已验证

- **复现** 在评论区用键盘激活「加载评论」后，按钮立即隐藏导致焦点落回页面顶部；首次加载脚本超时后点「重试」，旧脚本迟到可能注入重复 `iframe`；已有 `iframe` 报错后点「重试」，旧文档卸载前发出的 `resizeHeight` 可能提前隐藏提示区；按生产域名构建后在本地预览时评论区下方留白无提示。
- **原因** [评论组件](../src/components/Comments.astro) 未给每次加载尝试编号或替换失效的 `iframe`，未清理迟到的重复 `iframe`，加载态直接隐藏按钮破坏键盘焦点，且域名不匹配时未展示任何说明。
- **修复** 抽出 [评论控制器](../src/lib/comments.ts) 由 [评论组件](../src/components/Comments.astro) 调用：每次尝试分配递增编号；加载态保留按钮并设 `aria-disabled="true"` 与 `aria-busy="true"` 防止丢焦，加载成功后若焦点仍在按钮上则温和移至评论区；在途脚本尚未完成时重试仅顺延等待避免双脚本竞争，超时后若迟到加载成功也能正常恢复；脚本已完成后重试通过重新挂载 `client.js` 让 Giscus 自行创建并绑定带最新主题的新 `iframe`，立即隔离旧 `iframe` 消息；本地预览域名与线上配置不一致时展示明确提示。
- **验证** 单元测试 `node --test tests/comments.test.mjs` 通过（模拟真实 `giscus/client.ts` 替换行为，覆盖域名不匹配、加载焦态、在途脚本超时重试、超时后迟到成功恢复、错误后重挂载新主题与旧 `iframe` 来源隔离）；`npm test`、根路径与 `/preview/` 构建均通过。真实线上 Giscus OAuth 登录与弱网真机重试尚未实测。

### BUG-009 夜景预览 `?night=1` 在页面缓存恢复或跨标签同步后失去深色效果

2026-12-30 · 已验证

- **复现** 浏览器本地保存浅色偏好（`zhw-theme=light`）后访问 `/?night=1`，首次加载为深色夜景；点击站内链接离开再通过浏览器后退（bfcache）返回，或另一标签页触发 `storage` 事件后，页面被切回浅色主题。
- **原因** [主题切换组件](../src/components/ThemeToggle.astro) 的 `restoreTheme()` 未识别首页的 `?night=1` 预览状态，直接按本地存储重新写回 `data-theme="light"`，覆盖了 [初始主题脚本](../src/lib/initial-theme.js) 删除 `data-theme` 的预览逻辑。
- **修复** 新增 [主题状态辅助](../src/lib/theme.ts) 并在 [主题切换组件](../src/components/ThemeToggle.astro) 中接入：在首页 `?night=1` 预览期间，只要访客未在本页手动点击切换按钮，`restoreTheme()` 保持清除 `data-theme` 以维持深色夜景预览。
- **验证** 单元测试 `node --test tests/theme.test.mjs` 通过（覆盖预览保活、手动切换后尊重选择与普通页面恢复）；`npm test` 与双路径构建通过。真实浏览器 bfcache 往返尚未实机复查。

### BUG-008 旧页面缓存恢复会清除新文章书签，且书签恢复与宽屏短文存在边界缺陷

2026-12-30 · 已验证

- **复现** 站点发布新文章后，读者在新文章保存书签再后退到 bfcache 缓存中的旧首页，新文章的已读记录和书签被永久删除；点击「接着读」或 `?resume=1` 跳转后，隐藏的按钮在 250ms 后因滚动取整重算进度再次弹出；在宽屏打开原先窄屏留下的短文书签（正文高度小于视口）无法清除；直接访问 `/.../index.html` 路径无法匹配目录，异常 `%` 编码会中断脚本。
- **原因** [来访记忆组件](../src/components/VisitMemory.astro) 与 [来访逻辑](../src/lib/visits.ts) 未记录目录构建时间戳，旧页面用旧目录写回全量状态；`paint()` 未判断当前页是否已恢复且未守卫 `Object.hasOwn(catalog, mark.path)`；`continueReading()` 的程序滚动触发了 `savePosition()`；`distance <= 0` 时直接返回，未检查正文底边是否已进入视口；路径标准化未去 `/index.html` 且 `decodeURI()` 未加异常保护。
- **修复** 新增构建期单例 [站点目录](../src/lib/site-catalog.ts) 为同一次构建的所有页面提供统一 `catalog` 与 `builtAt`，[布局](../src/layouts/SiteLayout.astro) 向 [来访记忆组件](../src/components/VisitMemory.astro) 传入 `pagePath` 并在客户端统一经 `normalizeVisitPath()` 解码与标准化；在 [来访逻辑](../src/lib/visits.ts) 中新增 `catalogTime`（旧目录完全只读保留 `saved.seen` 与书签，不再重新加入已下架页面）、`readingProgress()`（正文底边进入视口即判读完并清理该篇旧书签），为 `observeReadingScroll()` 暴露 `isActive()` 状态并在 `readVisit()` 校验损坏的可选字段；[来访记忆组件](../src/components/VisitMemory.astro) 恢复前清理待保存滚动定时器、按 `resumedRevision` 仅抑制同版本按钮闪现（保留其他标签页的新书签提示）、支持 `load` 前手动滚动或进入透视永久取消自动跳转、短文部分在首屏下时滚到正文起点，并要求 `clearIfFinished()` 遵守页面可见性、窗口焦点（`resize` 时）与 `scrollTracker.isActive()`。
- **验证** 单元测试 `node --test tests/visits.test.mjs` 修复前失败，修复后全部通过（含旧目录不重加已下架页面、`observeReadingScroll().isActive()` 透视稳定期状态、编码路径与短文清理测试）；`npm test`、根路径与 `/preview/` 构建均通过。遗留事项：`builtAt` 依赖构建机时钟单调递增（回滚或时钟倒退需留意）；真实浏览器多标签、bfcache 与宽窄屏切换尚未实机复查。

### BUG-007 子路径部署漏改正文原生 HTML 资源，静态检查存在 CSP、孤立 HTML 与分享图盲区

2026-12-30 · 已验证

- **复现** 在 `BASE_PATH=/preview/` 下渲染含原生 HTML `<a>`、`<picture><source srcset>`、`<video poster>` 和 SVG `<use>`/`<image>` 的 Markdown，路径仍保留根路径 `/`；在静态检查测试中，将 CSP `<meta>` 放在 `<body>`、`<head><template>` 或 `<head><noscript>` 内，或写多词 `http-equiv="x Content-Security-Policy"` 都能绕过，大写 `Content-Security-Policy` 反而被误拒；非合法元素上的 `poster` 或无效 `srcset` 描述符及 `public/` 下未被引用的独立 HTML 靠自链接可绕过未引用检查；缺少真实 PNG 仅有同名目录 `index.html` 或孤儿分享图被普通链接引用时也可通过检查。
- **原因** `satteri` 默认把正文原生 HTML 保留为 `raw` 节点，`siteLinks` 未覆盖 `raw` 片段及相关媒体/SVG 属性；[静态检查](../scripts/check-site.mjs) 未限定 CSP `<meta>` 直接位于 `<head>` 且为完整单关键字，未按元素限定属性来源和校验 `srcset` 描述符，未区分 Astro 生成页面与 `public/` 复制出的 HTML，也未单独核验预期分享图 PNG 文件真实存在。
- **修复** 在 [HTML 遍历辅助](../scripts/html-elements.mjs) 中记录直接父节点是否为 `<head>`，提供带描述符校验的 `parseSrcset()`/`rewriteSrcset()` 和不重解析原生标签结构的 `rewriteRawHtmlUrls()`（保留手写 `<h2 id>` 锚点归属与 `<pre id>`）；在 [Astro 配置](../astro.config.mjs) 扩展 `siteLinks` 同时重写元素与 `raw` 节点中的站内根路径属性；在 [静态检查](../scripts/check-site.mjs) 中按上述边界收紧 CSP、资源属性、`srcset` 描述符、公开引用可达性与分享图 PNG 一一对应检查。
- **验证** 单元测试 `node --test tests/check-site.test.mjs tests/content-rules.test.mjs` 修复前失败，修复后全部通过；完整 `npm test`、`BASE_PATH=/preview/ npm run build` 与 `SITE_URL=https://zhw-233.github.io npm run build` 均通过。

### BUG-006 正文脚注和纯图片二级标题会污染目录

2026-12-30 · 已验证

- **复现** 渲染含 1 个 `##` 标题和脚注 `[^1]` 的正文，或含纯图片二级标题 `## ![猫](/media/desk.webp)` 的正文，详情页目录会包含英文 `Footnotes`（指向隐藏的 `#footnote-label`）或空文本链接。
- **原因** [详情布局](../src/layouts/EntryLayout.astro) 生成目录时仅按 `heading.depth === 2` 过滤，未排除 Sätteri 为脚注生成的隐藏标题及无可见文字的标题。
- **修复** 在 [内容规则](../src/lib/content-rules.ts) 新增 `tocSections()` 排除脚注隐藏标签（`slug === 'footnote-label'` 且 `text === 'Footnotes'`）和无可见文字的标题，并在 [详情布局](../src/layouts/EntryLayout.astro) 中调用；顺带在 [正文样式](../src/styles/prose.css) 为 `.detail-head > p` 与 `.toc` 补充 `overflow-wrap: anywhere`。
- **验证** 单元测试 `node --test tests/content-rules.test.mjs` 修复前失败，修复后通过（覆盖脚注、同名作者标题和纯图片标题）；`npm test` 与双路径构建通过。长无空格摘要和目录的窄屏换行样式尚未在真实浏览器实测。

### BUG-005 内容 ID 冲突、不可见字符文本与项目媒体路径缺少边界校验

2026-12-30 · 已验证

- **复现** Astro 默认 `prerenderConflictBehavior` 为 `warn`，重名或复用 frontmatter `slug` 的内容文件可能互相覆盖；标题仅含零宽空格 `U+200B`、韩文填充符 `U+3164` 或控制字符 `U+0000` 可通过字段校验却令 Sharp 抛出 `text: no text to render` / `invalid markup`；空/纯注释 YAML 令 `sourceDates()` 抛出解构 `TypeError`；`comparisonSizes()` 接受 `../README.md`、目录、符号链接及父目录符号链接路径。
- **原因** [Astro 配置](../astro.config.mjs) 未开启冲突报错，集合加载器未禁止 `slug`、保留 `index` 名、URL 歧义字符或大小写冲突；[内容字段](../src/content.config.ts) 缺少默认可忽略字符/控制字符过滤和未编码 `public/` 相对路径约束；[项目媒体辅助](../src/lib/project-media.ts) 未逐级校验路径不经符号链接且真实路径留在 `public/` 内；[博客加载器](../src/lib/blog-loader.ts) 未对 `parseYAML` 返回 `null` 兜底。
- **修复** 在 [Astro 配置](../astro.config.mjs) 设置 `prerenderConflictBehavior: 'error'`；新增 [内容规则](../src/lib/content-rules.ts) 统一提供 ID 生成/唯一性包装（含加载后 store 复查）、可见文本（过滤空白、控制字符、格式与默认可忽略字符）与未编码 `public/` 路径校验及分享图文本兜底，接入 [内容字段](../src/content.config.ts)、[博客加载器](../src/lib/blog-loader.ts)、[项目媒体辅助](../src/lib/project-media.ts)（逐级拒绝符号链接并核对 `realpath`）与 [分享图生成](../src/lib/share-image.ts)（仅生产缓存静态底图且失败自动清缓存，并附带错误上下文）。
- **验证** 单元测试 `node --test tests/content-rules.test.mjs tests/blog-dates.test.mjs` 修复前失败，修复后全部通过（含 Sharp 真实内存渲染、`U+3164`/`U+0000`、缓存冲突、父目录符号链接/目录/路径越界测试）；`npm test` 与根路径、`/preview/` 构建均通过。遗留事项：手写可见的 `<h2 id="footnote-label">Footnotes</h2>` 仍会被 `tocSections()` 跳过，且热重载真机改名事件顺序未在开发服务器实测。

### BUG-004 触屏上切到「压缩后」时，文件大小链接向下跳

2026-12-29 · 已验证

- **复现** 在开启图片对照的项目草稿里，用触屏从「原图」切到「压缩后」。链接的点击区域向下移，文字贴近上沿，预期文字始终在 44px 高的点击区域内垂直居中。
- **原因** 显示压缩图的选择器也匹配文件大小链接，优先级高于触屏样式。`display: block` 覆盖了 `inline-flex`，使 `align-items: center` 失效。
- **修复** [图片对照组件](../src/components/CompressionDemo.astro) 只隐藏未选中的图片和链接，去掉触屏样式里单独隐藏压缩图链接的规则。
- **验证** `node --test tests/compression-demo.test.mjs` 修复前失败，修复后通过。在无头 Edge 159 中用 390px 和 1440px 视口分别检查浅色和深色。模拟触屏和鼠标切换、用方向键切换再按 Tab，均只有对应图片和链接可见，焦点落在可见链接上。触屏下两侧链接都高 44px，文字居中，切换时位置不变。

### BUG-003 构建检查会放过早于内容安全策略加载的脚本

2026-12-23 · 已验证 · [修复提交 b8071b4](https://github.com/zhw-233/zhw-233.github.io/commit/b8071b4077a5b6a113daad766dfbd7208dceeade)

- **复现** 在测试页面中把脚本放在内容安全策略（CSP）的 `meta` 标签前。旧检查仍然通过，预期应拦截这次构建。
- **原因** [检查脚本](../scripts/check-site.mjs) 只核对脚本引用的文件，漏掉了脚本与 CSP 的先后顺序。
- **修复** 由 [Astro 注入初始主题脚本](../astro.config.mjs)。构建检查逐页确认 CSP 是否出现在第一个脚本之前。
- **验证** `node --test tests/check-site.test.mjs` 通过。CSP 在前时检查通过，交换顺序后检查报错。

### BUG-002 退出透视后立即翻页，书签漏记新位置

2026-12-22 · 已验证 · [修复提交 c77f59f](https://github.com/zhw-233/zhw-233.github.io/commit/c77f59ff4adae02d2532b29f6feeb97218c7e77e)

- **复现** 在长文里用 Tab 切换透视目标，自动滚动结束前按 Esc，立即翻页或滑动。书签可能停在旧位置，预期应记住读者主动滚动后的位置。
- **原因** 退出透视时自动滚动仍在继续，阅读进度监听要等页面位置稳定后才恢复。
- **修复** [阅读进度逻辑](../src/lib/visits.ts) 在退出时停止自动滚动，读者主动翻页、滚轮滚动或单指滑动时提前恢复监听。
- **验证** `node --test tests/visits.test.mjs` 通过。模拟翻页和滑动均能记录新位置，单纯的自动滚动不会改写书签。

### BUG-001 只改文件权限也会刷新文章更新日期

2026-12-20 · 已验证 · [修复提交 150ecd2](https://github.com/zhw-233/zhw-233.github.io/commit/150ecd214991d84f1455f5f70969f8d08502a166)

- **复现** 在临时 Git 仓库提交文章，次日只改可执行权限并提交。旧逻辑返回次日的更新日期，预期应忽略这次提交。
- **原因** Git 会把权限变化也标为修改，单看修改标记无法判断正文是否变化。
- **修复** [日期查询](../src/lib/last-edit-date.ts) 比较提交前后的文件内容对象 ID，跳过内容相同的提交。
- **验证** `node --test tests/last-edit-date.test.mjs` 通过。单独改权限或改名不刷新日期，改名时同时编辑正文仍会刷新。

# 怎样确认改动没有影响其他页面

这份手册记录本仓库的自动化检查、按模块选择的浏览器复查项、临时测试夹具用法以及结果汇报要求。总协作约定见 [AGENTS.md](../AGENTS.md)，跨模块联动关系见 [架构说明](architecture.md)。

## 先跑哪些检查

```sh
# 1. 一键全检（推荐，交付前默认入口）
# 严格串行执行：npm test -> BASE_PATH=/preview/ 构建检查 -> 默认根路径构建检查
# 结束后 dist/ 停留在默认根路径产物
npm run check

# 2. 按需单跑某一阶段（test / preview / build）
npm run check -- test
npm run check -- preview
npm run check -- build

# 3. 单独跑某个测试文件（修复或调试时快速循环）
node --test tests/visits.test.mjs

# 4. 涉及路由、链接、资源路径或部署配置时，在同前缀下预览核对
BASE_PATH=/preview/ npm run build
BASE_PATH=/preview/ npm run preview

# 5. 调整依赖或锁文件后，检查安全告警与依赖树
npm audit
```

**串行构建提醒**：根路径构建和 `BASE_PATH=/preview/` 构建共用 `dist/` 与 `.astro/`，必须**串行执行**（`npm run check` 已自动按此顺序编排）。第二次构建运行后，不能继续把 `dist/` 当作第一次构建的产物去预览或取证；同一工作区有多个 AI 协作时，避免并发执行构建或开发服务器，并行修改应改用 `isolation: "worktree"`。

## 按模块选择测试

| 测试文件 | 主要保护内容 | 修改这些模块时先跑 |
| --- | --- | --- |
| [blog-dates.test.mjs](../tests/blog-dates.test.mjs) | YAML / TOML 原始日历日期保留、空 YAML 兜底与非法日期拦截 | `src/lib/blog-loader.ts`、`src/content.config.ts` |
| [content-rules.test.mjs](../tests/content-rules.test.mjs) | 内容 ID 冲突、可见文本与 Sharp 分享图兜底、媒体路径边界、目录过滤与 `srcset` 重写 | `src/lib/content-rules.ts`、`src/lib/project-media.ts`、`src/lib/share-image.ts`、`src/layouts/EntryLayout.astro`、`astro.config.mjs` |
| [last-edit-date.test.mjs](../tests/last-edit-date.test.mjs) | Git 内容修改、改名与纯权限变化的日期判定 | `src/lib/last-edit-date.ts`、`src/lib/entries.ts` |
| [heading-ids.test.mjs](../tests/heading-ids.test.mjs) | 标题锚点去重、保留 ID 避让、脚注与原生 HTML ID | `scripts/heading-ids.mjs`、`scripts/html-elements.mjs` |
| [check-site.test.mjs](../tests/check-site.test.mjs) | 链接、锚点、Giscus 主题、CSP 顺序、公开附件与分享图检查 | `scripts/check-site.mjs`、`astro.config.mjs` |
| [check-script.test.mjs](../tests/check-script.test.mjs) | 一键检查脚本的参数解析、串行构建顺序与环境变量隔离 | `scripts/check.mjs`、`package.json` |
| [visits.test.mjs](../tests/visits.test.mjs) | 来访基准、旧目录保活、路径规范化、宽屏短文清书签、书签版本与透视滚动 | `src/lib/visits.ts`、`src/lib/site-catalog.ts`、`src/components/VisitMemory.astro` |
| [theme.test.mjs](../tests/theme.test.mjs) | `?night=1` 预览保活、手动覆盖与跨标签/缓存恢复主题逻辑 | `src/lib/theme.ts`、`src/components/ThemeToggle.astro` |
| [comments.test.mjs](../tests/comments.test.mjs) | 评论区域名不匹配提示、加载焦态、在途脚本重试、迟到恢复与重挂载隔离 | `src/lib/comments.ts`、`src/components/Comments.astro` |
| [inspection.test.mjs](../tests/inspection.test.mjs) | 源码路径校验、色板与间距计算、目标优选、静态 `data-source` 存在性 | `src/lib/inspection.ts`、`src/components/PageInspector.astro` |
| [compression-demo.test.mjs](../tests/compression-demo.test.mjs) | 图片对照的显示隐藏规则与触屏 44px 居中样式 | `src/components/CompressionDemo.astro` |

> [!NOTE]
> `compression-demo.test.mjs` 通过正则检查组件 CSS 源码，无法替代真实浏览器中的选择器优先级与计算样式验证；`visits.test.mjs` 的滚动测试使用模拟事件，涉及真实滚动时序时仍需在浏览器复核。

## 在浏览器里复查

按改动影响面挑选对应检查项，不必每次全量空跑：

- **常规布局与配色**　分别在 `390px` 窄屏与 `1440px` 宽屏检查浅色和深色主题，核对是否存在横向溢出、元素重叠或对比度不足。
- **响应式断点**　改动媒体查询时，在目标断点前后各测一档（常见断点：`490px`、`610px`、`680px`、`840px`、`1240px`、`89rem`）。
- **键盘与触屏**　测试 `Tab`、`Shift+Tab`、`Enter`、空格、`Esc` 和单按 `Alt`（Mac 为 Option），确认焦点环可见、关闭弹窗后焦点回到合理位置，触屏交互无误触。
- **无障碍与降级**　改动动效时开启系统「减少动态效果」（`prefers-reduced-motion: reduce`）；改动配色、边框、链接下划线或图标时检查强制颜色模式（`forced-colors: active`）；改动渐进增强控件（主题按钮、分类筛选、透视按钮、404 小白猫、评论区）时确认禁用 JS 下页面仍可正常阅读。
- **阅读与来访状态**　测试长短文章、目录展开/收起、浏览器前进后退（bfcache）、多标签页同步以及禁用 `localStorage` 时的降级表现。
- **夜景与透视**　首页试测 `?night=1` 与手动切换主题的组合；受影响页面试测 `?inspect=1` 及桌面/移动透视面板的尺寸与源码链接。
- **评论区**　区分本地离线预览与生产域名构建；改动加载逻辑时验证加载中、失败超时、重试、主题切换保留输入内容以及键盘焦点。
- **正文排版边界**　覆盖长无空格英文或 URL 标题/摘要、二级与三级标题目录、脚注、长代码块横向滚动、带链接与不带链接的正文图片、空文章/空项目列表。

## 临时测试夹具注意事项

仓库当前公开博客文章较短，两个公开项目均未启用 `comparison` 图片对照，直接浏览现有页面无法覆盖长文书签、目录、脚注、代码块复制和图片对照等交互。

- 需要验证这些功能时，可在本地构造**临时、脱敏、绝不提交**的测试文章或项目夹具，优先复用仓库已有图片或临时占位图。
- 草稿（`draft: true`）不会生成分享图，也不会启用公开书签、相邻文章导航和正式评论区；若为了完整复查临时设为 `draft: false`，务必在验证结束后立即恢复或删除。
- 清理完毕后运行 `git status --short` 确认工作区没有残留测试文件或未引用图片。

## 失败处理与结果汇报

- **查清失败归因**　遇到检查失败，先区分「改动前原有失败」「本次改动引入」和「环境限制」（例如当前仓库未安装 `@astrojs/check` 与 `typescript`，本地无法完成真实 Giscus OAuth 登录和线上 GitHub Pages 部署）。
- **守住检查红线**　禁止通过删除失败测试、放宽断言，或把未引用文件随手加入 `scripts/check-site.mjs` 的 `standaloneFiles` 来换取通过。
- **如实分层汇报**　交付回复中将单元测试、源码规则检查、构建校验、模拟事件、真实浏览器观察和线上确认分开说明；旧 `dist/` 产物只能用于辅助排查，不能作为本次改动已通过构建的证据。尚未验证的项目明确写出原因与范围。

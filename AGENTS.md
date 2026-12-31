# 小站的 AI 协作约定

这份约定适用于整个仓库。默认用中文沟通。

文档分工：作者用法和日常维护看 [README](README.md)，改动原则与协作流程看本文件，跨模块契约与设计理由看 [架构说明](docs/architecture.md)，测试与浏览器复查方法看 [验证手册](docs/verification.md)，历史缺陷看 [Bug 记录](docs/bugs.md)。依赖版本、内容字段、命令与 CI 细节以对应配置和源码为准，不跨文档重复抄录。

## 开始之前

- 运行 `git status --short`，分清已有改动和本次任务。保留用户未提交的工作，只改与任务有关的文件。
- **短生命周期分支**：保持 `main` 始终可构建、测试全绿。除极小的文档或文案同步外，新功能、Bug 修复和构建配置改动均从 `main` 切出短生命周期分支（如 `feat/...`、`fix/...`、`chore/...`）开发与验证，不直接在 `main` 上写功能代码。
- **改动成比例、先对齐边界**：改动与当前任务成比例，不臆造多余抽象。目标明确的小改动直接处理；跨模块、改变存储或数据结构，或会影响公开内容、已有网址与发布范围时，先说清修改范围、要保留的行为和验证方法；只有存在影响结果的歧义时再向用户确认。
- 使用 [.nvmrc](.nvmrc) 指定的 Node.js 24 和 npm。首次安装或锁文件变化后运行 `npm ci`，本地预览用 `npm run dev`。

## 按任务找文件

| 任务类型 | 优先阅读 |
| --- | --- |
| 写文章、加项目 | [README 写作说明](README.md#写点东西)、[内容字段](src/content.config.ts)、`templates/` |
| 修改页面、样式与交互 | [架构说明](docs/architecture.md)、`src/layouts/`、`src/components/`、[样式变量](src/styles/tokens.css) |
| 修改构建、路径、CSP 或部署 | [架构说明](docs/architecture.md)、[Astro 配置](astro.config.mjs)、[一键检查](scripts/check.mjs)、[静态检查](scripts/check-site.mjs)、[部署流程](.github/workflows/pages.yml) |
| 修复 Bug 或补测试 | [Bug 记录](docs/bugs.md)、[验证手册](docs/verification.md)、`tests/` 对应测试文件 |
| 调整依赖 | [README 日常维护](README.md#日常维护)、[package.json](package.json)、`package-lock.json` |

## 改动时留意

- **技术栈与范围红线**　沿用 Astro 静态输出、原生浏览器脚本和 CSS，优先复用 [现有样式变量](src/styles/tokens.css)。除非用户明确变更架构，**不要**引入 React/Vue/Tailwind 等前端框架、服务端运行时、第三方统计追踪或大型客户端依赖。界面改动须兼顾浅色与深色、键盘导航、`prefers-reduced-motion` 和 `forced-colors`，主要触屏控件留足 44px 点击区。
- **路径与安全**　组件内路径用 [sitePath](src/lib/site.ts) 处理部署前缀，Markdown 正文站内链接从 `/` 写起，frontmatter 资源路径不加前导 `/`。脚本默认交给 Astro 打包，初始化脚本沿用现有 CSP 哈希注入，静态样式不写内联 `style=` 属性（动态测量可使用 CSSOM）。不得为了通过构建而放宽 CSP、削弱或删除测试，或随意把未引用文件加入 `standaloneFiles` 白名单。
- **内容与兼容边界**　文章和项目沿用作者口吻，按模板新建草稿，仅在明确要求公开时设 `draft: false`。保留既有公开网址、章节锚点、Giscus 的 `commentId`、分享图路径，以及访客本地存储（`zhw-theme`、`zhw-visit-v1:` 与 `bookmarkRevision`）的向后兼容，不随意换键或丢弃旧记录，同时兼顾页面缓存恢复、跨标签同步和存储不可用降级。
- **公开范围与发布**　仓库、文档和提交历史全部公开，`public/` 会原样发布。私人草稿、令牌、本地绝对路径、含个人信息的日志与截图以及 AI 过程日志都留在仓库外。不要手改 `dist/`、`.astro/` 或 `node_modules/`。确需调整依赖时同步更新锁文件。

## Git 与多 Agent（T3 Code）协作

- **单写者与工作树隔离**：共享工作区同一时间只保留一个写者，由整合方负责合并代码、运行构建与最终验证。需要并行写代码时，使用 `isolation: "worktree"` 隔离工作树，共用布局、全局样式和检查脚本由整合方统一落盘；若先更新了规范或设计文档，先提交再派发 `worktree` 子任务。
- **串行构建**：同一工作区的 `npm ci`、`dev`、`build`、`check` 和 `preview` 串行协调，避免并发覆写 `.astro/` 与 `dist/`。
- **跨提供商分工与独立审查**：保持实现与独立审查分属不同模型提供商（按配额与速度灵活调整）——偏向用 **Gemini** 负责架构设计、交互方案、文档同步与规范一致性审查；偏向用 **Codex** 负责脚本、解析器、构建检查、状态机边界与回归测试实现及深层边界审查。改动高风险模块（[astro.config.mjs](astro.config.mjs)、CSP、[check-site.mjs](scripts/check-site.mjs)、[visits.ts](src/lib/visits.ts)、[comments.ts](src/lib/comments.ts)、[content-rules.ts](src/lib/content-rules.ts) 或跨模块重构）以及里程碑合并前，发起全新的跨提供商只读 `delegate_task` 审查，显式指定模型与推理档位（Codex 用 `reasoningEffort`，Antigravity 用 `thought_level`；常规审查默认 `high`，高风险改动或合并门禁使用 `xhigh`）。
- **只读审查纪律与证据分级**：独立审查默认只读，执行前后 `git status --porcelain` 必须完全一致（不得新建、修改或删除文件）。审查结论须给出文件、行号与复现依据，并区分「已复现」「代码推断」和「需实机确认」；模型之间有分歧时回到源码与实测证据。多个问题同时登记时，由整合方统一分配 BUG 编号。
- **合并门禁、提交规范与分支清理**：合入 `main` 前须通过 `npm run check`（界面改动须补浏览器复查），并清零高风险审查中的阻塞项。提交信息保持粒度聚焦，使用常规前缀（`feat:`、`fix:`、`test:`、`docs:`、`build:`、`chore:`），绝不提交 `dist/`、`.astro/` 或临时夹具。推送到 `main` 会触发 [自动部署](.github/workflows/pages.yml)，**仅在用户明确要求时提交、合并到 `main`、推送或部署**；合入后及时删除已合并的短分支。
- **交接清单**：交接时在当前会话简明写清：目标、当前分支和已有改动、已完成部分、实际验证结果、未验证项及下一步，并附上对应文件、测试或复现步骤；过程记录不提交进公开仓库。

## 修复 Bug

1. 按现象或文件名搜索 [Bug 记录](docs/bugs.md)。同一问题更新原条目，同根因的现象合并登记，新问题按模板记录。暂时无法复现也写明已尝试的条件和缺少的信息。
2. 用最少的步骤复现，区分预期、实际结果和推测。能自动化时，先在 `tests/` 补一个能在旧实现上失败的回归用例并单独运行，例如 `node --test tests/visits.test.mjs`。
3. 找到原因后做最小修复，重跑原用例并检查受影响的相邻场景。难以自动化的交互，按 [验证手册](docs/verification.md) 记录浏览器、操作步骤和实际观察结果。
4. 在同一次改动里更新记录，写清原因、修复位置、验证结果和遗留事项。验证通过才标为「已验证」。普通功能、文案和例行维护无需写入 Bug 记录。

## 交付前检查

详细测试映射、浏览器复查项和临时夹具用法见 [验证手册](docs/verification.md)。

| 改动范围 | 最低检查要求 |
| --- | --- |
| 仅仓库文档 | 核对相对链接、文件名、命令与示例，确认与当前实现一致。 |
| 站点内容、代码、依赖或构建配置 | 运行 `npm run check`（串行执行 `npm test`、`/preview/` 子路径构建与默认根路径构建，均含 [静态检查](scripts/check-site.mjs)）。 |
| 涉及路由、资源引用或部署路径 | 在 `npm run check` 之外，必要时再跑 `BASE_PATH=/preview/ npm run preview` 在同前缀下核对。 |
| 涉及界面或交互 | 在浏览器复查受影响页面，覆盖宽屏和窄屏、浅色和深色、键盘与相关交互状态。 |

**以实测证据为准**：检查失败时，先区分原有失败、本次引入失败与环境限制；不删失败测试，不放宽断言，不拿旧构建产物充当新验证，也不在未实测前断言兼容或安全。单元测试、源码检查、模拟事件、真实浏览器与线上部署分别汇报。

行为、架构契约或操作方式变化时，同步更新受影响的文档。交付前用 `git status --short` 和 `git diff` 复核范围，确认没有遗漏新文件或残留临时测试内容。回复里说明改了什么、实际跑过的检查、未验证项及原因；修复 Bug 时附上记录编号。

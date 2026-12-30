# [zhw233 的小窝](https://zhw-233.github.io/)

<img src="public/media/desk.webp" alt="蓝发猫耳少女在用电脑，旁边睡着一只小白猫" width="150" align="right">

你好呀，我是 zhw233。这里放着我写的[一些小东西](https://zhw-233.github.io/projects/)，也给自己留了个[写博客的地方](https://zhw-233.github.io/blog/)。

大一下学期，C 语言课要交个小软件。那会儿我正嫌给图片换格式、压大小太麻烦，就写了 [ImgShift-Tool](https://zhw-233.github.io/projects/imgshift/)，顺便把作业交了。

最近在写 [Nasdaq ITCH Replay](https://zhw-233.github.io/projects/nasdaq-itch-replay/)。想用 C++ 把纳斯达克的历史行情一笔笔放回去，看看当时的订单簿长什么样。要学的东西好多 QwQ

## 本地预览

小站用 Astro 搭的，文章和项目介绍都用 Markdown 写。装好 [Node.js 24](.nvmrc)，在仓库根目录开个终端。

```sh
npm ci
npm run dev
```

打开终端里的地址就能边改边看。平时依赖没变，直接 `npm run dev` 就行。

## 写点东西

首页那两句话在 [site.ts](src/lib/site.ts) 的 `intro` 里。哪天不折腾订单簿了，记得改第二行。

写文章或者加项目，另开一个终端，挑一条跑。把 `hello` 或 `my-tool` 换成想用的文件名。

```sh
npm run new:blog -- hello
npm run new:project -- my-tool
```

- 文章在 `src/content/blog/hello.md`，日期已经填好了。本地预览时从博客列表点进去就行。
- 项目在 `src/content/projects/my-tool.md`。项目草稿不进列表，直接打开 `/projects/my-tool/` 看。

文件名会变成网址。标题随便改，简历里已经贴过链接的项目就别改文件名了。

只有明确写了 `draft: false` 才会发布。漏写这一行的文章和项目按草稿处理。写完跑一次 `npm run build`，再用 `npm run preview` 看看。推到 `main` 后，GitHub Actions 会自动发布。[部署记录在这里](https://github.com/zhw-233/zhw-233.github.io/actions/workflows/pages.yml)。

**私人草稿、附件和开发笔记都放在仓库外。** 公开仓库里能看到提交过的原文和历史版本。`public/` 里的文件会直接复制到网站，包括草稿引用的图片。开发服务器能预览草稿，只在本机使用。

## 日常维护

和 AI 一起改小站时，先看 [协作约定](AGENTS.md)，需要了解模块联动和验证方法时再看 [架构说明](docs/architecture.md) 和 [验证手册](docs/verification.md)。遇到 Bug，先查 [Bug 记录](docs/bugs.md)，有同样的问题就接着记。修好后把原因、改动和验证结果补上，下次可以照着复查。

查依赖更新用 `npm outdated`，连同间接依赖一起看就加上 `--all`。小站在 [package.json](package.json) 里写的是固定版本，所以 `Current` 和 `Wanted` 一样时，也可以看看 `Latest`。锁文件有变化就重新跑 `npm ci`，再依次跑 `npm audit`、`npm test` 和 `npm run build`。

## 备忘

<details>
<summary>首页放什么，项目名边上的「开发中」在哪改</summary>

[site.ts](src/lib/site.ts) 里的 `home` 控制首页显示几条，默认是两个项目、三篇文章。

项目按 `order` 从小到大排，默认是 100。放不下的项目可以点「全部项目」进去看。[Nasdaq ITCH Replay](src/content/projects/nasdaq-itch-replay.md) 的文件开头有这么几行。

```yaml
order: 1
icon: chart
homeSummary: 用 C++20 回放历史行情。
status: 开发中
```

`status` 就是项目名旁边圈起来的几个字。哪天写完了，把这行删掉就行。

文章和项目都可以写 `homeSummary`，只在首页显示。省略时首页沿用 `summary`。列表、详情页和分享图始终用 `summary`。

文章按 `date` 从新到旧排。日期写到明年也会直接发出去，想晚点发就留着 `draft: true`。还没写第一篇时，Astro 会提示 `blog` 为空，首页也会先藏起「最近文章」。

文章末尾的「上一篇」指向更早的文章，「下一篇」指向更新的文章，只包含公开文章。详情页的更新日期取自最近一次修改文件内容的 Git 提交，只改文件名或权限不会刷新日期。更新日期晚于发布日期时才显示，不影响排序。

模板使用 YAML，也可以用 `+++` 包住 TOML 格式的文章信息。`date` 和 `updated` 都按 `YYYY-MM-DD` 填写，可加引号。手动指定更新日期时，YAML 写 `updated: 2026-12-20`，TOML 写 `updated = 2026-12-20`。

同一个列表里有两个不同的 `category` 就能按分类筛选。文章还可以加 `tags`。正文写到第二个 `##` 标题，详情页就有目录了。

把鼠标移到正文的二至六级标题上，点旁边的链接图标就能复制这一节的网址。手机上图标直接显示，也可以用 Tab 键选中。复制的链接不带查询参数。

标题和页面导航的 ID 重名时会自动避开。比如 `main()` 通常会得到 `#section-main`。只含表情的标题也会分配锚点，写站内链接时可以直接复制标题旁的网址。

[新建脚本](scripts/new-entry.mjs)只接受小写字母、数字和连字符，`index` 留给列表页，重名不会覆盖。具体写法可以翻[文章模板](templates/blog.md)、[项目模板](templates/project.md)和[字段定义](src/content.config.ts)。

</details>

<details>
<summary>插图、附件和源码链接</summary>

图片放在 `public/media/`，附件放在 `public/files/`。正文里的路径从 `/` 开始写，部署到子目录时 Astro 会补上前缀。点击文章或项目正文里的图片可以放大，按 Esc、点图片或右上角的关闭按钮退出。带链接的图片仍按原链接跳转。

```md
![书桌上的小白猫](/media/desk.webp)
[ImgShift-Tool](/projects/imgshift/)
```

文件开头两个 `---` 之间的路径则写成 `media/desk.webp`，开头不加 `/`。

- 首页和项目页用同一张小图。`icon` 默认是 `code`，还可以选 `chart` 和 `image`。有封面就优先用 `cover.path` 和 `cover.alt` 指定的图和说明。
- 项目用 `stack` 列技术栈，`repo` 填 GitHub 等代码仓库的完整网址。提供源码包的话，把文件路径填在 `sourceDownload` 里。
- 想对比压缩前后的图片，填上 `comparison.original`、`comparison.compressed` 和 `comparison.alt`。详情页会算出两张图的大小，还能来回切换。没单独设封面时用压缩后的图。

分享链接时用的图会在构建时自动生成，和正文里的项目封面分开。公开文章和项目各有一张 1200 × 630 的 PNG，比如 [ImgShift-Tool 的分享图](https://zhw-233.github.io/share/projects/imgshift.png)。本地预览时打开 `/share/projects/imgshift.png` 就能看，博客把 `projects` 换成 `blog`。草稿不生成分享图。

[生成脚本](src/lib/share-image.ts)用头像、首页插画和[手绘底图](src/lib/share-paper.svg)排版。标题和摘要太长时只在图上省略末尾。霞鹜文楷随 `jiki-fonts` 安装，只在构建时使用。

</details>

<details>
<summary>改页面和配色时常翻的文件</summary>

[首页](src/pages/index.astro)管排版，[entries.ts](src/lib/entries.ts)管排序和草稿。[项目](src/components/ProjectRow.astro)和[文章](src/components/PostRow.astro)在列表里的样子分开改，[分类筛选](src/components/EntryList.astro)和[详情页](src/layouts/EntryLayout.astro)两边共用。

导航和页脚在 [SiteLayout](src/layouts/SiteLayout.astro)。改颜色和字体看 [tokens.css](src/styles/tokens.css)，改页面宽度看 [global.css](src/styles/global.css)，正文和代码高亮在 [prose.css](src/styles/prose.css)。

[猫爪方格纸](src/components/PaperBackground.astro)和正文共用 `--shell-width`，猫爪和纸飞机只放在两侧留白里。屏幕宽度不超过 680px 时收起装饰。文章、项目详情和 404 页只留淡淡的边缘方格。

打开首页，名字下方的蓝线会一笔画出来。隔了半小时再来，如果页面上有猫爪，就能看见六个小脚印依次落在方格纸上。马上刷新，猫不会再走一趟。

在首页或项目列表，把鼠标移到 Nasdaq ITCH Replay 上，放大镜会沿着行情线挪一格。移到 ImgShift-Tool 上，两张照片会轻轻错开再合上。用 Tab 键选中项目也能看到。系统开启「减少动态效果」时，这些手绘图和签名都保持静止。

访客当地时间凌晨 0 点到 5 点打开首页，会看到[深夜星空](src/components/NightSky.astro)和打瞌睡的猫娘。手动选过的配色优先。白天可以在首页网址后加 `?night=1` 试看深色夜景，不改保存的配色。

[来访记录](src/components/VisitMemory.astro)只存在当前浏览器的本地存储里，按站点路径分开。首次访问记下公开内容的版本，之后有新增或修改就会在列表标出来，点开对应页面后消失。间隔半小时再访问，首页会显示上次到访时间。没读完的长文会留一个书签，点「继续读」回到原来的百分比。读完、文章有改动或下架后，书签自动失效。

[头像](public/favicon.png)和[首页插画](public/media/desk.webp)里是同一只猫娘，两张图都用图像生成工具做的。[项目小图](src/components/ProjectSketch.astro)和[界面图标](src/components/Icon.astro)用的是 SVG。西文字体 [Geist](public/licenses/Geist-OFL.txt) 随网站一起加载。

单按 Alt（Mac 上的 Option）或点页脚「透视」，可以查看标出的组件尺寸、内边距、间距和当前配色。鼠标移到组件上或按 Tab 切换，点击会打开 GitHub 上的源码。手机上先点组件，再点面板里的文件名。按 Esc、再按一次 Alt 或点关闭按钮退出。网址后加 `?inspect=1` 可以直接进入透视模式。

[透视组件](src/components/PageInspector.astro)读取元素上的 `data-source`。新组件写成 `data-source="components/ProjectRow.astro"` 这样的相对路径，省略 `src/`。源码链接指向 [site.ts](src/lib/site.ts) 里 `repository` 对应的 `main` 分支，本地新增的文件要等发布后才能在 GitHub 上看到。

</details>

<details>
<summary>评论区和 Giscus</summary>

本地和拉取请求里看到的是离线预览，登录按钮点不了。线上点击「加载评论」才会连接 Giscus，从 GitHub 登录返回时会自动接着加载。留言和 GitHub 用户名会公开显示在 [GitHub Discussions](https://github.com/zhw-233/zhw-233.github.io/discussions)。[Giscus 隐私说明](https://github.com/giscus/giscus/blob/main/PRIVACY-POLICY.md)

草稿没有评论区。单独关掉某一页的评论，加一行 `comments: false` 就行，原来的讨论还在。

评论按文件名找，项目和博客分开算。比如 `projects/imgshift` 和 `blog/imgshift` 是两条讨论。如果给 `imgshift.md` 改了名，在新文件里写上 `commentId: imgshift` 就能接回原来的评论。有子目录就保留子目录，省掉类型前缀和 `.md`。

以后要重新接 Giscus，记得这几件事。

1. 在仓库里开启 Discussions，建一个叫 `Comments` 的公告分类，装好 [Giscus](https://github.com/apps/giscus)。
2. 在 [Giscus 配置页](https://giscus.app/zh-CN) 选好仓库和分类。把生成的 `data-repo-id` 和 `data-category-id` 分别存到仓库 **Settings → Secrets and variables → Actions → Variables** 下的 `PUBLIC_GISCUS_REPO_ID` 和 `PUBLIC_GISCUS_CATEGORY_ID`。这两个 ID 会写进网页，别填个人令牌。少了任意一个，正式站就不显示评论区。
3. 换域名时同步改 [giscus.json](giscus.json) 的 `origins`，只填协议和域名。换托管服务时，记得允许 `https://giscus.app` 跨域读取主题 CSS 和字体。

[评论组件](src/components/Comments.astro)负责切换[浅色](src/styles/giscus-light.css)和[深色](src/styles/giscus-dark.css)。两套主题共用 [giscus.css](src/styles/giscus.css)，本地和线上的输入框共用 [comment-box.css](src/styles/comment-box.css)。

</details>

<details>
<summary>构建没过，或者要重新部署</summary>

先跑 `npm test`，再跑 `npm run build`。[检查脚本](scripts/check-site.mjs)会检查站内链接、锚点、分享图、下载文件、空白或重复的页面 ID 和重复的评论 ID。启用 Giscus 的页面还会检查浅色和深色主题的样式文件。

构建目录里有隐藏文件、符号链接，或 `public/` 里有未被公开页面引用的文件时，检查会阻止部署。只由 CSS 引用的素材可以放在 `src/` 下让 Astro 打包。确认要单独公开的文件可以列在检查脚本的 `standaloneFiles` 里。

[发布流程](.github/workflows/pages.yml)从 GitHub Pages 读取 `SITE_URL` 和 `BASE_PATH`。仓库的 **Settings → Pages → Source** 选 **GitHub Actions**。推送到 `main` 后，检查通过就会发布 `dist/`。手动重跑可以去 **Actions → Portfolio Pages → Run workflow** 选 `main`。

拉取请求只在 `/preview/` 下构建和检查。要在本机复现同样的路径，两条命令都要带上前缀。

```sh
BASE_PATH=/preview/ npm run build
BASE_PATH=/preview/ npm run preview
```

[Astro 配置](astro.config.mjs)里有站内链接和内容安全策略。`repo` 只收 HTTP 或 HTTPS 网址，正文还可以用 `mailto:` 和 `tel:`。[初始配色脚本](src/lib/initial-theme.js)由 Astro 加到页面头部，生成脚本哈希。构建时会检查内容安全策略是否排在脚本前面。

[package.json](package.json) 里给 `svgo@4.1.0` 单独指定了 `css-select` 和 `css-what` 的版本，让构建用上修复过的 `domutils` 和 `css-what`。升级 SVGO 后，用 `npm ls svgo css-select domutils css-what` 和 `npm audit` 确认上游已经包含修复，再删掉对应的覆盖。

</details>

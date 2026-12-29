# dsh-plugin-seasonal-accents

为 **DeepSeek Harness（dsh）** 的 Composer 输入框加一层会呼吸的四季点缀：春樱、夏萤、秋叶、冬雪，四种各自的粒子物理、飘落轨迹、SVG 顶部边饰与明暗两套配色。它把已经验收的零依赖核心 [`seasonal-accents`](../README.md) 做成一个可安装、可配置、可完全卸载的 **客户端 UI 插件**；插件层只做适配，不改核心 `src/` 与 `dist/` 的既有行为。

![DeepSeek Harness 深色首页 · 春樱与隐藏点缀按钮](docs/screenshots/06-home-spring-hover.png)

| 浅色 · 冬雪与设置面板 | 深色 · 设置面板与主题联动 |
| --- | --- |
| ![浅色首页](docs/screenshots/00-home-initial-light.png) | ![深色宿主设置页](docs/screenshots/04-settings-host-dark.png) |

| 真实输入框打字抖落 | 英文界面与语言跟随 |
| --- | --- |
| ![打字抖落](docs/screenshots/07-home-spring-typed.png) | ![English settings panel](docs/screenshots/09-settings-english.png) |

> 以上均为在隔离 profile 中真实运行 dsh 0.3.0-rc.4 Web UI 后截取的页面，不是设计稿；16:9 封面 [`preview.png`](preview.png) 裁自同一组真实截图。完整证据见 [`docs/real-dsh-e2e-report.json`](docs/real-dsh-e2e-report.json) 与 [`docs/real-dom-lifecycle-report.json`](docs/real-dom-lifecycle-report.json)。

---

## 1. 核对到的宿主规范（dsh 0.3.0-rc.4）

实现前核对了本机安装的真实模块与运行时：`dsh --version` → `0.3.0-rc.4`；`@deepseek-ai/dsh-client-ui-slots`、`@deepseek-ai/dsh-client-ui-settings`、`@deepseek-ai/dsh-cordis-runner` 等模块的 `package.json` 均为 `0.3.0-rc.4`；并实际把插件装进隔离 dsh profile 验证了页面行为。

| 方面 | 本机 0.3.0-rc.4 的真实约定 | 本插件的对应实现 |
| --- | --- | --- |
| 清单（`package.json`） | `dsh.manifestVersion: 1`；`dsh.bundle.patch` 指向 bundle patch 文件；`dsh.client: { platform: "web", immediately: true, inject: [...] }`；客户端入口通过 `exports["./client"]` 暴露 | `dsh.bundle.patch: "./cordis.patch.yml"`；`dsh.client.immediately: true`；`inject` 声明 `@deepseek-ai/dsh-client-ui-slots`（+ `…-ui-settings`）；`exports["./client"] → ./client.js` |
| bundle patch（`cordis.patch.yml`） | 顶层为 `- insert:` 列表，每项 `{ id, name }` | `- insert: [{ id: dsh-plugin-seasonal-accents, name: dsh-plugin-seasonal-accents }]` |
| 客户端加载（`client.js`） | 由宿主 `ModuleLoader` 以 **`window.__ModuleLoader__.load({ id, factory(require) })`** 注册；`factory` 返回模块导出对象（Cordis 客户端插件识别 `name` / `inject` / `apply`）；React 由宿主注入，通过 `require('react')` 获取 | `build.mjs` 生成 IIFE 形式 `client.js`；`src/factory.js` 导出 `name`、`inject: ['slots']`、`apply(ctx)`、`STORAGE_KEY`、`default`；不直接 import npm 包，无运行时依赖 |
| 宿主入口 | 插件包同时需要 Node 侧入口 `exports["."]`；纯前端插件可为无副作用 no-op | `index.js` 显式 no-op（`name` / `inject=[]` / `apply()`） |
| 设置区 slot | **`settings.section`**（list，owner 属性含 `close`）：注册项 `{ id, order, label }`，`label` 可返回本地化后的字符串；返回注销函数 | `ctx.slots.inject('settings.section', () => ctx.slots.register({ id:'seasonal-accents', order:36, label:() => t('nav.title') }, Section))`；外层用 `ctx.effect` 持有 |
| 设置区图标 slot | **`settings.section.icon`**（list）：与 section 同 `id` 配对，组件渲染 20px 单色图标 | 同名 `id: 'seasonal-accents'`、`order: 36`，`SeasonIcon({ size })` 用 `currentColor` 绘制四瓣花 |
| 界面国际化 | 宿主 `ctx.locale.getLocale()` 返回 `{ active: 'zh-CN' \| 'en' }`（实际值随语言切换改变）；`ctx.on('locale/change', …)` 通知；页面 `html[lang]` 同步 | `src/i18n.js` 先读 `ctx.locale`，不可用时回退 `document.documentElement.lang`；监听 `locale/change`，组件订阅刷新；`locale/zh.json` / `locale/en.json` 提供目录标题与描述（不依赖未定义的宿主翻译函数） |
| 宿主主题标记 | 宿主在真实页面写的是 **`html[data-ds-theme-source="system\|light\|dark"]`**、**`body[data-ds-dark-theme]`**（深色存在该属性），不是 `data-theme` | `src/runtime.js` 的 `createThemeBridge` 监听这些属性；仅当页面没有显式 `data-theme` 时，把解析出的实际明暗写到 `body[data-theme]` 供核心使用，并在停用时恢复原值；不抢其他代码的主题控制权 |
| Composer DOM | 真实首页/会话页的输入卡片带 **`[data-composer-card]`**，输入区带 **`[data-composer-input]`**；哈希类名（如 `GRgSLq_card`）随构建变化，不可依赖 | `findComposerTarget(doc)` 只查询 `[data-composer-card]` 与可见输入元素；不给 Host 加结构性样式，只用 `position: relative` + `sa-host` 类，并动态应对 className 被 React 重写 |
| 样式注入约定 | 每个插件只应注入一个 `<style data-plugin="<pkg-name>">`，卸载时移除 | 单个 `<style data-plugin="dsh-plugin-seasonal-accents" data-seasonal-accents="stylesheet">`；`data-sa-refs` 引用计数防重复挂载/热重载堆叠，最后一个 effect 释放时移除 |
| CLI 校验 | 本机 `dsh plugin` 仅把参数透传给 profile 的 pnpm（`add` / `remove` / `why` …），**没有 `dsh plugin validate` 子命令** | 以真实已安装插件的 manifest/patch 结构和真实运行时加载为准，并提供 `npm run validate`（92 项静态检查，含清单字段、导出、CSS 前缀、包体不含 token/临时路径等）作为可重复校验 |

> `ctx.slots.register(...)` 的注销函数和 `ctx.on(...)` 的 disposer 都直接交给 `ctx.effect` 管理；`apply(ctx)` 不保留模块级单例，重复挂载/停用不会泄漏。

---

## 2. 功能

- **自动挂载**：找到真实 Composer 时把核心以 `composer` 布局挂到卡片上（顶部 SVG 边饰 + 粒子 + 打字抖落 + 悬停“隐藏点缀”按钮）；即使宿主的 React 重渲染重写 `className`，也会自动补回 `sa-host`，悬停按钮保持可用。
- **全屏降级**：找不到 Composer（首页未加载出输入框、宿主 DOM 升级、路由切换瞬态）时不抛错，自动以 `pointer-events: none` 的全屏固定 Canvas + 浮动“隐藏点缀”按钮运行；发现 Composer 后按“先 `destroy()` 旧实例，再建新实例”重新挂载。
- **设置面板**：`设置 → 季节性点缀` 中提供：
  - 模式：`自动（按日期）` / `手动指定` / `关闭`（自动切手动保留当前激活季；点任一季节卡立即进入手动指定）；
  - 季节：`春樱` `夏萤` `秋叶` `冬雪`，带手绘 SVG 图标、日期区间、当季徽标与所选高亮；
  - 配色主题：`跟随系统` / `浅色` / `深色`（`跟随系统` 时跟随宿主明暗）；
  - 粒子密度：`0.25× – 1.5×` 连续滑块，键盘可操作；
  - 互动开关：`输入框顶部装饰` / `打字抖落互动` / `悬停快捷隐藏按钮`；
  - 操作：`立即抖落预览`（最多 60 粒 / 120 ms 节流 / `prefers-reduced-motion` 下禁用并提示）、`恢复默认`；
  - 状态区：实时显示 `运行中 · 冬雪` / `已关闭` / `等待 Composer` 与 `当前承载 · 输入框局部` / `全屏视口` / `—`。
- **持久化**：7 个配置字段（`mode, season, theme, density, composerEdge, typingBurst, showHideButton`）存入 `localStorage['dsh.seasonalAccents']`，与核心共用键，刷新/重启后原样恢复。非法值在读取时清洗（模式/季节/主题白名单、密度 clamp 到 `[0.25, 1.5]`），`localStorage` 不可用也不报错。
- **主题与无障碍**：浅底/深底各有一套粒子调色板；`prefers-reduced-motion: reduce` 时核心自动隐藏 Canvas、停止 `requestAnimationFrame` 与打字抖落，仍保留静态 SVG 边饰与设置面板操作；没有 Canvas 时也能正常预览设置。
- **零运行时依赖**：`client.js` 自带全部核心代码与 CSS，只从宿主拿 `react`；`peerDependencies` 里的包全部 optional，仅用于声明兼容范围。

---

## 3. 文件结构

```text
plugin/
├─ package.json                  # 插件清单：dsh.bundle.patch / dsh.client / exports / 可选 peers
├─ cordis.patch.yml              # bundle patch（insert 客户端插件声明）
├─ index.js                      # Node 侧入口：显式 no-op
├─ client.js                     # 构建产物：唯一被宿主加载的浏览器 bundle（内嵌核心 + 适配层）
├─ icon.svg                      # 36×36 目录/列表图标（实际显示按宿主 slot 尺寸缩放）
├─ preview.png                   # 16:9 真实页面预览图
├─ src/
│  ├─ factory.js                 # 客户端入口：样式单例/引用计数、runtime、locale、两个 slot
│  ├─ runtime.js                 # Composer 查找/防抖监听/重建、主题桥、配置读写、降级、预热
│  ├─ settings-panel.js          # 设置面板与图标的 React 组件（仅用宿主注入的 require('react')）
│  ├─ i18n.js                    # 中英双语字典与宿主 locale 订阅
│  └─ app.css                    # 仅使用 .sa- 前缀的适配器与面板样式（核心 CSS 构建时拼接）
├─ scripts/
│  ├─ build.mjs                  # 把 ../dist/seasonal-accents.esm.js 的 preamble 原样内嵌 + 拼接源码/CSS
│  └─ validate.mjs               # 92 项静态自检（清单、bundle 结构、CSS 作用域、产物完整性、无泄露）
├─ locale/{zh,en}.json           # 插件目录的本地化标题与描述
├─ test/
│  ├─ i18n.test.mjs              # 词典完整性 / 回退 / 宿主 locale 订阅
│  ├─ runtime.test.mjs           # 配置清洗、主题解析、Composer 查找、降级、重绑、手动保留当季、防抖清理、destroy 等
│  ├─ bundle.test.mjs            # 产物在伪 DOM/伪宿主中的挂载/样式引用计数/清理/双 slot
│  └─ browser/
│     ├─ real-dom-lifecycle.mjs  # 可选：在真实 Chromium 中加载真实 bundle，验证完全可逆与降级（18 项）
│     └─ real-dsh-e2e.mjs        # 可选：在隔离的真实 dsh Web UI 中跑完整交互（51 项）
├─ docs/
│  ├─ real-dsh-e2e-report.json   # 最近一次真实 dsh E2E 的逐项结果（51/51，errors=0）
│  ├─ real-dom-lifecycle-report.json # 最近一次真实 DOM 生命周期/可逆性结果（18/18）
│  └─ screenshots/               # 上述真实页面截图（中文浅/深、关闭态、打字抖落、英文、重载恢复等）
├─ README.md
├─ CHANGELOG.md
└─ LICENSE                      # MIT
```

核心模块 `../src/**`、`../dist/**`、`../demo/**` 未在本期插件封装中改动；`client.js` 由构建脚本从已验收的 `dist` 产物内嵌生成，**不要手工编辑**。

### 工作方式（薄适配层）

1. `factory.js` 的 `apply(ctx)` 在六个 `ctx.effect` 中依次登记：样式注入 → 运行时 start → 宿主 locale 订阅 → locale 引导同步 → `settings.section` → `settings.section.icon`。每个 effect 的 disposer 由 Cordis 在停用时逆序调用。
2. `runtime.js` 启动后先尝试 `findComposerTarget(document)`：有 Composer 就调用核心 `createSeasonalAccents({ composerEl: card, inputEl, ... })`，采用 `composer` 布局；否则调用核心的 `viewport` 布局（`document.body` + 浮动隐藏按钮）。核心负责 Canvas、SVG 边饰、粒子、计时器、事件监听和自身销毁。
3. 一个防抖 `80 ms` 的 `MutationObserver` 观察宿主 DOM 的子树与 `data-composer-card`/输入相关属性变化（不观察由本插件创建节点所在子树的全部属性，避免自触发循环）；每次对账时若 Composer 变更，先 `destroyController()`（同时断开它的 `hostObserver`）再建控制器；找不到就切到 viewport。另有一个观察当前卡片 `class` 属性的轻量 `hostObserver`，在 React 重写 `className` 后只补 `sa-host`，不动宿主已有类。全部在 `runtime.stop()` 中断开并恢复。
4. `updateConfig(patch)` 先与当前配置合并、`normalizeConfig` 清洗，再交给核心 `controller.updateConfig`，随后写 `localStorage` 并发布界面快照；`resetConfig()` 重新加载默认值。自动→手动且未显式指定季节时保留当前激活季（例如 12 月默认冬雪，切到手动仍是冬雪）。
5. `createThemeBridge` 在 `html` 与 `body` 上观察 `data-theme`、`data-ds-theme-source`、`data-ds-dark-theme`，把宿主明暗同步为 `body[data-theme]` 给核心的 `theme: 'auto'` 读取；若其他代码已设显式 `data-theme` 则不抢写。停止时只恢复自己写过的值。
6. 设置组件只通过 `props.ctx` 使用 `React`（`require('react')`），状态由 runtime 的订阅快照驱动，不依赖任何未文档化的内部模块或哈希类名。

---

## 4. 安装、启用、调试、卸载

### 环境

- DeepSeek Harness **0.3.0-rc.4**（Web 客户端界面；真实页面验证即在此版本）。
- 仅在本地构建/测试时需要 Node.js ≥ 20；插件运行本身不需要 Node 侧依赖。
- 本包使用 pnpm 布局的 profile 管理（dsh 自带 `dsh plugin` 透传 pnpm）。不把依赖装进项目，也不需要全局安装任何包。

### 先在一个隔离 profile 里安全试用（推荐，与真实账号/配置隔离）

以下命令在仓库根目录的 PowerShell 中执行（`$dsh` 替换为本机 `dsh.cmd` 的实际路径，桌面版位于安装目录 `resources\runtime\cli\bin\dsh.cmd`）：

```powershell
$dsh = 'C:\Program Files\DeepSeek Harness\resources\runtime\cli\bin\dsh.cmd'  # 按实际安装目录调整
$env:DSH_HOME = Join-Path $env:TEMP 'sa-dsh-home'   # 关键：独立 DSH_HOME，不碰你日常 profile
& $dsh plugin --profile web add "file:C:/Users/LENOVO/.gemini/antigravity/scratch/seasonal-accents/plugin"
& $dsh --profile web --no-open --host 127.0.0.1 --port 17861
```

启动后按终端打印的带 token 本地 URL 在浏览器打开（token 不要发到公开渠道）。首次进入会看到预览说明/登录引导，关闭后即可在首页看到输入框顶部的雪花边饰与粒子；打开 `设置`（左下账号菜单 → 设置）即可看到「季节性点缀」一节。验证完成后 `Ctrl+C` 停止即可，隔离 profile 在 `$env:TEMP\sa-dsh-home`，可整个删除。

> 本仓库的真实 DSH E2E 就是在这样的隔离 `DSH_HOME` + `web` profile 中运行的。

### 日常 profile 的本地加载/安装（需你手动确认后执行）

`dsh plugin` 的 `--profile` 名称按你实际使用的 profile 填。桌面集成通常在退出桌面客户端后执行或按客户端提示重启使插件生效：

```powershell
# 先关闭正在运行的 DSH 桌面端，然后：
& $dsh plugin --profile <your-profile> add "file:C:/Users/LENOVO/.gemini/antigravity/scratch/seasonal-accents/plugin"
# 重新启动 DeepSeek Harness（或从插件页重新加载）
```

安装后可在“插件”页/设置页确认：
- 设置弹窗左侧出现带四瓣花图标的 **季节性点缀**（英文界面为 **Seasonal Accents**）；
- 首页/会话页的 Composer 顶部出现季节 SVG 边饰、Canvas 粒子和输入时的抖落；鼠标悬停时右上角出现「隐藏点缀」；
- 点击“关闭”或取消相关开关，输入框立刻恢复清爽。

### 启用 / 停用 / 热重载

- 插件由 DSH 插件机制加载：`apply(ctx)` 的全部副作用都挂在 `ctx.effect` 上；插件被停用、卸载或热重载时，Cordis 逆序执行清理：断开设置 slot 与 locale 监听 → 停止 runtime（销毁当前控制器、断开全部 Observer、定时器、`requestAnimationFrame`、事件监听，恢复它改过的 `body[data-theme]` 与宿主节点 `position`/`sa-host` 类）→ 移除唯一 `<style data-plugin>`。
- 在真实 DOM 中由 [`test/browser/real-dom-lifecycle.mjs`](test/browser/real-dom-lifecycle.mjs) 验证：卸载后 `.sa-*` 节点/类、样式标签、`requestAnimationFrame`、`setInterval`、`MutationObserver`、事件监听数量全部归零，且宿主原 `className` 保留、内联 `style` 清空；重挂载后仍干净单份。

### 卸载

```powershell
# 桌面端退出后：
& $dsh plugin --profile <your-profile> remove dsh-plugin-seasonal-accents
# 重新启动 DSH
```

移除后不会残留样式或 DOM 节点。插件的季节性设置存在 `localStorage['dsh.seasonalAccents']`，卸载默认不会清除它；重新安装后原设置会回来。要彻底清空，可在开发者工具 Console 中执行 `localStorage.removeItem('dsh.seasonalAccents')`，或点面板里的「恢复默认」。

### 调试

- 打开 DSH DevTools（桌面端按实际版本提供的开发者工具入口），查看 `style[data-plugin="dsh-plugin-seasonal-accents"]`（应只有一个，`data-sa-refs="1"`）、`.sa-host`、`canvas.sa-canvas`、`.sa-cap`、`.sa-settings`。
- 日志：插件出错只走 `console.warn('[seasonal-accents] …')`，不会阻断宿主。真实 E2E 断言全程无 `console.error` / `pageerror`。
- 读取当前配置：`JSON.parse(localStorage.getItem('dsh.seasonalAccents'))`。
- 用系统「减少动态效果」或 DevTools 的 `Emulation: prefers-reduced-motion: reduce` 验证：Canvas 停、状态显示「已暂停」，面板/静态边饰仍可用。
- 手动触发 E2E：见下一节的可选脚本；`SA_DSH_URL` 只从环境变量读取，不会被写入报告。

---

## 5. 构建与验证

### 5.1 插件目录

```powershell
cd plugin
npm run build       # 由 ../dist 的 ESM/CSS + src/*.js + src/app.css 生成 client.js
npm run validate    # 92 项静态检查
npm test            # validate + 22 个依赖为零的单元测试（node:test）
npm pack --dry-run  # 核对最终 npm 包文件清单（不联网、不发布）
```

当前产物（确定性构建，重复构建字节一致）：

- `client.js`：**181,557 bytes**，`sha256 = 71b0af6699d4a82d302bb9dc3df55bc1c9a42f44d16e77c997bcf653d66fd4a4`
- 内嵌已验收核心 ESM preamble **90,658 bytes** + 核心 CSS **3,520 bytes** + 适配层 CSS **21,132 bytes**
- `npm run validate`：`[validate] OK — 92 static checks passed`；CSS 选择器作用域：`plugin=123, core=19`

### 5.2 根目录核心回归

```powershell
cd ..
npm run typecheck   # tsc --noEmit
npm test            # 构建产物一致性 + 23 个核心单测（node --test tests/*.test.mjs）
```

插件封装未修改核心的 `src/` 与 Demo；根目录 `npm test` 的 `pretest` 会按未改动的源码重建 `dist/`，重建产物尺寸与验收基线逐项一致（ESM 90,658 B / global 94,883 B / CSS 3,520 B）。

### 5.3 真实 DOM 可逆性测试（可选，18 项）

[`test/browser/real-dom-lifecycle.mjs`](test/browser/real-dom-lifecycle.mjs) 在真实 Chromium（Edge headless）里对抗一个最小 Composer fixture 加载**真实的 `client.js` 打包产物**，包装并计数 `requestAnimationFrame` / `setInterval` / `setTimeout` / `MutationObserver` / `addEventListener`，用模拟 Cordis ctx 触发挂载与清理：

- Cycle A：挂载 → 检查 6 个 effect、双 slot、样式单例、局部挂载、活跃资源 → 重写 `className` 验证 `sa-host` 自动补回 → 逆序 dispose → 全部归零、无 `.sa-*` 残留、宿主 class 保留、inline style 清空；释放后输入不再产生 rAF。
- Cycle B：同页 `apply` 二次挂载 → 移除 Composer → 防抖后自动降级为 `body` 下 `position: fixed; pointer-events: none` 的视口 Canvas + 浮动隐藏按钮 → dispose 全部归零（含 `setTimeout`、事件监听、Observer、slot、locale 监听）。

运行需要 `playwright-core`（不在 package.json 依赖里；可全局或临时目录已有）和 Chromium 内核浏览器：

```powershell
$env:SA_PLAYWRIGHT_DIR = '<含 node_modules/playwright-core 的目录>'  # 省略则从当前目录解析
# 可选：$env:SA_BROWSER_PATH = 'C:\Program Files\...\chrome.exe'
node test/browser/real-dom-lifecycle.mjs
# 默认写 docs/real-dom-lifecycle-report.json（可用 SA_E2E_REPORT_DIR 改到别处）
```

本次结果：**18/18 PASS**，0 page error；报告见 [`docs/real-dom-lifecycle-report.json`](docs/real-dom-lifecycle-report.json)。临时运行若不想覆盖仓库报告，可设 `SA_E2E_REPORT_DIR`。

### 5.4 真实 dsh E2E（可选，51 项）

[`test/browser/real-dsh-e2e.mjs`](test/browser/real-dsh-e2e.mjs) 对一个装有本插件的隔离 dsh `0.3.0-rc.4` web 实例做黑盒验证。它会在**新建浏览器上下文**中运行，并临时切换宿主的语言与明暗设置（结束恢复跟随系统）；**不要指向你的日常 profile**。

前置：按 §4 在隔离 `DSH_HOME` 中安装并启动 dsh；把终端打印的 URL 写入环境变量再运行：

```powershell
$env:DSH_HOME = Join-Path $env:TEMP 'sa-dsh-home'   # 建议保持隔离 DSH_HOME
# 另一个终端启动：dsh --profile web --no-open --host 127.0.0.1 --port 17861
$env:SA_DSH_URL = 'http://127.0.0.1:17861/?token=<本次启动打印的 token>'
$env:SA_PLAYWRIGHT_DIR = '<含 node_modules/playwright-core 的目录>'
$env:SA_E2E_SHOTS_DIR = Join-Path $env:TEMP 'sa-e2e-shots'          # 可选；避免覆盖 docs/screenshots
$env:SA_E2E_REPORT_PATH = Join-Path $env:TEMP 'sa-e2e-report.json'  # 可选；避免覆盖 docs 报告
node test/browser/real-dsh-e2e.mjs
```

覆盖场景（51 条断言）：

1. 首次加载：`client.js` 经真实 `ModuleLoader` 加载、`style[data-plugin]` 单例 `refs=1`、`<style>` 同时含核心与适配层 CSS；真实首页 Composer 找到 `.sa-host`（不依赖哈希类名）、`composer` Canvas 有实际非透明像素、SVG 边饰、隐藏按钮存在，局部 Box 尺寸合理；
2. 设置导航：中文导航/图标/面板标题；设置面板初始状态、运行状态与承载标签；各分区 aria 与说明；
3. 模式与季节：切手动保持冬雪（不跳春樱）、逐一点击四季更新 Canvas 调色板/边饰 class/状态/存储，秋季与冬季再次验证；关闭后 Canvas 隐藏、边饰隐藏、隐藏按钮消失，预览被禁用；恢复自动按日期回到冬雪；
4. 真实宿主主题：通过宿主「通用设置」切到深色，确认 `<html data-ds-theme-source="dark">`、面板颜色切换、`auto` 调色板随宿主；再切浅色/跟随系统；不修改核心而由 theme bridge 同步；
5. 面板控件：主题三选一（auto/light/dark 按钮 aria-pressed + 存储）、密度滑块键盘交互与 `1.5x` 数值/读屏标签、3 个开关逐一切换与恢复、`立即抖落预览` 触发粒子 alpha 增量且可访问名称/禁用态正确；
6. 真实输入链路：关闭面板、悬停真实 Composer 显示右上角「隐藏点缀」；隐藏按钮点击写 `mode: off`，隐藏按钮消失；重开面板同步为关闭；再次选秋季；在真实 `contenteditable` 输入中文句子后 Canvas alpha 像素由基线增加（证明 input 事件→核心 burst），无 unhandled error；
7. 持久化：设置 manual 秋叶 + 密度 1.25 后真实 `page.reload()`：`localStorage['dsh.seasonalAccents']` 逐字段保持、首页直接以秋叶暗色粒子挂载、重开面板恢复控件状态；
8. 语言：用宿主「通用设置 → 语言 → English」切换，`html[lang=en]`、我们的 nav 与面板切换英文且保留配置；切回中文后恢复；
9. 重置默认：面板 `恢复默认` 写回 `{mode:'auto', season:'spring', theme:'auto', density:1, 三开关均 true}`，可见 UI 同步（自动当前仍为冬雪）；关闭面板、宿主外观恢复跟随系统；全程 `errors=0`。

本次结果：**51/51 PASS，errors=0**；逐项结果与耗时见 [`docs/real-dsh-e2e-report.json`](docs/real-dsh-e2e-report.json)，精选截图在 [`docs/screenshots/`](docs/screenshots/)。

### 5.5 本次实际验证汇总

| 检查 | 结果 |
| --- | --- |
| 核心 `npm run typecheck && npm test`（根目录，23 个核心单测 + `pretest` 重建产物） | **23/23 PASS**，typecheck 通过 |
| 插件 `npm run build` | 成功，`client.js` 181,557 B，sha256 `71b0af66…d66fd4a4` |
| 插件 `npm run validate` | 92 项全部通过；CSS 作用域 plugin 123 / core 19 |
| 插件单元测试（`test/i18n.test.mjs`、`test/runtime.test.mjs`、`test/bundle.test.mjs`） | **22/22 PASS** |
| 真实 DOM 生命周期/可逆性测试 | **18/18 PASS**，0 error，无 `.sa-*`/style/observer/rAF/监听残留 |
| 真实隔离 dsh 0.3.0-rc.4 E2E | **51/51 PASS**，0 console/page error |
| `npm run prepack`（build + validate + unit tests） | 退出码 0；重建 `client.js` 字节与 sha256 保持上表一致 |
| `npm pack --dry-run` | 33 个文件，约 1.25 MB（含 `client.js`、源码、测试、`docs/` 报告与截图、`preview.png`） |
| 核心文件未被手工修改 | `src/` 未改；`dist/` 仅由 `pretest` 从同一源码重建，产物尺寸与验收基线一致；Demo 未改。未初始化 Git，变更范围通过文件清单与时间戳核对：仅新增 `plugin/` 与根 README 链接 |

---

## 6. 设计决策与限制

- **不直接打包 npm 依赖**：运行时只需要宿主提供的 React 与浏览器 Canvas 2D/SVG；所有核心代码与 CSS 已包含在 `client.js` 中，避免 profile 里装重依赖，也避免版本漂移。
- **核心零侵入**：`src/`、`dist/` 保持验收后的原样；所有 dsh 特定逻辑（slot、locale、config 清洗、主题桥、Composer 重绑）都在 `plugin/src/*`。
- **不依赖私有哈希类名/未文档化内部服务**：定位 Composer 只用真实 DOM 中可观察且语义化的 `data-composer-card`、`data-composer-input`；样式与主题只依赖真实页面属性（`data-ds-theme-source`、`data-ds-dark-theme`）并对其缺失安全回退。若宿主未来版本改掉这些属性，仍有 `prefers-color-scheme` / 视口降级兜底。
- **全屏降级不是主体验**：当 Composer 尚未挂载或路由切换瞬间，全屏 Canvas 会以 `pointer-events: none` 覆盖视口，输入可用后自动收敛到局部；不发散固定定位样式到宿主节点，避免改动宿主布局。
- **兼容范围**：`engines.dsh` 声明 `>=0.3.0-rc.4 <0.4.0`，实际页面只在 `0.3.0-rc.4` 上验证；其他版本（含后续 0.3 正式版）slot/主题约定可能变化，需回归后再放宽。核心零依赖模块本身仍可独立使用。
- **插件面板暴露四种内置季节**；核心支持的 `customPresets` 等高级能力继续通过核心 JS API 使用，不在 dsh 面板中扩展，以保持设置与 `localStorage` 字段精简。
- **不会自动写入你的真实 dsh profile**：本次仅安装到隔离临时 profile；日常 profile 的安装/停用需按 §4 手动确认（尤其桌面端需退出重启）。`dsh plugin validate` 在 0.3.0-rc.4 不存在，以真实加载 + 自检代替，已在正文说明。

---

## 7. License

MIT。见 [`LICENSE`](LICENSE)。

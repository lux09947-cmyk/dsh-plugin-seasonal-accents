# Changelog

本项目遵循 [Keep a Changelog](https://keepachangelog.com/zh-CN/1.1.0/) 的结构；当前版本 `0.1.0`。

## [0.1.0] — 2026-12-29

首个面向 DeepSeek Harness `0.3.0-rc.4` 的客户端插件版本。核心模块 `seasonal-accents` 的原 `src/`、`dist/` 保持不变，本包是薄适配层。

### Added

- **DSH 插件清单**：`package.json` 中的 `dsh.manifestVersion`、`dsh.bundle.patch`、`dsh.client`、`exports`、可选 peerDependencies；`cordis.patch.yml` 的 bundle insert；`index.js` 显式 no-op 宿主入口；中英 `locale/*.json` 目录元数据；36×36 `icon.svg` 与 16:9 真实页面 `preview.png`。
- **客户端 bundle 构建**：`scripts/build.mjs` 将验收后的 `dist/seasonal-accents.esm.js` preamble 原样内嵌、拼接核心 CSS 与适配层 CSS，并以宿主约定的 `window.__ModuleLoader__.load({ id, factory })` 形式产出单文件 `client.js`（零运行时依赖，仅向宿主 `require('react')`）。
- **Composer 适配器**（`src/runtime.js`）：基于 `[data-composer-card]` / `[data-composer-input]` 的可见 Composer 探测；局部挂载；Composer 缺失时自动切换为 pointer-events:none 的固定全屏 Canvas 与浮动隐藏按钮；防抖 MutationObserver 重绑且先销毁旧实例；`hostObserver` 应对宿主框架重写 `className` 后补回 `sa-host`；`data-ds-theme-source` / `data-ds-dark-theme` 到核心 `body[data-theme]` 的主题桥含所有权与恢复；本地 `localStorage['dsh.seasonalAccents']` 读写、7 字段清洗与 clamp；自动→手动保留当前激活季；生命周期可完全撤销。
- **设置面板**（`src/settings-panel.js` + `src/app.css`）：通过真实的 `settings.section` 与 `settings.section.icon` slot（`id: seasonal-accents`、`order: 36`）注册「季节性点缀 / Seasonal Accents」；中英双语；模式三态、四季卡片、主题三态、0.25×–1.5× 密度滑块、输入框顶部装饰 / 打字抖落互动 / 悬停快捷隐藏按钮三个开关、立即抖落预览、恢复默认、实时状态条与承载布局徽标。
- **双语文案**（`src/i18n.js`）：`zh` / `en` 两套词典与 `locale/change` 订阅，宿主 locale 服务不可用时回退 `html[lang]`。
- **可逆性设计**：单个 `<style data-plugin="dsh-plugin-seasonal-accents">` 经引用计数共享、随最后一个 effect 释放移除；`ctx.effect` 管理 runtime、locale 与两个 slot 的全部 disposer。
- **验证与文档**：`scripts/validate.mjs`（92 项静态检查）；`test/i18n.test.mjs`、`test/runtime.test.mjs`、`test/bundle.test.mjs`（22 个零依赖单测）；`test/browser/real-dom-lifecycle.mjs`（真实 Chromium 中验证完全清理与降级）；`test/browser/real-dsh-e2e.mjs`（隔离 dsh 0.3.0-rc.4 中 51 项真实交互）；报告 JSON、精选截图、`README.md`、MIT `LICENSE`。

### Verified

- 根目录核心：`npm run typecheck && npm test` → 23/23 通过；核心源与产物未改动。
- 插件：`npm run build` 成功；`npm run validate` → 92 项通过；插件单测 22/22。
- 真实浏览器生命周期：18/18，0 页面错误；卸载后无 `.sa-*` 节点、样式标签、rAF/定时器/Observer/事件监听/slot/locale 订阅残留。
- 真实隔离 dsh 0.3.0-rc.4：51/51，0 console/page error；覆盖挂载、设置面板、全部控件与主题/语言联动、真实输入爆发、刷新持久化、隐藏按钮和关闭态。

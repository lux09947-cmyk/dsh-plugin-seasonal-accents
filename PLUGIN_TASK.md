# 二期任务书：封装为 DeepSeek Harness (`dsh`) 插件

> 角色分工：**Antigravity** 负责架构指挥与 Code Review；**大肥鱼（DeepSeek Harness）** 负责编码实现。  
> 基础模块：`C:\Users\LENOVO\.gemini\antigravity\scratch\seasonal-accents`（已验收通过，23/23 单测）  
> 目标：把现有零依赖模块 `seasonal-accents` 封装成一个可安装、可卸载、可配置的 **DeepSeek Harness (`dsh`) 客户端 UI 插件包**（例如 `dsh-plugin-seasonal-accents`）。

---

## 1. 核心原则

1. **核心模块零侵入**：保持 `src/` 和 `dist/` 原有零运行时依赖的 `seasonal-accents` 包完整不变，插件层只做**薄封装（adapter）**。
2. **以当前宿主 `dsh` 实际版本 API 为准**：由于你（大肥鱼）就运行在 DeepSeek Harness 环境中，请优先依据当前安装版本的官方插件规范与真实 slot 名称实现（例如 `dsh.bundle`、`cordis.patch.yml`、`ctx.effect`、`ctx.slots` 等），**不要盲猜未验证的内部私有 API**。
3. **可逆副作用（Cordis 最佳实践）**：插件停用/卸载时，必须在 `ctx.effect` 的清理函数里彻底：
   - 调用 `controller.destroy()`
   - 移除注入的 `<style data-plugin="dsh-plugin-seasonal-accents">`
   - 注销所有 slot 注册、事件监听与 Observer

---

## 2. 建议目录结构

可以在当前仓库下新建 `plugin/` 子目录（或独立的同级包目录 `dsh-plugin-seasonal-accents/`，推荐前者方便一起维护）：

```text
seasonal-accents/
├─ src/ ...                       # 保持不变
├─ dist/ ...                      # 保持不变
└─ plugin/
   ├─ package.json                # 声明 dsh.bundle.patch 等插件清单字段
   ├─ cordis.patch.yml            # DSH bundle/patch 配置
   ├─ index.js                    # 插件入口（export name / inject / apply）
   ├─ client.js                   # 前端 UI 挂载适配器（注入样式 + 挂载控制器）
   ├─ settings-panel.js           # （可选但推荐）设置面板 slot 组件：模式/四季/主题/密度/开关
   └─ README.md                   # 安装、启用、调试、卸载说明
```

> 如果当前 `dsh` 版本要求单入口、TS 构建或不同的目录约定，请按真实规范调整，并在汇报中注明差异原因。

---

## 3. 插件功能要求

### 3.1 自动挂载与样式注入
- 在 `ctx.effect` 中动态注入 `dist/seasonal-accents.css` 内容（带 `data-plugin="dsh-plugin-seasonal-accents"`），避免重复注入；卸载时移除。
- **挂载目标策略**：
  - 优先寻找当前界面真实的 Composer 输入框容器与输入元素，挂载局部装饰（含顶部 SVG 边饰 + 打字抖落 + 悬停“隐藏点缀”按钮）。
  - 若找不到稳定的 Composer 容器（或宿主 UI 结构升级变化），**自动降级为全屏视口模式**（`pointer-events: none` + 浮动隐藏按钮），保证不报错、不遮挡交互。
  - 若宿主动态切换会话/重建 Composer DOM，通过轻量的 `MutationObserver`（注意防抖 + 卸载断开）或 `dsh` 提供的生命周期/slot 自动重绑，**始终先 `destroy()` 旧实例再建新实例**。

### 3.2 主题联动
- 保持 `theme: 'auto'`，自动跟随 DeepSeek Harness 的 `data-theme` 或 `prefers-color-scheme`。

### 3.3 配置面板 / 开关（如果宿主支持 `settings.section` 等 slot）
- 在设置页注册一个“季节性点缀”配置区，支持：
  - 模式：`自动（按日期）` / `手动指定` / `关闭`
  - 季节：`春樱` / `夏萤` / `秋叶` / `冬雪`
  - 主题：`跟随系统` / `浅色` / `深色`
  - 密度滑块：`0.25x ~ 1.5x`
  - 开关：`输入框顶部装饰`、`打字抖落互动`、`悬停快捷隐藏按钮`
  - 按钮：`立即抖落预览`、`恢复默认`
- 所有配置通过 `seasonal-accents` 已有 `localStorage`（建议独立键 `dsh.seasonalAccents`）持久化。

---

## 4. 评审与验收标准

1. **包清单合规**：`package.json` 的 `dsh.bundle` 与 `cordis.patch.yml` 格式符合当前 `dsh` 版本校验（若本机有 `dsh` CLI，请实际跑一次校验命令如 `dsh plugin validate`）。
2. **完全可逆**：启用 → 停用/卸载后，页面 DOM 中不残留任何 `.sa-*` 节点、`<style data-plugin="...">`、Observer 或 `requestAnimationFrame`。
3. **无侵入与降级**：找不到 Composer DOM 时不抛错、不白屏，自动走全屏视口模式。
4. **核心测试不回归**：根目录 `npm run typecheck && npm test` 仍保持全通过。
5. **清晰的安装文档**：`plugin/README.md` 写明如何在当前 DeepSeek Harness 中本地加载、测试、安装和卸载。

---

## 5. 完成后汇报

请简要汇报：
1. 你核对到的当前 DeepSeek Harness 插件机制/slot 名称与版本
2. 新增的文件清单与作用
3. 本地验证/校验结果（如 `dsh plugin validate`、实际加载测试或模拟测试）
4. 仍需用户手动确认的事项（如重启客户端或执行安装命令）

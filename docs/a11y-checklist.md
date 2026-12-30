# 无障碍检查清单

> 本文是无障碍检查项、走查 SOP 与记录格式的 owner；自动化门禁命令与执行时机以 `docs/上手指南.md` §8 为准，本地询盘联调环境见 [inquiry.md](../ops/deploy/cloudflare/inquiry.md)。上线前勾选入口见 [production-acceptance.md](production-acceptance.md) §3。

询盘表单已具备可见标签、必填标记、`aria-invalid` / `aria-describedby` 字段级错误关联、`role="alert"` / `role="status"` 状态播报、键盘操作与错误字段自动聚焦。本清单用于全站复核与后续回归。

## 通用清单

- [ ] 每页唯一 `<h1>`，标题层级不跳级。
- [ ] 语义化标签：`header` / `nav` / `main` / `section` / `footer` / `aside`。
- [ ] 跳转链接或页头导航可键盘到达，焦点顺序与视觉顺序一致。
- [ ] 交互元素有可见焦点样式（`:focus-visible`）。
- [ ] 链接文本可独立表意，避免「点击这里」。
- [ ] 颜色对比度达到 WCAG AA（正文 4.5:1，大字 3:1）。
- [ ] 图片有准确 `alt`；纯装饰图 `alt=""`。

## 表单

- [ ] 每个输入有 `<label for>` 关联。
- [ ] 必填项用 `*` 标记并在文案中说明。
- [ ] 错误提示关联到具体字段（`aria-invalid` + `aria-describedby`）。
- [ ] 提交中 / 成功 / 失败状态可被读屏播报（`aria-live`）。
- [ ] 失败后保留已填内容并提供重试。
- [ ] 触控目标 ≥ 44px（移动端）。

## 响应式

- [ ] 1440 / 1024 / 390 / 360px 无横向溢出。
- [ ] 1024px 以下侧栏回到常规流，不遮挡内容。
- [ ] 表格在窄屏有可读方案，不强制横向滚动才能获取核心信息。

## 自动化与人工边界

自动化基线以 `package.json` 与测试代码为准，不在此固化数量（命令与执行时机见 `docs/上手指南.md` §8）：

- `npm run test:visual`：Playwright 结构/无障碍契约（可达性、h1/main、skip link、`html[lang]`、alt、表单标签、tabindex、横向溢出、tabs 键盘、表格 region、`aria-busy` 等；`APP=<id>` 指定 app）。
- `npm run check:layout -- --app <id> <viewport>`：布局体检（视口档位与用法见 `docs/上手指南.md` §2.2 与 §8）。
- 像素级截图回归暂不引入，待视觉定稿后再评估。

键盘 / 读屏 / 对比度逐页走查不可由自动化替代。`npm run preview` 不执行 Pages Functions；成功态提交验证走生产环境，或用 `npx wrangler pages dev` + 本地 `.dev.vars`（按 [inquiry.md](../ops/deploy/cloudflare/inquiry.md) §3 配置本地 `TURNSTILE_DEV_BYPASS`）。云端预览会写生产 D1，不要用云端预览做表单测试（边界见 [d1.md](../ops/deploy/cloudflare/d1.md) §1）。

## 重点页面走查 SOP

范围：询盘表单、分类页 tabs、目录/对比表格、导航与 404；其余页面每 app 至少抽查 2 页。各 app × 各语言逐页执行。结果记录在下方模板或团队工单，不填虚构数据。

### SOP-0 准备

- 视口：1440 / 1024 / 390 / 360px，另做 200% 浏览器缩放。
- 工具：浏览器原生 Tab / Shift+Tab / Enter / Space / 方向键；读屏 NVDA+Chrome（Windows）或 VoiceOver+Safari（mac）；DevTools 设备模式与拾色器；WebAIM Contrast Checker 或 axe DevTools。

### SOP-1 询盘表单

- 空表单提交：必填错误关联字段，焦点落到首个错误字段，读屏播报一次。
- 键盘 Tab 填完并提交：全程可达，提交中可播报，成功/失败状态可播报，失败保留内容。
- 读屏：字段标签与 `*` 必填标记可读，错误字段通过 `aria-describedby` 关联。

### SOP-2 分类页 tabs / 卡片⇄表格

- tabs 支持 ←/→/Home/End，焦点循环且与 `aria-selected` 同步，读屏可读出选中态。
- 卡片⇄表格切换时 tabpanel 显示隐藏正确，焦点不丢失。

### SOP-3 目录表与窄屏

- 390 / 360px 下目录表行转卡片，核心信息无需横向滚动；`table-scroll` 可聚焦且有可读 region 名。

### SOP-4 对比表

- caption / 表头 `scope` 关联可读；表格 region 有可达名；表内横滚但页面无横向溢出。

### SOP-5 导航与对比度

- 桌面导航 Tab 顺序与视觉一致，`aria-label` 正确，下拉 `focus-within` 可见。
- header 白字压图与滚动后实底对比度 ≥ 4.5:1（大字 ≥ 3:1）；移动菜单 Enter/Space 展开并保持合理焦点。
- 语言切换链接有 `aria-label`，目标页 `html lang` 与 hreflang 对应。

### SOP-6 404

- en / zh 404 的 `html lang` 正确、无 canonical、`noindex, follow`，读屏可读出 h1。

### SOP-7 其余页面与缩放

- 每 app ≥2 页按通用清单抽查；1440/1024/390/360px 无横向溢出、无遮挡；200% 缩放下内容可读可操作。

## 走查记录模板

| 日期 | 环境 | 检查项（对应 SOP） | 结果 | 问题摘要 | 修复状态 |
|---|---|---|---|---|---|
|  |  |  |  |  |  |

规则：通过项摘要写 `—`；不通过项写清环境、工具、复现步骤、期望 vs 实际，修复状态先记 `已修复待复测`；复测通过另起一行并保留原不通过行；不适用项说明原因。读屏与真人对比度由运营/测试执行，AI 不代填结论。

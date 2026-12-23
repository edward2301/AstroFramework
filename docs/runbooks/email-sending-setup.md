# 询盘通知配置手册：邮件提醒 + Turnstile 人机验证

> 面向实施人员，从零到验证全流程，**Windows CMD 可照着复制执行**（2026-12-16 实测通过）。
> 目标是让：客户提交询盘 → 你收到邮件提醒；机器人自动提交 → 被拒绝。
> 技术背景（REST 端点、错误码、重试/降级）见 `ops/deploy/cloudflare/README.md` §9；
> Secrets 清单见 `docs/runbooks/secrets.md`。本文是**操作步骤的唯一 owner**，ops §9 不重复步骤。

## 0. 先理解整体（30 秒）

客户在网页填询价表单 → **Turnstile** 确认"是真人" → Pages Function 把询盘写入 D1 → **Cloudflare Email Sending** 发一封提醒邮件到你的邮箱 → 你自己联系客户。

要配的就是两套东西：

| 系统 | 作用 | 配在哪 |
|---|---|---|
| Email Sending | 发提醒邮件给你 | Cloudflare：发信域名 + 收件邮箱 + API Token + 两站 Secrets（**运行期 Secret**） |
| Turnstile | 挡机器人 | Cloudflare：widget + Secret（运行期）+ site key（**构建期变量**） |
| 域名 | 页面绝对地址正确 | Cloudflare：`SITE_URL`（**构建期变量**） |

部署方式：**Cloudflare Pages Git 集成自动构建**——push 到 GitHub 后 Cloudflare 云端 build + deploy。所以构建期变量（`PUBLIC_TURNSTILE_SITE_KEY`、`SITE_URL`）必须配在 **Pages 项目后台的 Build Environment Variables**（Dashboard > Settings > Environment variables），本地 `.env` / `set` 都不参与云端构建；这是 Astro build 的**唯一**来源。运行期 Secrets 也配在后台，Functions 运行时读取。注意 `apps/<id>/wrangler.toml` 的 `[vars]` 是 **Pages Functions 运行期 bindings**，不是构建输入——其中与构建期同名的两项仅为仓库留档，Functions 不会读取，构建也不从此处取值（见该文件注释）。

> **本项目当前进度（2026-12-16）**：§2 邮件、§3 Turnstile、§4 部署、§5 验证**均已通过**——
> 询盘提交后能收到邮件、机器人 curl 被 400 拒绝。本文保留完整步骤供日后换账号/重建时照做；
> 日常只需在换 key / 换收件邮箱时按对应小节重配并重部署。`SITE_URL`、site key 已配在 Pages 后台构建变量并验证生效。占位内容与型号规格属运营侧工作、`noindex` 按决定保持 `true`，均不作为技术待办（见 `docs/改进计划.md` §2）。

## 1. 准备：先备齐这些值

| 占位符（下文命令里原样替换） | 是什么 | 从哪拿 |
|---|---|---|
| `<收件邮箱>` | 通知发这里；必须是能登录的邮箱 | 你自己（如 `xxx@foxmail.com`） |
| `<账号ID>` | Cloudflare 账号 ID（32 位十六进制） | `npx wrangler whoami` 输出的 Account ID |
| `<你的token>` | Account API Token，两个权限（见 §2.3） | Cloudflare 控制台创建 |
| `<发信地址>` | 邮件显示的发件人 | 固定填 `noreply@hsyxonline.top`（不需真实存在） |
| `<Site Key>` / `<Secret Key>` | Turnstile widget 的一对 key | Cloudflare → Turnstile 创建（见 §3.1） |

发信域名固定为已接入 Cloudflare 的 `hsyxonline.top`，无需准备。

> ⚠️ 收件邮箱**逐字符核对**：本项目曾把 `hsyx_com@…`（下划线）看成 `hsyx.com@…`（点），导致一直报 10208。全文所有 `<收件邮箱>` 都填同一个正确地址。

## 2. 配邮件提醒

### 2.1 onboard 发信域名

Cloudflare 控制台 → **邮件发送** → **接入域名** → 填主域 `hsyxonline.top`（子域框留空；填主域即涵盖其下所有子域）→ 继续。

完成后 Cloudflare 自动配 SPF/DKIM/DMARC（无需手动加 DNS 记录）。onboarding 期间发信返回 409 是正常的，等状态变"已配置"。

> 两站共用主域发信即可（如 `noreply@hsyxonline.top`）——发件人客户看不到，邮件只是发给你的提醒，不必每个 app 建子域邮箱。

### 2.2 验证收件邮箱

Cloudflare 控制台 → **邮件路由** → **目标地址** → 添加 `<收件邮箱>` → 去邮箱**点验证邮件里的链接**（没点就不算验证，Dashboard 显示"已验证"也没用）。Free 档只允许发给已验证地址，否则报 10208。验证邮件有延迟，没收到先看垃圾箱。

### 2.3 建 API Token

控制台 → 头像 → **我的个人资料** → **API 凭据** → **创建令牌** → **从头开始** → **从 Account 策略开始** → **电子邮件和消息**，勾两项：

- **电子邮件发送 → 编辑**（`Email Sending: Edit`）：发信用
- **电子邮件路由地址 → 编辑**（`Email Routing Addresses: Edit`）：用 API 增删目标地址用

创建后立刻复制 token（只显示一次）。只勾第一项时，查地址列表会报 `10000 Authentication error`——是权限不足，不是地址不存在。

### 2.4 写两站 Secrets（CMD 逐条执行）

邮件通知要写 4 个 Secret：`CF_EMAIL_TOKEN` / `CF_ACCOUNT_ID` / `MAIL_FROM` / `MAIL_TO`。每站各写一遍，每条命令执行后按提示粘贴对应值回车（输入不回显是正常的）：

- `CF_ACCOUNT_ID` ← `<账号ID>`
- `CF_EMAIL_TOKEN` ← `<你的token>`
- `MAIL_FROM` ← `<发信地址>`（`noreply@hsyxonline.top`，只是显示名）
- `MAIL_TO` ← `<收件邮箱>`（§2.2 验证过的地址，两站填同一个）

```cmd
npx wrangler pages secret put CF_EMAIL_TOKEN --project-name industry
npx wrangler pages secret put CF_ACCOUNT_ID --project-name industry
npx wrangler pages secret put MAIL_FROM --project-name industry
npx wrangler pages secret put MAIL_TO --project-name industry
npx wrangler pages secret put CF_EMAIL_TOKEN --project-name beauty
npx wrangler pages secret put CF_ACCOUNT_ID --project-name beauty
npx wrangler pages secret put MAIL_FROM --project-name beauty
npx wrangler pages secret put MAIL_TO --project-name beauty
```

`TURNSTILE_SECRET` 见 §3.3，和 Turnstile 一起配。

### 2.5 验证邮件链路

先重新部署（§4），然后用 API 直发一封测试邮件，看真实错误码。`<账号ID>` / `<你的token>` / `<收件邮箱>` 都在 §1 表里，和 §2.4 写 Secret 的是同一组值。

> 这里的 `set` 只是**本机临时 shell 变量**给 curl 用（诊断完关掉窗口就没），不是部署配置——部署配置全在 Cloudflare 后台（见 §0）。

```cmd
set CF_ACCOUNT_ID=<账号ID>
set CF_EMAIL_TOKEN=<你的token>
curl -sS -X POST "https://api.cloudflare.com/client/v4/accounts/%CF_ACCOUNT_ID%/email/sending/send" -H "Authorization: Bearer %CF_EMAIL_TOKEN%" -H "Content-Type: application/json" -d "{\"to\":\"<收件邮箱>\",\"from\":\"noreply@hsyxonline.top\",\"subject\":\"diag\",\"text\":\"diag\"}"
```

- `success:true` + 有 `message_id` → 发信链路通
- `code 10208` → 收件邮箱不是已验证地址（核对 §2.2）
- `code 10204` → 发信域名 onboarding 未完成
- `code 10101/10102` → token 无效或权限不足

## 3. 配 Turnstile（人机验证）

### 3.1 建 widget

控制台 → **Turnstile** → **添加小组件**：

- 小组件名称：随便（如 `astro-inquiry`）
- 主机名：填 `hsyxonline.top`（填主域自动涵盖子域，两站共用）
- 小组件模式：**托管**
- 预清除：默认不勾
- 区域：按访客位置选（**创建后不能改**）；用户主要在国外就选 Rest of World

创建后立刻复制 **Site Key**（`0x4AAAAA…`）和 **Secret Key**。

### 3.2 site key 配成 Pages 构建变量（两站）

云端构建时，Astro 的 `import.meta.env.PUBLIC_TURNSTILE_SITE_KEY` 从 **Cloudflare Pages 构建环境变量**读。两个项目各加一条**明文变量**（不是密钥）：

- 项目 `industry` → 设置 → 变量和密钥 → 添加：名称 `PUBLIC_TURNSTILE_SITE_KEY`，值 `<Site Key>`
- 项目 `beauty` → 同样加一条，值 `<Site Key>`（两站共用同一 widget）

site key 是公开值（会打进前端 JS），用明文变量即可，不必当 Secret 加密。

> 为什么不是本地 `.env`：本项目走 Git 集成云端构建，构建发生在 Cloudflare 服务器，读不到你电脑上的 `.env`。后台配的变量在云端 build 时自动注入，持久省心。

### 3.3 secret key 写 Cloudflare Secrets（两站）

把 `<Secret Key>` 换成 §3.1 的密钥，CMD 逐条执行：

```cmd
npx wrangler pages secret put TURNSTILE_SECRET --project-name industry
npx wrangler pages secret put TURNSTILE_SECRET --project-name beauty
```

### 3.4 关键约束（配错会废掉表单）

- **两个 key 必须来自同一个 widget**，且同时配或同时不配
- 只配 Secret 不配 Site Key → widget 不渲染 → 请求带不出 token → 服务端 **400 拒绝全部询盘**（fail-closed）
- 只配 Site Key 不配 Secret → 服务端 fail-closed 返回 **503 拒绝全部询盘**（不会静默跳过）
- 代码刻意如此：Secret 存在就强制要 token，防攻击者省略字段绕过

### 3.5 SITE_URL 构建变量（两站，别漏）

页面里的绝对地址（`og:image`、JSON-LD 等）由 `astro.config.mjs` 的 `SITE_URL` 决定。DNS 绑定只让网站能访问，**不会改写已生成的 HTML**，所以必须配这个构建变量：

- 项目 `industry` → 设置 → 变量和密钥 → 添加明文变量：`SITE_URL` = `https://industry.hsyxonline.top`
- 项目 `beauty` → 同样添加：`SITE_URL` = `https://beauty.hsyxonline.top`

不配的后果：canonical/og:url 指向 `pages.dev` 临时域名，严格闸门 `REQUIRE_REAL_DOMAIN=1` 会拦。验证：`curl -sS https://beauty.hsyxonline.top/ | findstr og:image` 应显示真实域名、无 `pages.dev`。

## 4. 重新部署（改完后台变量 / Secrets 必须做）

Pages 的构建期变量与运行期 Secret 都是**部署时绑定**的——改完后台配置必须触发一次新部署才生效：

- **Git 集成（本项目）**：`git push` 到 `main` 即自动构建部署；或在 Pages 控制台 → 部署 → 对最近一次部署点「重试部署」。
- 构建期变量（`SITE_URL`、`PUBLIC_TURNSTILE_SITE_KEY`）改动须走**重新构建**；运行期 Secret 改动须走**重新部署**（重试部署即可，不必重新 build）。

> 本机 `npm run deploy` 是另一条独立路径（本地 build + 上传），仅在没有 Git 集成时用；走这条路时构建期变量要在本机 `.env` / `set` 里给（见 §0 提示），与本项目的云端构建方式二选一，别混。

## 5. 最终验证（三项都过才算完成）

1. **浏览器**：打开 `https://beauty.hsyxonline.top/contact/quote/`，Turnstile 显示"成功"，填表提交成功，邮箱收到通知
2. **机器人**：CMD 执行下面命令，应返回 `{"ok":false,"errors":["人机验证失败，请重试"]}`：
   ```cmd
   curl -sS -X POST "https://beauty.hsyxonline.top/api/inquiry" -H "Content-Type: application/json" -d "{\"model\":\"A1\",\"qty\":\"200\",\"name\":\"T\",\"email\":\"bot@example.com\",\"locale\":\"en\"}"
   ```
3. **D1**（Cloudflare D1 Console，beauty 库）：查到刚提交的记录，`status='new'`：
   ```sql
   SELECT id, email, status FROM inquiries WHERE email = '<测试邮箱>' ORDER BY id DESC LIMIT 3;
   ```

验证完删测试记录（受控流程见 ops README §4）：

```sql
DELETE FROM inquiries WHERE email LIKE '%@example.com' AND created_at >= '2026-12-16';
```

> Turnstile 后台可能暂时显示"Siteverify 未被调用"——它按统计判断，真实 siteverify 调用后会在几小时内消失，不是配置错误。

## 6. 踩过的坑

| 现象 | 原因 | 处理 |
|---|---|---|
| 发信一直 10208，但 Dashboard 显示邮箱"已验证" | 收件邮箱写错（下划线看成点号） | 逐字符核对；目标地址与 Secret 的 `MAIL_TO` 必须完全一致 |
| D1 `status=new` 但没收到邮件 | 没重新部署，或 `MAIL_TO` 填错 | 重部署两站；核对 Secret |
| API 加了地址，Dashboard 显示空 | 页面缓存 | F5 刷新；以 API `GET /accounts/{id}/email/routing/addresses` 为准 |
| 删地址报 2032 | 刚创建的地址不能马上删 | 等几分钟；不影响发信 |
| `wrangler pages deployment tail` 报 ETIMEDOUT | 本地网络不通 | 别依赖实时日志，用 §2.5 API 直发 |
| 本地 deploy 失败，报多出 `.wrangler/tmp/...` 或 `.env` | 本地缓存/变量文件被骨架检查误判 | 已在工具层修复（骨架扫描忽略这两类文件）；若仍遇到，更新到最新版本即可 |

## 7. 安全与上线后事项

- API Token / Secret Key 一旦进入聊天记录、日志或截图，**立即删除重建**，新值写回两站并重新部署
- `MAIL_FROM` 只是显示名，不需真实存在；`MAIL_TO` 才是真实收件箱
- Turnstile 已配好；`SITE_URL`、`PUBLIC_TURNSTILE_SITE_KEY` 已配在两站 Pages 后台构建变量（2026-12-16 验证线上绝对地址均为真实域名、无 `pages.dev`）
- 占位内容与型号规格属运营侧工作、`noindex` 按决定保持 `true`，均不作为技术待办（见 `docs/改进计划.md` §2）

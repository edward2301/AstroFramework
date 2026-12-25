#!/usr/bin/env bash
# 在本机配置 Cloudflare D1 与 Pages Secrets。凭据只从本机环境变量读取，不写入仓库、不打印。
#
# 用法：
#   export CLOUDFLARE_API_TOKEN='<token>'
#   export CLOUDFLARE_ACCOUNT_ID='<account id>'   # token 为 account 级时需要
#   bash ops/setup-cloudflare.sh [--app <id>]
#
# 只写 Secrets（D1 已配置好时）：
#   TURNSTILE_SECRET='...' RATE_LIMIT_HMAC_SECRET='...' \
#   TURNSTILE_EXPECTED_HOSTNAME='<app 域名，必须与 wrangler.toml [vars] SITE_URL 一致>' \
#   CF_EMAIL_TOKEN='...' CF_ACCOUNT_ID='...' \
#   MAIL_FROM='...' MAIL_TO='...' bash ops/setup-cloudflare.sh --secrets-only
#
# --app 指定目标 app（缺省为 app-registry 默认 app）。DB 名 / Pages 项目名 / wrangler.toml 路径
# 一律由 app-registry 派生，不在脚本里写死。
#
# 注意：本脚本创建新 D1 数据库并执行远端 migration，属于真实的云资源变更；
#       不会把任何密钥写入 wrangler.toml 或仓库。
# 本脚本只写运行期 Secrets；Turnstile 公开的 site key 是构建期变量
# PUBLIC_TURNSTILE_SITE_KEY（Pages 构建环境变量 / 本地 .env），不由本脚本写入。

set -euo pipefail

cd "$(dirname "$0")/.."

WRANGLER="npx wrangler"
PLACEHOLDER_ID="00000000-0000-0000-0000-000000000000"
CONFIG_FILE="packages/inquiry/runtime-config.json"
MIGRATIONS=(
  "ops/migrations/0001_create_inquiries.sql"
  "ops/migrations/0002_add_rate_limit.sql"
)
# 0003 是一次性 ALTER TABLE ADD COLUMN 迁移（不支持 IF NOT EXISTS、不可重跑），
# 单独走下方 PRAGMA 三态守卫，不放进幂等的 MIGRATIONS 循环。
ONETIME_MIGRATION="ops/migrations/0003_add_notification_status.sql"

info() { printf '[setup] %s\n' "$*"; }
fail() { printf '[setup] 错误：%s\n' "$*" >&2; exit 1; }

# ---------- 参数 ----------
SECRETS_ONLY=false
APP_ID="industry"
args=("$@")
for ((i = 0; i < ${#args[@]}; i++)); do
  case "${args[$i]}" in
    --secrets-only) SECRETS_ONLY=true ;;
    --app)
      [ $((i + 1)) -lt ${#args[@]} ] || fail "--app 缺少参数"
      APP_ID="${args[$((i + 1))]}"
      i=$((i + 1))
      ;;
    *) fail "未知参数：${args[$i]}" ;;
  esac
done

# ---------- 从 app-registry 派生目标 app 的配置 ----------
APP_VARS="$(APP="$APP_ID" node -e '
  const { resolveApp } = require("@astro-framework/core/app-registry");
  const app = resolveApp(process.env.APP);
  const out = {
    id: app.id,
    pagesProject: app.pagesProject,
    wranglerConfig: app.wranglerConfig,
    // D1 库名与 app id 同名（新资源统一口径）
    dbName: app.id,
  };
  process.stdout.write(`${out.id}\t${out.pagesProject}\t${out.wranglerConfig}\t${out.dbName}`);
' 2>&1)" || fail "解析 app 失败：$APP_VARS"
IFS=$'\t' read -r APP_ID PAGES_PROJECT WRANGLER_CONFIG DB_NAME <<< "$APP_VARS"
info "目标 app：$APP_ID（Pages 项目 $PAGES_PROJECT，配置 $WRANGLER_CONFIG，D1 $DB_NAME）"

# ---------- 认证检查 ----------
if [ -z "${CLOUDFLARE_API_TOKEN:-}" ]; then
  fail "未设置 CLOUDFLARE_API_TOKEN。请先 export 后再运行。"
fi

# ---------- 仅写 Secrets ----------
write_secret() {
  local name="$1" value="$2"
  if [ -z "$value" ]; then
    info "跳过 $name（环境变量未提供）"
    return
  fi
  # Pages 命令不支持 --config；用 --cwd 指向该 app 目录，让 Wrangler 从那里读 wrangler.toml。
  printf '%s' "$value" | $WRANGLER pages secret put "$name" --project-name "$PAGES_PROJECT" --cwd "$(dirname "$WRANGLER_CONFIG")" >/dev/null
  info "已写入 Secret: $name"
}

if [ "$SECRETS_ONLY" = true ]; then
  info "仅写入 Secrets（不改动 D1）"
  [ -f "$CONFIG_FILE" ] || fail "缺少询盘配置契约：$CONFIG_FILE"

  TURNSTILE_ACTION_VALUE="$(node -e '
    const fs = require("fs");
    const config = JSON.parse(fs.readFileSync(process.argv[1], "utf8"));
    process.stdout.write(config.turnstileAction);
  ' "$CONFIG_FILE")" || fail "无法读取 $CONFIG_FILE 的 turnstileAction"
  [ -n "$TURNSTILE_ACTION_VALUE" ] || fail "$CONFIG_FILE 缺少 turnstileAction"

  SECRET_NAMES="$(node -e '
    const fs = require("fs");
    const config = JSON.parse(fs.readFileSync(process.argv[1], "utf8"));
    for (const name of config.requiredSecrets) console.log(name);
  ' "$CONFIG_FILE")" || fail "无法读取 $CONFIG_FILE 的 requiredSecrets"

  # ---- 写入前 hostname 预检 ----
  # check:secrets 只能核验 Secret 名称，读不到值；这里在写入任何 Secret 之前，把
  # TURNSTILE_EXPECTED_HOSTNAME 与该 app 的生产域名（wrangler.toml [vars] SITE_URL，仓库内留档）
  # 交叉校验，避免域名写错要等真实 E2E 才发现。
  SITE_HOSTNAME="$(node --input-type=module -e '
    import fs from "node:fs";
    import path from "node:path";
    import { pathToFileURL } from "node:url";
    const { varsValue } = await import(pathToFileURL(path.resolve("packages/tooling/shared/secrets-hygiene.mjs")).href);
    const site = varsValue(fs.readFileSync(process.argv[1], "utf8"), "SITE_URL");
    if (!site) process.exit(2);
    try {
      process.stdout.write(new URL(site).hostname);
    } catch {
      process.exit(3);
    }
  ' "$WRANGLER_CONFIG")" || fail "无法从 $WRANGLER_CONFIG 的 [vars] 解析 SITE_URL 生产域名（缺失或不是合法 URL）"

  case "$SITE_HOSTNAME" in
    example.com|localhost|yourdomain.com|*.example.com|*.localhost|*.yourdomain.com|*.pages.dev)
      fail "$WRANGLER_CONFIG 的 SITE_URL 仍是占位/临时域名（$SITE_HOSTNAME），请先配置真实生产域名再写入 Secrets"
      ;;
  esac

  if [ -n "${TURNSTILE_EXPECTED_HOSTNAME:-}" ] && [ "$TURNSTILE_EXPECTED_HOSTNAME" != "$SITE_HOSTNAME" ]; then
    fail "TURNSTILE_EXPECTED_HOSTNAME（$TURNSTILE_EXPECTED_HOSTNAME）与 $WRANGLER_CONFIG 的生产域名（$SITE_HOSTNAME）不一致"
  fi

  while IFS= read -r name; do
    [ -n "$name" ] || continue
    value="${!name:-}"
    case "$name" in
      TURNSTILE_EXPECTED_ACTION)
        if [ -n "$value" ] && [ "$value" != "$TURNSTILE_ACTION_VALUE" ]; then
          fail "TURNSTILE_EXPECTED_ACTION 必须与前端 widget 的 action 一致：$TURNSTILE_ACTION_VALUE"
        fi
        value="$TURNSTILE_ACTION_VALUE"
        ;;
      TURNSTILE_EXPECTED_HOSTNAME)
        [ -n "$value" ] || fail "必须提供 TURNSTILE_EXPECTED_HOSTNAME（当前 app 的生产域名）"
        ;;
    esac
    write_secret "$name" "$value"
  done <<< "$SECRET_NAMES"

  info "完成。线上 Secrets 已更新；本地测试值仍见 .dev.vars。"
  exit 0
fi

# ---------- 读取当前 database_id ----------
current_id="$(node -e '
  const fs = require("fs");
  const text = fs.readFileSync(process.argv[1], "utf8");
  const m = text.match(/database_id\s*=\s*"([^"]+)"/);
  process.stdout.write(m ? m[1] : "");
' "$WRANGLER_CONFIG")"
[ -n "$current_id" ] || fail "$WRANGLER_CONFIG 中找不到 database_id"

# ---------- 获取或创建 D1 ----------
if [ "$current_id" != "$PLACEHOLDER_ID" ]; then
  info "$WRANGLER_CONFIG 已有真实 database_id（$current_id），跳过创建。"
  database_id="$current_id"
else
  info "$WRANGLER_CONFIG 仍是占位 ID，检查是否已存在同名 D1..."
  d1_list="$($WRANGLER d1 list --config "$WRANGLER_CONFIG" 2>&1)"
  # grep 未命中时返回 1，pipefail 下会让脚本退出，因此显式吞掉
  existing_id="$(printf '%s\n' "$d1_list" | grep -F "$DB_NAME" | grep -oE '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}' | head -1 || true)"

  if [ -n "$existing_id" ]; then
    info "找到已存在的 D1：$existing_id，直接复用。"
    database_id="$existing_id"
  else
    info "创建 D1：$DB_NAME"
    create_output="$($WRANGLER d1 create "$DB_NAME" --config "$WRANGLER_CONFIG" 2>&1)"
    printf '%s\n' "$create_output" | tail -12
    database_id="$(printf '%s\n' "$create_output" | grep -oE 'database_id = "[^"]+"' | head -1 | cut -d'"' -f2 || true)"
    [ -n "$database_id" ] || fail "无法从 wrangler 输出解析 database_id，请手动回填 $WRANGLER_CONFIG。"
  fi

  # 精确替换占位 ID（不触碰文件其他内容）
  node -e '
    const fs = require("fs");
    const [id, placeholder, file] = process.argv.slice(1);
    const text = fs.readFileSync(file, "utf8");
    if (!text.includes(placeholder)) {
      console.error(`[setup] ${file} 中未找到占位 ID，未做修改`);
      process.exit(1);
    }
    fs.writeFileSync(file, text.replace(placeholder, id));
  ' "$database_id" "$PLACEHOLDER_ID" "$WRANGLER_CONFIG"
  info "已回填 $WRANGLER_CONFIG 的 database_id。"
fi

# ---------- 应用 migration ----------
# 0001/0002 用 CREATE TABLE / INDEX IF NOT EXISTS：已建表的库重跑不会破坏数据或结构。
for migration in "${MIGRATIONS[@]}"; do
  [ -f "$migration" ] || fail "缺少 migration 文件：$migration"
  info "应用远端 migration：$migration"
  $WRANGLER d1 execute "$DB_NAME" --remote --config "$WRANGLER_CONFIG" --file="$migration"
done

# 0003 不可重复执行：先读 PRAGMA table_info 判断三列状态，三态分别处理。
[ -f "$ONETIME_MIGRATION" ] || fail "缺少 migration 文件：$ONETIME_MIGRATION"
pragma_json="$($WRANGLER d1 execute "$DB_NAME" --remote --config "$WRANGLER_CONFIG" --json \
  --command "PRAGMA table_info(inquiries);")"
col_state="$(printf '%s' "$pragma_json" | node -e '
  const fs = require("fs");
  let rows = [];
  try {
    const parsed = JSON.parse(fs.readFileSync(0, "utf8").trim());
    if (Array.isArray(parsed)) {
      rows = parsed[0] && Array.isArray(parsed[0].results) ? parsed[0].results : parsed;
    } else if (parsed && Array.isArray(parsed.results)) {
      rows = parsed.results;
    }
  } catch {
    process.stdout.write("unknown");
    process.exit(0);
  }
  const names = new Set(rows.map((r) => r && r.name));
  const wanted = ["notification_status", "provider_message_id", "notification_error"];
  const has = wanted.filter((n) => names.has(n)).length;
  process.stdout.write(has === 3 ? "all" : has === 0 ? "none" : "partial");
')"
case "$col_state" in
  all)
    info "0003 的三列已存在，跳过一次性迁移（不可重复执行）。"
    ;;
  none)
    info "应用一次性远端 migration：$ONETIME_MIGRATION"
    $WRANGLER d1 execute "$DB_NAME" --remote --config "$WRANGLER_CONFIG" --file="$ONETIME_MIGRATION"
    ;;
  unknown)
    fail "无法解析 PRAGMA table_info(inquiries) 输出，未执行 0003；请人工核对表结构后处理。"
    ;;
  *)
    fail "inquiries 的通知列处于部分存在状态（$col_state），未执行 0003；请人工核对 PRAGMA table_info(inquiries) 后处理。"
    ;;
esac

# ---------- 验证 ----------
info "验证 inquiries 表结构："
$WRANGLER d1 execute "$DB_NAME" --remote --config "$WRANGLER_CONFIG" \
  --command "PRAGMA table_info(inquiries);"

info "完成。D1 已就绪（binding=DB, database_id=$database_id）。"
info "线上 Secrets 尚未写入；拿到真实值后用 --secrets-only 配置。"

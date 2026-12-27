/**
 * OpenCode 本地护栏插件：只对 app 会话启用，拦截运营写入脚手架/其它 app/根文件。
 *
 * - 从仓库根 `.opencode/plugins/` 自动加载；`ctx.location.directory` 判定当前是否处于
 *   `apps/<id>` 会话。仓库根管理员会话不注册任何钩子，保持全权。
 * - `tool.hook("execute.before")` 捕获 write/edit/patch/shell/MCP 的原始参数并调用
 *   `packages/tooling/shared/guard-scaffold-write.mjs` 的纯判定；命中即抛错阻断。
 * - `permission.hook("evaluate")` 对 OpenCode 原生权限检查再做一层 deny 兜底。
 * - 启发式护栏（非硬锁）：变量间接、被调用脚本内部写、软链接逃逸、禁用插件等仍可绕过；
 *   任何内部异常都 fail-open，绝不卡死会话。
 */
import { evaluate, isAppSession } from '../../packages/tooling/shared/guard-scaffold-write.mjs';

/** 读取配置的 MCP server 名；OpenCode 把工具命名为归一化的 `<server>_<tool>`。 */
async function listMcpServers(ctx) {
  try {
    const res = await ctx?.mcp?.list?.();
    const rows = Array.isArray(res) ? res : res?.data;
    if (!Array.isArray(rows)) return [];
    return rows
      .map((row) => row?.name ?? row?.id ?? row?.server?.name ?? row?.config?.name)
      .filter((name) => typeof name === 'string' && name);
  } catch {
    return [];
  }
}

export default {
  id: 'guard-scaffold-write',
  async setup(ctx) {
    const directory = ctx?.location?.directory || process.cwd();
    if (!isAppSession(directory)) return;

    // MCP server 在 setup 时通常尚未连接（mcp.list 为空），需在工具执行前按需刷新；
    // 已知 server 后保留缓存，避免列表暂时不可用时退化。
    let mcpServers = [];
    const refreshMcpServers = async () => {
      const names = await listMcpServers(ctx);
      if (names.length) mcpServers = names;
    };
    const check = (tool, input) => {
      try {
        return evaluate({ cwd: directory, tool, input, mcpServers });
      } catch {
        return { denied: false };
      }
    };

    await ctx.tool.hook('execute.before', async (event) => {
      await refreshMcpServers();
      const result = check(event?.tool, event?.input ?? {});
      if (result?.denied) {
        throw new Error(`[guard-scaffold-write] ${result.reason}`);
      }
    });

    await ctx.permission.hook('evaluate', (event) => {
      if (!event || event.effect === 'deny') return;
      const resources = Array.isArray(event.resources) ? event.resources : [];
      let result = { denied: false };
      if (event.action === 'edit') {
        for (const resource of resources) {
          result = check('write', { path: resource });
          if (result.denied) break;
        }
      } else if (event.action === 'shell') {
        for (const resource of resources) {
          result = check('shell', { command: resource });
          if (result.denied) break;
        }
      }
      if (result.denied) {
        event.effect = 'deny';
        event.message = `[guard-scaffold-write] ${result.reason}`;
      }
    });
  },
};

> 版本：2026-12-07
> 适用：ET-AI 独立版（单部署、无多公司隔离）
> 读者：客户 IT、实施
> 完整版（多公司 / 云端部署）请见：[MCP 接入指南（完整版）](./mcp-full.html)

独立版与完整版的 MCP 能力不同，**不要混用两份文档的配置方式**。核心差异：

| 能力 | 独立版 |
|---|---|
| 作为 MCP 服务端 | 支持 |
| 服务端 OAuth 2.1 | **不支持** |
| 服务端认证 | 必须带 `X-ET-AI-MCP` 头，配用户令牌、IM 身份或同源会话；私有协议可扩展 |
| 作为 MCP 客户端 OAuth | **不支持** |
| 客户端连接外部服务器 | 仅静态请求头 / stdio 子进程 |

---

## 一、外部客户端连接独立版

### 1.1 服务地址

```
https://<ET域名>/pm/mcp
```

上下文路径为 `/pm`（与完整版一致）。

### 1.2 认证方式

独立版**必须携带 `X-ET-AI-MCP` 头**，身份来源有三种：

| 方式 | 请求头 | 适用 |
|---|---|---|
| ET 用户令牌 | `X-ET-AI-MCP: 1` + `X-ET-MCP-TOKEN: <用户令牌>`，或 `X-ET-AI-MCP: 1` + `Authorization: Bearer <用户令牌>` | 服务间调用、能自定义头的客户端 |
| IM 平台身份 | `X-ET-AI-MCP: 1` + 对应 IM 平台的身份头 | 钉钉 / 飞书 / 企业微信机器人 |
| 已登录会话（同源） | `X-ET-AI-MCP: 1`，复用现有 ET 登录态 | 同域页面、同域网关转发 |

缺少 `X-ET-AI-MCP` 会直接返回 400，不会进入业务处理。

**私有认证协议（双方有用户同步时）**

独立版没有 OAuth。企业双方通常采用「预共享凭据 + 用户标识头」：
实现 `ImIdentityResolver`（Spring Bean）从请求头解析出 ET 用户，由同步方保证用户标识一致。

```java
public interface ImIdentityResolver {
    String platform();
    User resolve(HttpServletRequest request);   // 校验连接凭据 + 解析用户
    default boolean claimsIdentity(HttpServletRequest r) { return false; }
}
```

实现方必须自行校验连接级凭据（预共享密钥、签名等）——只认用户标识头等于允许冒充。

> 独立版**没有** `/.well-known/oauth-protected-resource` 等 OAuth 端点，标准 MCP OAuth 客户端无法在这里弹授权。若客户端只支持 OAuth，需要它支持自定义请求头，或由网关代为注入令牌。

### 1.3 客户端配置示例

```json
{
  "mcpServers": {
    "easytrack-standalone": {
      "url": "https://<ET域名>/pm/mcp",
      "headers": {
        "X-ET-AI-MCP": "1",
        "X-ET-MCP-TOKEN": "<用户令牌>"
      }
    }
  }
}
```

### 1.4 排障

| 现象 | 原因与处理 |
|---|---|
| 400 `Missing required header: X-ET-AI-MCP` | 补上 `X-ET-AI-MCP: 1` |
| 401 身份校验未通过 | 令牌失效或 IM 凭据配置错误；确认 `X-ET-MCP-TOKEN` 有效 |
| 客户端只支持 OAuth，一直弹授权 | 独立版不支持 OAuth 服务端；改用带头部的客户端或在网关注入令牌 |

---

## 二、独立版连接外部 MCP 服务器

独立版的 MCP 客户端只支持两种接入方式，**没有 OAuth 选项**：

### 2.1 静态请求头（HTTP）

1. 「能力列表」→「服务器」→「管理」→ 新建；
2. 传输选 `http`，填 MCP 端点地址；
3. 认证方式保持 `none`；
4. 在「请求头」里填对方要求的凭据（如 `Authorization: Bearer xxx`）。

### 2.2 本地子进程（stdio）

1. 传输选 `stdio`；
2. 填启动命令与参数（如 `npx -y @modelcontextprotocol/server-xxx`）；
3. 在「环境变量」里填凭据（如 `GITHUB_PERSONAL_ACCESS_TOKEN`）。

### 2.3 常见服务器的独立版接法

| 服务器 | 独立版怎么接 |
|---|---|
| 企业内部 MCP | 静态请求头，或 stdio |
| 支持个人访问令牌的平台 | 用 PAT 放请求头 / 环境变量 |
| 只支持 OAuth 的 SaaS（Notion、Linear、GitHub 托管版等） | 独立版无法直接完成授权码流程；需借助带固定凭据的网关/代理，或升级为完整版 |
| 本地文件、数据库 MCP | stdio 子进程 |

> 如果客户环境里大量依赖 OAuth 型 SaaS MCP，建议使用完整版；独立版的定位是就近、单机、可控凭据的接入。

---

## 三、管理页的「接入指南」

独立版构建下，「接入指南」按钮打开的是**独立版专用**的抽屉文档（随前端发布），不会显示完整版的 OAuth 说明：

- 内容覆盖「外部客户端如何连接独立版」与「独立版如何连接外部服务器」；
- 抽屉右上角可下载 Markdown；

本文是更完整的实施手册；页面内抽屉面向操作者，两处内容应保持一致。

---

## 四、从独立版迁移到完整版

如果后续需要 OAuth 2.1、多公司隔离或用户级授权：

1. 服务端：客户端从「用户令牌头」改为标准 OAuth 2.1 配置；
2. 客户端：原来的静态请求头配置可以保留，另外可把需要用户授权的服务器改为 `auto`；
3. 数据：MCP 服务器配置是 JSON 文件，可迁移；用户级 OAuth token 需重新授权。

具体流程见完整版文档。

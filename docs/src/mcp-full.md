> 版本：2026-12-23
> 适用：完整版（多公司 / 云端部署）
> 读者：客户 IT、实施、售前
> 相关文档：[MCP OAuth 2.1 接入说明](./oauth.html)

本文覆盖两个方向，不要混用：

- **方向 A：外部客户端调用 ET-AI 的 MCP 服务**（我们是服务端）
- **方向 B：ET-AI 调用外部 MCP 服务器**（我们是客户端）

---

## 方向 A：外部客户端连接 ET-AI

### A1. 服务地址

```
https://<ET域名>/pm/mcp
```

上下文路径为 `/pm`。反向代理后请确认外部地址可直达该路径。

### A2. 认证方式

| 方式 | 适用客户端 | 客户端需要做什么 |
|---|---|---|
| **OAuth 2.1** | 实现了标准 MCP 授权流程的客户端（Claude Desktop、Cursor、IDEA、各类 Agent 平台） | 只填服务器地址，授权由客户端自动触发 |
| **ET 用户令牌** | 服务间调用、能自定义请求头的客户端 | `X-ET-AI-MCP: 1` + `X-ET-MCP-TOKEN: <令牌>`，或 `X-ET-AI-MCP: 1` + `Authorization: Bearer <令牌>` |
| **IM 平台身份** | 钉钉 / 飞书 / 企业微信机器人 | `X-ET-AI-MCP: 1` + 平台身份头，由 ET 解析 |
| **已登录会话（同源）** | 同域页面、同域网关转发 | `X-ET-AI-MCP: 1`，复用现有 ET 登录态 |
| **私有认证协议** | 双方约定头名与签名规则的企业对接 | 需实现身份解析扩展（见 A2.2） |

> 各方式可同时存在。IM 平台继续使用 `X-ET-AI-MCP: 1` + 身份头，不受 OAuth 影响。
> Bearer 与 `X-ET-MCP-TOKEN` 等价，都是传 ET 用户令牌；`X-ET-AI-MCP` 标记头仍必须携带。
> OAuth 模式下 `Authorization: Bearer` 必须是授权服务器签发的 access token，不能再放 ET 用户令牌。

#### A2.1 怎么选

| 场景 | 建议 | 原因 |
|---|---|---|
| 对方已有 ET 用户，服务端到服务端调用 | **ET 用户令牌** | 无需交互，按用户注入即可 |
| 双方用户已同步，希望复用对方身份体系 | **私有认证协议** | 把对方身份映射成 ET 用户，避免二次授权 |
| 标准 MCP 客户端、个人/团队使用 | **OAuth 2.1** | 一次授权，自动刷新 |
| IM 机器人 | **IM 平台身份** | 平台已提供当前用户身份 |
| 同域页面内嵌 | **已登录会话** | 无需额外凭据 |

#### A2.2 私有认证协议

系统的入站身份解析是插件化的：实现 `ImIdentityResolver`（Spring Bean）即可接入任意私有协议。

```java
public interface ImIdentityResolver {
    String platform();                                  // 平台标识，仅用于日志
    User resolve(HttpServletRequest request);           // 校验连接凭据 + 解析用户；失败返回 null
    default boolean claimsIdentity(HttpServletRequest r) { return false; } // 是否声称了本平台身份
}
```

**安全要求**：实现方必须自己校验连接级凭据（预共享密钥、HMAC 签名、mTLS 等）。
只认用户标识头等于允许任何知道端点的人冒充任意用户。

典型约定：

```
X-PARTNER-APP-KEY: <预共享密钥>
X-PARTNER-USER:    <对方用户标识>
→ 校验 APP-KEY → 按用户映射规则转成 ET 用户
```

用户同步场景下，映射规则通常就是「对方用户 ID = ET 用户外部编码」，不需要额外授权交互。

#### A2.3 授权频率与运维注意

授权一次后由客户端自动用 refresh token 续期（有效期 30 天、每次刷新轮换），不需要每次调用都重新授权。以下情况才需要用户重新授权：

- refresh token 超过 30 天未使用而过期，或服务端授权数据被清理；
- 客户端本地丢失了 refresh token（如清空了本地凭据）。

授权数据（DCR 客户端、授权码、refresh token）落数据库 `ai_mcp_oauth`，签名密钥落 `ai_runtime_state` 由各节点共享，因此：

- **服务重启后无需重新授权**，refresh token 仍然有效；
- **多实例部署无需会话粘性**：authorize、token、refresh 请求可以落到任意实例——授权码在任意节点都能兑换，刷新在任意节点都能完成，access token 在任意节点都能验签；授权码单次消费与 refresh token 轮换用数据库原子更新保证并发下只有一次成功。

OAuth 2.1 适合实现了标准 MCP 授权流程的客户端（只填服务器地址即可，授权一次长期自动续期）。服务间调用如果客户端不支持该流程（纯无头、不能打开浏览器或无法处理动态注册），再选 ET 用户令牌或私有认证协议。

### A3. OAuth 2.1 接入流程

ET 自身同时充当授权服务器（AS）和资源服务器（RS）：

```
POST /mcp（无 token）
  → 401 + WWW-Authenticate: Bearer resource_metadata=".../.well-known/oauth-protected-resource"
  → GET /.well-known/oauth-protected-resource
  → GET /.well-known/oauth-authorization-server
  → POST /oauth/register（动态客户端注册，RFC 7591）
  → 浏览器打开 /oauth/authorize（授权码 + PKCE S256）
  → POST /oauth/token
  → 带 Authorization: Bearer <token> 重放 initialize / tools/list / tools/call
  → 过期前用 refresh_token 轮换
```

客户端配置只需要：

| 配置项 | 值 |
|---|---|
| MCP 服务器地址 | `https://<ET域名>/pm/mcp` |
| 认证方式 | OAuth 2.1（由客户端自动触发） |
| 可选标记头 | `X-ET-AI-MCP-MODE: oauth`（声明后连接阶段就弹授权） |

**注意事项：**

1. 这是 **OAuth 2.1 授权码 + PKCE**，不是 OIDC：没有 id_token、userinfo、登出，不能当第三方系统登录使用。
2. 授权需要**能打开浏览器**的客户端；纯无头服务请改用用户令牌方式。
3. scope 固定为 `mcp`，不参与工具过滤。
4. 多实例部署：无需会话粘性，各节点须连同一数据库；`ai.mcp.oauth.signing-secret` 留空即由数据库共享签名密钥，显式配置时各节点一致；对外基地址推导的 `iss`/`aud` 须一致（反向代理透传 `Host` / `X-Forwarded-*`）。服务重启后无需重新授权。

### A4. 客户端配置示例

OAuth 客户端（以通用 `mcp.json` 形状为例，具体字段名以客户端为准）：

```json
{
  "mcpServers": {
    "easytrack": {
      "url": "https://<ET域名>/pm/mcp"
    }
  }
}
```

令牌方式：

```json
{
  "mcpServers": {
    "easytrack": {
      "url": "https://<ET域名>/pm/mcp",
      "headers": {
        "X-ET-AI-MCP": "1",
        "X-ET-MCP-TOKEN": "<用户令牌>"
      }
    }
  }
}
```

### A5. 排障

| 现象 | 原因与处理 |
|---|---|
| 客户端不弹授权 | 确认它支持标准 MCP OAuth；可加 `X-ET-AI-MCP-MODE: oauth` 让连接阶段就 401 |
| 401 但无 `WWW-Authenticate` | 检查反向代理是否转发响应头 |
| 授权回调 404 / 地址不匹配 | 回调地址必须是 `https://<ET域名>/pm/oauth/...`；确认外部域名与代理配置一致 |
| 重启或换节点后要求重新授权 | 正常情况下授权数据落库，无需重新授权；检查各节点是否连同一数据库、数据库是否可用（不可用会降级为文件/进程内存储） |
| 多实例 A 签发、B 验签失败 | 检查各节点是否连同一数据库、`ai.config.name` 是否一致（共享签名密钥按此区分）、显式配置的 `ai.mcp.oauth.signing-secret` 是否一致，以及 `iss`/`aud` 基地址是否一致 |

---

## 方向 B：ET-AI 连接外部 MCP 服务器

### B1. 入口

「能力列表」→ 左栏「服务器」→「管理」→ 新建。

### B2. 认证方式怎么选

| 外部服务器情况 | 选择 |
|---|---|
| 给静态 token / 自定义头 | 认证方式 `none`，在「请求头」里填凭据 |
| 本地 npx / node 启的服务器 | 传输 `stdio`，在「环境变量」里填凭据 |
| 只接受 OAuth，且公布标准元数据 | `oauth2` + 授权类型 `auto` |
| 只接受 OAuth，但要求预注册 client | `oauth2` + `authorization_code`，手工填端点与 client |
| 对方给应用级凭据（client_credentials） | `oauth2` + `client_credentials` |

### B3. auto：自动发现授权服务器

1. 认证方式选 `OAuth2`；
2. 授权类型选 `auto`；
3. 填 MCP 端点地址；
4. 点「探测授权服务器」（可选，用来提前确认端点）；
5. 保存后，首次调用会触发用户授权。

系统按标准 MCP 发现链获取授权端点、令牌端点；对方支持动态注册时自动注册 client，不支持时提示预注册。发现结果不会覆盖你手工填写的值。

### B4. authorization_code：预注册 client

适合 GitHub、Slack、Asana、HubSpot、Entra ID、Google 等不支持动态注册的平台：

1. 在对方平台创建 OAuth 应用；
2. 回调地址填：`https://<ET域名>/pm/api/ai/mcp-oauth/callback`
3. 把 clientId / clientSecret / 授权端点 / 令牌端点填入 ET；
4. 保存后，用户在对话里点击授权卡片完成登录。

如果 ET 部署在内网、外部平台无法回调，用户级授权走不通——只能改用静态令牌，或把 ET 暴露到公网 HTTPS 地址。

### B5. 常见服务器速查

| 服务器 | 认证方式 | 关键配置 |
|---|---|---|
| Notion、Linear、Sentry、Atlassian | OAuth + 动态注册/元数据 | `auto`，通常零配置 |
| GitHub | OAuth，必须预注册 | 建 GitHub OAuth App；回调填 `{ET基地址}/api/ai/mcp-oauth/callback`；scope 加 `offline_access`；**不支持 client_credentials** |
| Slack、Asana、HubSpot | OAuth，必须预注册 | 填 clientId / clientSecret / 端点 |
| Microsoft Entra ID、Google、AWS | OAuth，必须预注册 | 无动态注册端点；按平台文档填端点 |
| 企业内部 MCP | 静态 header / stdio | 请求头或环境变量 |

> 动态注册（DCR）在 MCP 2026-07-28 规范中已被 CIMD 取代，仅作为兼容保留。遇到新平台优先看它是否公布 `/.well-known/oauth-protected-resource`。

### B6. 失败处置

| 现象 | 处理 |
|---|---|
| `无法读取 MCP 资源元数据` | 检查端点可达、对方是否发布 well-known；必要时手工填写端点 |
| `未提供动态注册端点，需先预注册` | 到对方平台建 OAuth 应用，填 clientId / clientSecret |
| `尚无用户授权` | 在对话里触发一次工具调用，点授权卡片；或从服务器列表取授权链接 |
| 401 反复出现 | 检查 refresh token 是否被吊销；重新授权 |
| GitHub 报 `bad_verification_code` | 误用了 client_credentials；改用 authorization_code |

---

## 管理页的「接入指南」

MCP 服务器管理列表的「接入指南」按钮打开的是一个**随前端一起发布的抽屉文档**，不依赖外网帮助站点：

- 完整版构建显示完整版指南（本文的精简版），独立版构建显示独立版指南；
- 内容覆盖「如何连接我们」和「如何连接外部常见服务器」；
- 抽屉右上角可下载当前版本的 Markdown。

本文是更完整的实施手册；页面内抽屉面向操作者，两处内容应保持一致。

---

## 附：与独立版的差异

| 能力 | 完整版 | 独立版 |
|---|---|---|
| 作为 MCP 服务端 | 支持 | 支持 |
| 服务端 OAuth 2.1 | 支持 | **不支持** |
| 服务端认证 | OAuth / 用户令牌 / IM / 同源会话 / 私有解析 | 必须 `X-ET-AI-MCP` + 令牌、IM 或同源会话；私有解析可扩展 |
| 作为 MCP 客户端 OAuth | 支持（含 auto 发现） | **不支持**，仅静态 header / stdio |
| 多公司隔离 | 支持 | 单部署，无公司段 |

独立版的具体写法见 [MCP 接入指南（独立版）](./mcp.html)。

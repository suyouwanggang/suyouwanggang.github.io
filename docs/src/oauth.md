## 1. 适用场景

ET-AI 的 MCP 服务端（`/mcp`）原本支持两种认证：

- `X-ET-AI-MCP` + `X-ET-MCP-TOKEN`（ET 用户令牌）
- IM 平台身份头（钉钉 / 飞书 / 企业微信，由 `ImIdentityResolver` 解析）

这两条都要求客户端**能按约定在请求里注入用户凭据**。部分客户的 Agent 做不到：它们只实现了标准 MCP 授权客户端，只会走「401 → 发现授权服务器 → 授权码 + PKCE → Bearer token」，既不会拼自定义头，也不提供 token 验证接口。

本文说的 OAuth 2.1 支持就是为这类客户端补齐**服务端**一侧：ET 自己当授权服务器（AS）和资源服务器（RS），客户端零配置接入。

> 注意本文描述的是「ET 作为 MCP 服务端，被外部客户端调用」的方向，与 ET 作为 MCP 客户端去连接别家 MCP 服务器无关。

## 2. 客户端配置

客户只需要两件事：

| 配置 | 值 |
|---|---|
| MCP 服务器地址 | `https://<ET域名>/pm/mcp` |
| 认证方式 | OAuth 2.1（由客户端自动触发，无需填 token） |
| 可选标记头 | `X-ET-AI-MCP-MODE: oauth` |

关于 `X-ET-AI-MCP-MODE`：

- 声明后，所有请求（包括 `initialize`）没有有效 Bearer 一律返回 **HTTP 401 + `WWW-Authenticate`**，客户端在连接阶段就会弹授权。
- 不声明也可以：ET 收到裸请求同样回 401，只是部分客户端要等到第一次 `tools/call` 才触发授权。
- 这个头**不是凭据**，伪造它没有意义——真正的认证只有 AS 签发的 Bearer token。

IM 平台（钉钉 / 飞书 / 企业微信）继续使用 `X-ET-AI-MCP: 1` + 身份头，不受影响。

## 3. 完整交互流程

```
① POST /mcp  (initialize，无 token)
   └─ 401 + WWW-Authenticate: Bearer resource_metadata="https://host/pm/.well-known/oauth-protected-resource"

② GET /.well-known/oauth-protected-resource
   └─ { resource: ".../pm/mcp", authorization_servers: ["https://host/pm"] }

③ GET /.well-known/oauth-authorization-server
   └─ { issuer, authorization_endpoint, token_endpoint, registration_endpoint,
        code_challenge_methods_supported: ["S256"], token_endpoint_auth_methods_supported: ["none"] }

④ POST /oauth/register   (RFC 7591 DCR，客户端注册自己)
   └─ 201 { client_id, ... }

⑤ 浏览器打开 /oauth/authorize?client_id=...&redirect_uri=...&code_challenge=...&state=...
   ├─ 未登录：提示先登录 ET
   └─ 已登录：展示授权确认页

⑥ 用户点「同意授权」→ 302 redirect_uri?code=...&state=...

⑦ POST /oauth/token  (grant_type=authorization_code + code + code_verifier)
   └─ { access_token(JWT), token_type=Bearer, expires_in=3600, refresh_token }

⑧ 带 Authorization: Bearer <access_token> 重放 initialize → 200，拿到 Mcp-Session-Id
⑨ tools/list → 200
⑩ tools/call  → 200
⑪ access token 过期前用 refresh_token 换新 token（轮换，旧 token 失效）
```

## 4. 端点契约

### 4.1 受保护资源元数据（RFC 9728）

```
GET /.well-known/oauth-protected-resource
```
```json
{
  "resource": "https://host/pm/mcp",
  "authorization_servers": ["https://host/pm"],
  "scopes_supported": ["mcp"],
  "bearer_methods_supported": ["header"]
}
```

### 4.2 授权服务器元数据（RFC 8414）

```
GET /.well-known/oauth-authorization-server
```
```json
{
  "issuer": "https://host/pm",
  "authorization_endpoint": "https://host/pm/oauth/authorize",
  "token_endpoint": "https://host/pm/oauth/token",
  "registration_endpoint": "https://host/pm/oauth/register",
  "response_types_supported": ["code"],
  "grant_types_supported": ["authorization_code", "refresh_token"],
  "code_challenge_methods_supported": ["S256"],
  "token_endpoint_auth_methods_supported": ["none"],
  "scopes_supported": ["mcp"]
}
```

### 4.3 动态客户端注册（RFC 7591）

```
POST /oauth/register
Content-Type: application/json

{"client_name":"VS Code","redirect_uris":["http://127.0.0.1:33418/callback"]}
```
```
201 {"client_id":"...","client_name":"VS Code","redirect_uris":[...],
     "grant_types":["authorization_code","refresh_token"],
     "response_types":["code"],"token_endpoint_auth_method":"none"}
```

校验规则：
- `redirect_uris` 必填，只接受 `http`/`https` 绝对地址；
- 生成 public client（无 secret），保护完全依赖 PKCE。

### 4.4 授权端点

```
GET /oauth/authorize?client_id=...&redirect_uri=...&response_type=code
    &code_challenge=...&code_challenge_method=S256&state=...&resource=...&scope=mcp
```

校验：
- `response_type` 必须为 `code`；
- `code_challenge` 必填，`code_challenge_method` 必须为 `S256`；
- `redirect_uri` 必须与注册值**精确一致**；
- `resource`（RFC 8707）若声明，必须与本站 `.../pm/mcp` 一致（去尾斜杠比较）。

用户同意后：

```
POST /oauth/authorize   (application/x-www-form-urlencoded)
decision=approve|deny + 上述全部参数
→ 302 redirect_uri?code=...&state=...    (approve)
→ 302 redirect_uri?error=access_denied&state=...  (deny)
```

### 4.5 Token 端点

```
POST /oauth/token
Content-Type: application/x-www-form-urlencoded
Cache-Control: no-store
```

**authorization_code**：
```
grant_type=authorization_code&code=...&client_id=...&code_verifier=...&redirect_uri=...
→ 200 {access_token, token_type, expires_in, refresh_token, scope}
```

**refresh_token**：
```
grant_type=refresh_token&refresh_token=...&client_id=...
→ 200 新的 access_token + 新的 refresh_token（旧 refresh_token 立即失效）
```

错误统一按 RFC 6749 §5.2：
```json
{"error":"invalid_grant","error_description":"授权码无效或已过期"}
```

## 5. 服务端实现说明

### 5.1 代码结构

| 类 | 职责 |
|---|---|
| `McpOAuthMetadataController` | PRM 与 AS 元数据两个 well-known 端点 |
| `McpOAuthRegisterController` | DCR 客户端注册 |
| `McpOAuthAuthorizeController` | 授权确认页（Thymeleaf 模板）与授权码签发 |
| `McpOAuthTokenController` | 授权码兑换 / refresh 轮换 |
| `McpOAuthService` | 流程核心：客户端校验、授权码、PKCE、token 轮换 |
| `McpOAuthJwt` | access token 签发与验签（HS256） |
| `McpOAuthStore` | 授权数据存储：落库 `ai_mcp_oauth`（DCR client / 授权码 / refresh token），多节点共享 |
| `McpUserInterceptor` | `/mcp` 入口分流，Bearer 分支验签并装配 `AiChatContext` |
| `McpServerToolExecutor` / `McpServerTransport` | 匿名 `tools/call` 转 HTTP 401 |

模板：`et-ai/src/templates/mcp-oauth/{consent,login-required,error}.html`，打包后位于 `classpath:/templates/mcp-oauth/`。

### 5.2 认证分流

`McpUserInterceptor.preHandle`：

```
请求声明 X-ET-AI-MCP-MODE: oauth
  ├─ 有有效 Bearer → 验签 → 公司/许可/用户校验 → 绑定会话与 AiChatContext
  └─ 否则           → 401 + WWW-Authenticate（不进入匿名握手放行）

其它请求 → 现有逻辑：X-ET-AI-MCP + 用户令牌 / IM 身份头 / 握手阶段匿名放行
```

关键点：**401 必须是 HTTP 状态码**。`McpServerToolExecutor` 遇到匿名 `tools/call` 抛 `McpUnauthorizedException`，由 `McpServerTransport.handleToolCall` 转成 401 + `WWW-Authenticate`；回 200 包一层 JSON-RPC error 在客户端看来只是"工具执行失败"，永远不会触发授权。

### 5.3 access token

JWT（HS256），claims：

| claim | 值 |
|---|---|
| `sub` | ET `userId` |
| `companyId` | 用户所属公司 |
| `scope` | 默认 `mcp` |
| `aud` | `{站点基地址}/mcp` |
| `iss` | `{站点基地址}` |
| `exp` | 1 小时 |

资源服务器校验签名、`iss`、`aud`、`exp`，然后**再做一次**公司状态、许可、用户存在性校验——令牌有效不等于用户当前可用。

`{站点基地址}` 由当前请求推导（含 contextPath，如 `https://host/pm`），不写死域名。

### 5.4 密钥

签名密钥解析顺序：

1. 配置 `ai.mcp.oauth.signing-secret`（最高优先级；强制统一或轮换密钥时用）；
2. 数据库共享密钥：`ai_runtime_state`（`state_type=MCP_OAUTH_SIGNING_SECRET`，键 `mcp-oauth-signing:{ai.config.name}`）。首次使用时生成并落库，各节点、各次重启读同一个值；多节点并发首次启动只有一份生效；
3. 升级兼容：数据目录 `{dataRoot}/mcp-oauth/signing-secret` 存在旧密钥时导入库并沿用，已签发的 access token 仍可验签；
4. 数据库不可用时退回数据目录文件 / 进程内临时密钥（仅作降级兜底，此时多节点间可能验签不一致）。

因此连接同一数据库的多节点部署**不需要**显式配置 `signing-secret`；配置它只用于强制指定统一值或轮换密钥（轮换后旧 access token 至多 1 小时内失效，客户端会自动用 refresh token 换新）。

不足 32 字节的值会做 SHA-256 派生（HMAC256 要求 32 字节，但不该因为配短了启动失败）。

### 5.5 存储与生命周期

授权数据落库 `ai_mcp_oauth`（全局 schema，`oauth_kind` 区分类型；company_id 只记录归属、不参与查询）。多节点共享同一数据库，因此 authorize / token / refresh 请求可以落到任意实例，**无需会话粘性**：

| 数据 | `oauth_kind` | 有效期 | 重启 / 跨节点 |
|---|---|---|---|
| client（DCR） | `CLIENT` | 长期（不过期，清理任务不删） | 保留，客户端无需重新注册 |
| 授权码 | `CODE` | 5 分钟、单次 | 保留，任意节点可兑换 |
| refresh token | `TOKEN` | 30 天、轮换 | 保留，重启或换节点仍可刷新 |

- 授权码消费为数据库原子更新（`used 0→1` 的 CAS），多节点并发兑换同一授权码只有一次成功；PKCE 与参数校验在消费之前完成，verifier 写错不会把码烧掉；
- refresh token 轮换同样用 `revoked 0→1` 的 CAS，两个节点并发刷新只有一个成功，旧 token 立即失效；
- 过期记录由每日定时任务清理（分布式锁保证多节点只跑一次）；`CLIENT` 永久保留；
- 多节点部署前提：各节点连同一个数据库（企业版多节点本身满足）；各节点对外基地址（`iss`/`aud`）须一致；节点间时钟偏差过大会导致 JWT 提前或延后过期。

### 5.6 PKCE

- 只支持 `S256`；
- `code_verifier` 校验在**消费授权码之前**：verifier 写错不该把码烧掉；
- 校验通过后才 `consumeCode`，此后重放直接 `invalid_grant`。

### 5.7 refresh token 轮换

刷新时先吊销旧 token 再签发新 token。旧 token 再用返回 `invalid_grant`；若检测到已吊销 token 被重用，调用方可中断该客户端链（当前实现只返回错误，不做链式吊销）。

吊销是数据库原子条件更新（`revoked 0→1`），两个节点并发刷新同一个 refresh token 时只有一个能成功签发新 token。

### 5.8 安全措施汇总

| 措施 | 说明 |
|---|---|
| PKCE 强制 S256 | 没有 `code_challenge` 直接拒绝；verifier 校验在消费授权码之前 |
| `redirect_uri` 精确匹配 | 必须与 DCR 注册值完全一致，防授权码被引到别处 |
| 授权 POST 同源校验 | `Origin` 的 authority 与 `Host` 头不一致直接拒绝；无 `Origin`/`Host` 放行（避免误伤代理场景）。<br/>注意不能用 `apiBase()` 比对——它会优先用 Origin 推导基地址，等于自己跟自己比 |
| 显式同意 | 只有 `decision=approve` 才签发授权码，回车提交/缺参/未知值一律按拒绝处理 |
| refresh 轮换 | 刷新即吊销旧 token，旧 token 重放返回 `invalid_grant` |
| token 响应 | `Cache-Control: no-store`；未预期异常返回 `server_error`，不回显内部细节 |
| 页面输出 | Thymeleaf 自动转义；`client_name` 是客户端自报的不可信输入 |
| DCR 限流 | 每 IP 每分钟最多 10 次注册，超出返回 429。IP 取自 `X-Forwarded-For`（经反向代理时），代理不传该头会导致所有客户端共用同一计数 |
| 用户解析缓存 | access token → User 缓存 60 秒，减少高频工具调用的查询开销；用户被禁用后最多延迟 60 秒生效 |

### 5.9 页面渲染

确认页用 Thymeleaf 模板，变量经 `th:text`/`th:value` 自动转义。`client_name` 由客户端注册时自报，属于不可信输入，绝不能拼进 HTML。

授权端点未登录时只展示"请先登录"并给出登录链接；浏览器已登录 ET 时会直接展示确认页。

## 6. 运维配置

```yaml
ai:
  mcp:
    oauth:
      signing-secret: ''     # 留空即可：多节点通过数据库共享签名密钥；显式配置时各节点须一致；用于强制统一或轮换
      login-redirect: false  # 未登录访问授权页时 302 到前端登录并回跳（需前端配合，见 6.1）
```

### 6.1 前端回跳契约（可选）

`login-redirect: true` 时，未登录访问授权页会 302 到：

```
{base}/11Index/index.html?oauthRedirect=<urlencode(原授权 URL)>
```

**为什么不能只依赖 URL 参数**：CAS / 钉钉 / 飞书等 SSO 来回跳转后，URL 上的 `oauthRedirect` 可能丢失。前端需要把目标存进 `sessionStorage`（同一标签页内跨重定向保留），登录成功后优先读 URL、为空再读存储，消费即清空。

```js
const KEY = '__etai_mcp_oauth_redirect_v1';

// ① 入口：URL 有参数就落到 sessionStorage（SSO 跳走再回来时 URL 可能已没有它）
const fromUrl = new URLSearchParams(location.search).get('oauthRedirect');
if (fromUrl) {
    sessionStorage.setItem(KEY, fromUrl);
}

// ② 登录成功后回跳
function resumeOAuthAfterLogin() {
    const redirect = sessionStorage.getItem(KEY);
    if (!redirect) return;
    sessionStorage.removeItem(KEY);   // 消费即清空，避免下次登录误跳
    location.href = redirect;         // URLSearchParams 已解码过一次，不要再 decodeURIComponent
}
```

两个容易踩的点：

1. **不要二次解码**。`new URLSearchParams(...).get()` 已经自动解码，拿到的就是原始授权 URL；再 `decodeURIComponent` 会把回调地址里的 `%26` 等解开，`&` 一旦变成字面字符，授权 URL 的参数结构就被破坏。如果用字符串截取方式读取，才需要手动 `decodeURIComponent` 一次。
2. **sessionStorage 按标签页隔离**。用户在授权页新开标签页完成登录、原标签页残留参数时，新标签页读不到存储——降级为显示"请先登录"提示页，用户重新打开授权链接即可，不会错跳到别处。

该开关默认 `true`（前端已配套）。只有在前端未升级、无法消费 `oauthRedirect` 的部署上才需要显式设为 `false`——此时退回"请先登录"提示页，用户登录后重新打开授权链接即可，避免登录后丢失授权上下文。

部署前提：

- `/mcp`、`/.well-known/*`、`/oauth/*` 必须能从客户端和浏览器访问到；
- 授权确认页要求浏览器有 ET 登录态；
- 反向代理需透传 `Host` / `X-Forwarded-*`，`iss`/`aud` 依赖它推导出的基地址。

## 7. 限制与已知问题

1. **多节点依赖共享数据库**：授权数据落 `ai_mcp_oauth`、签名密钥落 `ai_runtime_state`，多节点须连同一数据库；数据库不可用时降级为单节点文件/进程内存储，此时重启失效且节点间不共享（独立版单机 SQLite 不存在该问题）。
2. **DCR 注册限流按实例计数**：每 IP 每分钟 10 次为单实例内存计数，多节点部署下实际阈值随节点数放宽；异常刷注册时才需关注。
3. **RFC 8414 路径形式**：issuer 带 contextPath（`/pm`）时，规范中的 path-insertion 地址是
   `https://host/.well-known/oauth-authorization-server/pm`，当前只在 `.../pm/.well-known/oauth-authorization-server` 提供。
   如果客户端的发现实现只认前一种，需要在网关层把该路径转发进来。
4. **scope 不参与工具过滤**：目前所有已授权用户看到全部工具。需要按用户/部门限制工具时，在 `tools/list` 按 scope 过滤。
5. **无客户端认证**：public client + PKCE，适用于原生/桌面客户端；服务端到服务端调用如需应用级凭据，可增加 `client_credentials`。

## 8. 排障

| 现象 | 原因 / 处理 |
|---|---|
| 客户端连接后不弹授权 | 确认返回的是 HTTP 401 且带 `WWW-Authenticate`；若 `initialize` 返回 200，说明请求没被判定为 OAuth 客户端，检查 `X-ET-AI-MCP-MODE: oauth` 或是否带了旧的 `X-ET-AI-MCP: 1` 路径 |
| 授权页显示"请先登录"但已登录 | 平台会话解析未覆盖 `/oauth` 路径；先登录 ET 再重新打开授权链接 |
| `invalid_redirect_uri` | 回调地址未在 DCR 注册，或与注册值不完全一致 |
| `invalid_grant: 授权码无效或已过期` | 超过 5 分钟或已被使用（含多节点并发兑换） |
| `invalid_grant: PKCE 校验失败` | 客户端 `code_verifier` 与授权时的 `code_challenge` 不匹配 |
| `invalid_grant: resource 与本站 MCP 端点不一致` | 客户端声明的 `resource` 与 `{base}/mcp` 不符（多包了一层路径、尾斜杠差异已兼容） |
| token 有效但 `/mcp` 仍 401 | 检查 `iss`/`aud` 是否由同一基地址推导（反代 Host 头丢失会导致不一致）；检查用户公司状态与许可 |
| 多实例 A 签发、B 验签失败 | 检查各节点是否连同一数据库、`ai.config.name` 是否一致（共享密钥按此区分）；若显式配置了 `ai.mcp.oauth.signing-secret` 须各节点一致；再检查各节点对外基地址推导的 `iss`/`aud` 是否一致（反向代理需透传 `Host` / `X-Forwarded-*`） |

## 9. 验收清单

- [ ] 无 token 请求 `initialize` 返回 401 + `WWW-Authenticate`
- [ ] PRM 与 AS 元数据可直接 GET
- [ ] DCR 返回 201 与 `client_id`；非法回调地址返回 400
- [ ] 浏览器已登录时看到确认页；同意后 302 带 `code` 与 `state`
- [ ] `POST /oauth/token` 返回 JWT + refresh token
- [ ] 带 Bearer 的 `initialize` / `tools/list` / `tools/call` 均 200
- [ ] refresh token 刷新成功，旧 refresh token 再用返回 `invalid_grant`
- [ ] 匿名 `tools/call` 返回 HTTP 401（不是 200 + JSON-RPC error）
- [ ] IM 平台路径（`X-ET-AI-MCP: 1`）行为不变

---

## 10. ET 作为 MCP 客户端接入外部 OAuth 服务器

前面 1~9 节讲的是「ET 作为 MCP **服务端**」。本节是反方向：ET 作为客户端去调外部 MCP 服务器。

### 10.1 两种授权类型

| grantType | 凭据范围 | 适用 |
|---|---|---|
| `client_credentials`（默认） | 公司级：管理员配一次，全公司共用同一 token | 外部服务器按应用授权 |
| `authorization_code` | 用户级：每个 ET 用户各自授权，token 按用户隔离 | 外部服务器按用户隔离数据 |

配置（`McpServer`）：

```json
{
  "name": "example",
  "transport": "http",
  "url": "https://api.example.com/mcp",
  "authType": "oauth2",
  "oauth": {
    "grantType": "authorization_code",
    "authorizationEndpoint": "https://auth.example.com/oauth2/authorize",
    "tokenEndpoint": "https://auth.example.com/oauth2/token",
    "clientId": "...",
    "clientSecret": "...",
    "scope": "mcp.read",
    "audience": "https://api.example.com/mcp"
  }
}
```

`clientSecret` 只在管理员的管理页填写；AI 工具 `mcp_client_save` 不接收凭据字段。

### 10.2 用户级授权的交互

授权入口在**对话中**，不在后台配置页：

```
用户发请求 → AI 调 mcp.{server}.{tool}
  → 该用户还没有 token
  → 工具结果返回 needAuthorization + authorizeUrl（不是报错）
  → AI 引导用户点授权链接
  → 浏览器打开外部授权页 → 用户登录外部账号 → 同意
  → 外部 AS 回调 ET → 换 token 并按用户保存
  → 用户回到对话重新发起请求 → 正常调用
```

### 10.3 回调地址

固定为 `{base}/api/ai/mcp-oauth/callback`，需在外部 AS 侧预注册。

`base` 取对外基地址（含 contextPath）：有请求上下文按当前请求 Origin/Host 推导，无请求上下文（工具执行线程 / 定时任务）回退 `com.easytrack.pm.config.xml.url.home-temp`（如 `https://<ET域名>/pm`）——因此 `home-temp` 需配置为用户浏览器可达的对外地址；不再单独配置 `ai.mcp.oauth.callback-base`。

该路径已加入平台登录白名单（`GlobalInterceptor`），安全边界由一次性 state（10 分钟）保证。

### 10.4 token 存储

- 用户级 token 落库 `ai_mcp_oauth`（`oauth_kind=USER_TOKEN`，键 `companyId:serverName:userId`，单条 upsert），多节点共享，并发保存不同用户不会互相覆盖；
- 授权 state 跨节点：先查本节点内存，未命中再读 Redis（可用时，TTL 自动过期）或 `ai_runtime_state` 兜底；因此外部 AS 回调可以落到任意节点（Redis 与数据库都不可用时退化为单节点生效）；
- access token 过期前 60 秒自动用 refresh token 刷新；401 时强制刷新一次，失败转为重新授权引导。

### 10.5 已知限制

1. **后台拉工具列表**：能力注册没有用户上下文，会回退用 `client_credentials` 拉 `tools/list`。这要求外部 AS 同时支持两种 grant；只支持 authorization_code 的服务器，工具在能力列表里不可见，用户也就无法触发授权。
2. **卡片渲染**：当前工具结果返回 `needAuthorization` + `authorizeUrl`，由 AI 转述引导；前端 `ai.chat.element.ts` 识别该标记并渲染"去授权"按钮尚未接入。
3. **会话数**：用户级授权的 MCP 会话按 `server:company:userId` 隔离，数量随授权用户增长，沿用现有 `reset` 清理。

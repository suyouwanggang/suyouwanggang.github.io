把外部系统或本系统的 HTTP 接口配置成本系统能力，供 AI 搜索和调用。

## 一、定位与入口

自定义 API 面向的是**已有 HTTP 接口**：既可以是外部系统的接口，也可以是本系统内部的接口（填相对路径，自动带当前调用者登录态）。不需要写代码，由管理员在页面上把接口的地址、方法、参数和请求头配置进来，系统按配置代为发起请求。

- 入口：管理后台 →「扩展」（自定义 API 能力列表）。
- 创建方式：优先用 **AI 对话创建**（见第二节），也可以按后续章节在页面上手工配置；两种方式读写同一份配置，可随时互相补充。
- 能力编码（apiCode）自动生成，形式为 `ext.{实例名}.{编码}`，其中「编码」是你在表单里填写的值。
- 中文名、编码保存后都可以修改；但编码已被智能体或脚本 API 引用后，修改需同步更新引用方。

## 二、创建方式：优先用 AI 对话创建

自定义 API 的配置接口已开放给 AI：描述接口地址、鉴权方式和参数，由 AI 调用管理接口完成创建，不必手工逐项填表。适合接口多、参数多，或先把接口跑通再细调的场景。

**怎么做**

1. 在对话里说明要接的接口与用途，例如：「把 `https://api.example.com` 的 `GET /v1/orders/{id}` 接进来，用 `Authorization: Bearer xxx` 鉴权，功能是查询订单详情」。
2. AI 会先确认再调用 `custom.api.project.save` 创建 API 项目（公共地址与公共请求头）、调用 `custom.api.save` 创建接口定义与参数。
3. AI 保存后是**草稿**，需要发布才对对话可用：发布用 `custom.api.publish`，停用用 `custom.api.disable`；查询用 `custom.api.list` / `custom.api.info`。项目发布（`custom.api.project.publish`）会级联发布组内草稿接口。
4. 发布后让 AI 用真实参数试跑一次：成功与失败都记在「日志」页签，也可打开该接口用右侧 AI 助手核对或修改。

**注意**

- **权限**：这些管理接口要求**公司管理员**，普通用户让 AI 创建或发布会失败。
- **表单内 AI 助手**：打开某个自定义 API 后，右侧助手可以继续按对话修改当前配置（如「把方法改成 POST」「加 pageNo / pageSize 两个查询参数」），改动即时落库并刷新表单；删除、停用、发布这类操作会先说明影响。
- **录入后核对**：AI 写进去的定义建议回表单看一遍——请求路径与参数名是否与接口一致、请求头凭据是否齐全、状态是否已发布。
- 手工配置的完整字段说明见后续章节；AI 创建后同样可以用表单继续编辑。

## 三、手工创建：先建 API 项目（公共地址与公共请求头）

同一系统的接口通常共用一个域名和一套鉴权。把这些公共部分放到 API 项目里，组内接口不必重复填写。

入口：左栏「API 项目」→「管理」→「新建项目」。

| 字段 | 怎么填 |
|---|---|
| 名称 | 项目分组名，如「ERP 生产接口」 |
| 服务器地址 | 组内共用地址前缀，如 `https://api.example.com`；留空则接口填完整 URL |
| 公共请求头 | 组内接口统一带上的头，如 `Authorization: Bearer xxx` |
| 说明 | 备注，仅展示 |

- 接口自己的地址填**相对路径**（如 `/v1/orders/{orderId}`），实际请求地址 = 项目服务器地址 + 接口地址。
- 项目「启用 / 停用」会级联处理组内所有接口：启用时一并发布草稿接口，停用时一并停用。
- 删除项目不会删除接口，组内接口回到「未分组」。
- 不建项目也可以：新建接口时地址直接填完整的 `http(s)://` 地址即可。

## 四、身份认证

外部 HTTP 接口不会自动带本系统的登录态，按场景选择认证方式：

| 场景 | 做法 |
|---|---|
| 外部接口 · 固定令牌 | 在项目或接口的请求头里配凭据 |
| 调本系统自身接口 | 填相对路径，系统自动注入调用者登录态 |
| 外部接口 · 动态签名 / 身份透传 | 写请求拦截器统一加签名头与身份头 |

**固定令牌 / API Key（最常用）**

- 在 API 项目的「公共请求头」放组内共用凭据（如 `Authorization: Bearer xxx`、`X-API-Key: xxx`），接口自己的「请求头」放仅该接口需要的头。
- 接口头与项目头同名时，接口头覆盖项目头。

**调用本系统自身接口**

- 请求路径**不要**写 `http(s)://`，填相对路径（如 `/api/et/project/...`）；系统按内部接口补全地址。
- 系统以**当前调用者的登录态**发起请求，自动注入 `Cookie`、`ET-AUTH-TOKEN`、`ET-AUTH-TYPE`；CLI 调用时为 `X-CLI-Token` + `ET-AUTH-TOKEN` + `ET-AUTH-TYPE: JWT`。无需手工配置凭据。

**动态签名、令牌交换、传递 ET 用户身份**

- 用于 HMAC 签名、按时间刷新的令牌、OAuth 取 token 等请求头里写不了的认证方式，以及把当前调用者身份传给对方系统。
- 需要**请求拦截器**：开发者实现 `HttpRequestInterceptor`（`intercept(ApiRequestBody, HttpRequest.Builder)`），注册为 Spring Bean 或打成 Java 插件。每次请求发出前统一追加请求头、修改 URL 或参数，下面有完整示例。
- 当前调用者通过 `AiChatContext.getCurrentContext().getUser()` 获取；内部请求和外部请求都会经过拦截器。
- 如果按接口 / 按用户注入令牌、做权限校验或改写返回值，可以用 `ApiHook` / `StaticApiHook`（按 apiCode 匹配，在执行前后回调），说明与示例见「脚本 API 接入指南」和插件开发指南的「API 钩子：ApiHook」。
- 插件写法见「监控看板 → 插件 → 开发指南」的「出站请求拦截」。

> 填了 `http://` 或 `https://` 开头的地址即视为外部请求，不会注入系统登录态，凭据必须在请求头里配置或由拦截器补充。

### 请求拦截器示例：HMAC 签名 + 传递 ET 用户身份

外部系统还需要知道「是谁在 ET-AI 里发起的调用」，这个身份同样要在拦截器里取出来传给对方：从 `AiChatContext.getCurrentContext().getUser()` 拿到当前调用者（对话 / 定时任务 / CLI / MCP 等链路都有上下文），写进约定的请求头并**一并纳入签名**。

以「对方要求 `X-Timestamp` + `X-Nonce` + `X-Sign` 头、签名串为 `方法\n路径\n时间戳\nnonce\n请求体\n用户ID\n公司ID`」为例（完整版放业务模块里加 `@Component`；Java 插件里去掉 `@Component` 写进插件 jar，同样生效）：

```java
@Component   // 注册为 Spring Bean 即自动生效，无需配置 bean 名
public class ErpSignInterceptor implements HttpRequestInterceptor {

    @Value("${ext.erp.appSecret}")
    private String appSecret;

    @Override
    public void intercept(ApiRequestBody body, HttpRequest.Builder builder) {
        String url = body.getUrl();
        // 只给目标外部系统加签名与身份头，内部请求和其它接口不受影响
        // （也可以按 body.getApiCode() 判断，如只处理 "ext." 开头的编码）
        if (url == null || !url.startsWith("https://erp.example.com/")) return;

        // 当前调用者；内部直调或自建异步线程可能没有上下文，需要判空
        AiChatContext ctx = AiChatContext.getCurrentContext();
        User user = ctx != null ? ctx.getUser() : null;
        String userId = user != null ? String.valueOf(user.getId()) : "";
        String userName = user != null ? user.getName() : "";
        String companyId = user != null ? String.valueOf(user.getCompanyID()) : "";
        String displayName = user != null && user.getDisplayName() != null
                ? URLEncoder.encode(user.getDisplayName(), StandardCharsets.UTF_8) : "";

        String ts = String.valueOf(System.currentTimeMillis() / 1000);
        String nonce = UUID.randomUUID().toString().replace("-", "");
        String path = url.contains("?") ? url.substring(0, url.indexOf('?')) : url;
        String bodyText = body.getRequestBody() == null ? "" : body.getRequestBody();
        // 身份信息并入签名串：对方验签通过即可确认身份头没有被篡改
        String sign = hmacSha256(appSecret,
                body.getMethod().toUpperCase() + "\n" + path + "\n" + ts + "\n" + nonce + "\n" + bodyText
                        + "\n" + userId + "\n" + companyId);

        builder.header("X-Timestamp", ts);
        builder.header("X-Nonce", nonce);
        builder.header("X-Sign", sign);
        // ET 调用者身份：头名按双方约定，值用 ASCII 安全的编码
        builder.header("X-ET-User-Id", userId);
        builder.header("X-ET-User-Name", userName);
        builder.header("X-ET-User-Display-Name", displayName);
        builder.header("X-ET-Company-Id", companyId);
    }

    private static String hmacSha256(String secret, String text) {
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(secret.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
            return HexFormat.of().formatHex(mac.doFinal(text.getBytes(StandardCharsets.UTF_8)));
        } catch (Exception e) {
            throw new IllegalStateException("HMAC 签名失败", e);
        }
    }
}
```

**用户身份怎么落到对方系统**：

- ET 的 `userId` 是本公司内的用户序号，通常不能直接当对方系统的账号用。对方要按账号/工号映射：可在拦截器里查映射表（如按 `user.getJobNumber()` 或 `user.getName()` 换成对方 `account`）后再写 `X-ET-User-Name`，或把映射放在对方系统按工号查出本地用户。
- 多公司共用同一套配置时务必带 `companyId`，否则对方无法区分不同租户的同名账号。
- 身份头必须和签名绑定（如上例把 `userId`、`companyId` 放进签名串），否则对方无法判断 `X-ET-User-*` 是不是被中间人改过或伪造的。
- 身份头的可信前提是双方 HTTPS 或内网直连、对方只接受带合法签名的请求。

要点：

- `ApiRequestBody` 上可取 `getUrl()`（已完成项目地址拼接与路径参数替换）、`getMethod()`、`getRequestBody()`、`getHeaders()`、`getApiCode()`；
- 拦截器对所有出站请求生效，**按目标地址或 apiCode 过滤**，不要给所有请求加签名头；
- 拦截器抛出的异常会被捕获并记录日志，请求继续发出——签名出错时要看服务端日志排查；需要强校验时由对方系统拒绝缺少合法签名的请求；
- 已配置的请求头在拦截器之前写入 `builder`，拦截器里可用 `builder.setHeader(...)` 覆盖同名头；
- 当前用户通过 `AiChatContext.getCurrentContext().getUser()` 获取，可取 `getId()` / `getName()` / `getDisplayName()` / `getCompanyID()` / `getJobNumber()`。

## 五、手工新建 API

入口：管理后台 →「扩展」→「新建」。保存后可在表单里继续编辑，或发布上线。

| 字段 | 怎么填 |
|---|---|
| 名称 | 给管理员和 AI 看的名字，如「查询订单详情」 |
| 编码 | 业务对象-动作（如 `order-query`），成为 apiCode 末段 |
| 请求路径 | 相对项目地址的路径，如 `/v1/orders/{orderId}` |
| 请求方法 | `GET` / `POST` / `PUT` / `DELETE` / `PATCH` |
| 描述 | 写清做什么、什么场景用（AI 判断何时调用的依据） |
| 关键词 | 逗号分隔，参与能力搜索加分 |
| 能力 | 逗号分隔，一般填 `execute` |
| 补充说明 | 返回字段、注意事项与调用示例 |
| 请求头 | 该接口独有请求头，同名时覆盖项目公共头 |

- 编码避免 `list`、`query` 这类离开上下文读不懂的名字。
- 请求路径中的 `{参数名}` 是路径参数占位符；填完整 `http(s)://` 地址时不再拼项目地址。

下方的参数子表（编辑态可增删、拖动排序）：

| 子表 | 说明 |
|---|---|
| 路径参数 | 名称须与路径中的 `{参数名}` 一致 |
| 查询参数 | 拼到 URL 查询串的参数 |
| 请求体参数 | POST / PUT / PATCH 的请求体字段 |

各子表每列填说明、类型、是否必填、示例。

## 六、状态、发布与验证

| 状态 | 含义 |
|---|---|
| 草稿 | 保存后默认状态；不会被 AI 搜索到，也不能被调用 |
| 已发布 | 进入 AI 检索与工具列表，可被智能体和脚本调用 |
| 已禁用 | 保留配置，但退出检索与调用；可重新发布 |

- 每次保存都会留下历史版本，可在「版本历史」页签查看和恢复。
- 验证：保存后可在右侧 AI 助手让模型用一组真实参数试跑；成功与失败都记录在「日志」页签（含耗时、错误信息）。

### 仅管理员执行与敏感操作确认

接口涉及删除、修改、发布等敏感操作时，可开启两个保护开关：

| 开关 | 字段 | 作用 |
|---|---|---|
| 仅管理员执行 | `requireAdmin` | 仅公司管理员可调用 |
| 执行前确认 | `confirmRequired` | 执行前弹确认卡片让用户确认 |

- `requireAdmin`：非管理员调用直接报错「不是公司管理员，不能执行此操作」。
- `confirmRequired` 配套字段：`confirmTitle` 标题（可带参数占位，如 `确认删除合同【{name}】`）、`confirmContent` 操作对象 + 后果 + 风险、`confirmType` 严重级别 `info` / `warn` / `danger`。

- 当前配置表单没有这两个开关的字段，用 AI 对话设置即可，例如：「把订单删除接口设为仅管理员可执行，并在执行前二次确认：标题…，内容…，级别 danger」——AI 会调用 `custom.api.save` 写入这些字段。
- 设置后可继续用 AI 修改或关闭；改动会记录在「配置变更」审计里，可核对 `confirmRequired`、`confirmTitle`、`confirmContent`、`confirmType`、`requireAdmin` 的变更。

## 七、排障

| 现象 | 处理 |
|---|---|
| AI 搜不到 / 调不到 | 确认接口已发布、所属项目未停用 |
| 404 | 检查项目地址与请求路径拼接是否正确 |
| 401 / 403 | 检查请求头凭据；外部接口不自动带系统登录态 |
| 调本系统接口报未登录 | 地址误写完整 `http(s)://` 会被当外部请求，改相对路径 |
| 路径参数没替换 | 检查 `{参数名}` 与路径参数表名称是否一致 |
| 参数校验报错 | 核对参数子表的名称、类型、是否必填 |

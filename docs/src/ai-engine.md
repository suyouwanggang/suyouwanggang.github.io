> 本文档面向需要在 EasyTrack 中接入 AI 能力的开发者，覆盖接口清单、鉴权约定、SSE 流式协议、请求/响应示例与最佳实践。

---

## 1. 概述

EasyTrack 内置一套 **AI 智能引擎**（AI Agent 平台），对外统一暴露在 `AiChatController` 中，路由前缀为 `/api/ai/chatController`。

引擎核心能力：

| 能力 | 说明 |
|---|---|
| **流式对话** | 兼容 `chat/completions`、`responses`、`anthropic` 三种接口形态的 SSE 流式对话，支持工具调用、思考过程、进度事件 |
| **能力（Tool/API）体系** | 系统内数百个业务能力以"工具"形式注册，AI 可自动搜索并执行，支持在线发现与刷新 |
| **结构化输出** | 支持 `json_schema` / `json_object` 结构化返回 |
| **智能体执行** | 通过 `agentDefineId` 执行预定义的 AI 智能体 |
| **文档能力** | 附件上传/下载等辅助能力 |
| **上下文快照** | 跨会话上下文持久化，支持 `sessionId` 续接 |

引擎请求核心链路：

1. **入口与校验**：`AiChatController` 接收请求并校验登录态与请求签名；对话页、IM、MCP / A2A 客户端、定时任务、子智能体与 CLI 等内部链路最终也进入同一引擎。
2. **上下文装配**：`ETOpenAiChatClient.chatCompletions(AiChatConfig)` 初始化 `AiChatContext`（模型、历史、页面上下文、会话与用户），按需复用结果缓存或挂接同 key 在跑请求，随后异步执行并返回 `SseEmitter`。
3. **拦截与编排**：`AiChatInterceptor` 生命周期链（`onChatStart` / `onRoundStart` / `onBeforeRequestSend` / `onDelta` / `onToolCall` / `onToolCallResult` / `onChatEnd` 等）贯穿全程，负责上下文注入、会话裁剪、快照恢复、记忆与结构化输出；能力按 `search → get_api_detail → execute` 逐层召回注入本轮工具。
4. **模型调用与工具闭环**：模型网关按 `apiFormat` 适配 `chat_completions` / `responses` / `anthropic`，流式解析思考、正文与工具调用；工具并行执行、结果回填后进入下一轮，直到产出最终答案或达到轮次上限（80 轮）。
5. **事件推送**：执行过程中的帧进入 `ChatEventBus`，由 `AiChatSseWriter` 统一格式化为 SSE 事件（含心跳与错误帧）推送给客户端；订阅方也可通过 ChatEvent 实时外送。

> `AiChatController` 只是对外 HTTP 入口之一：同一套引擎同时服务对话页、IM、MCP / A2A 与后台任务，接入方可从任一链路进入。

---

## 2. 引擎特征与亮点

> 一句话定位：ET-AI 不是"AI 框架"，而是**与业务深度绑定的有状态 AI 执行引擎**——把 API 当作「能力」而非「函数」，AI 可 **搜索 → 评价 → 选择 → 记忆 → 自动执行**。

### 2.1 对话与流式

| 特征 | 亮点说明 |
|---|---|
| **多协议模型网关** | 一套入口兼容三种接口形态，按 `provider.apiFormat` 自动适配请求构造与流解析：`chat_completions`（OpenAI Chat Completions）、`responses`（OpenAI Responses）、`anthropic`（Anthropic Messages），一个网关对接多家模型供应商 |
| **统一 SSE 事件协议** | 底层模型差异抹平为 **12 种事件帧**（`think` / `answer_delta` / `tool_calls` / `tool_result` / `finish` / …），内置自定义事件总线（ChatEventBus）+ 心跳保活 + 断线级联清理子上下文，前端只需实现一套协议 |
| **多轮工具调用闭环** | 思考（reasoning）→ 并行工具调用 → 结果回填 → 再生成，默认最多 **80 轮**（`ai.chat.max-tool-rounds` 可配，范围 1~500），工具级并行执行 + 自动重试 |

### 2.2 能力与工具体系

| 特征 | 亮点说明 |
|---|---|
| **统一能力注册体系** | `ICapabilityRegistry` 统一建模 **5 类能力**（本地 Tool / 声明式 Agent / 外部 MCP / 自定义 HTTP API / 系统 HTTP API），跨类型一次搜索，按 INTERNAL / MCP / CLI 三模式过滤，支持热刷新与向量语义描述 |
| **三层 API 注入架构**（业界独有） | `search → get_api_detail → execute_api_request`，数千个 API 由 AI 运行时逐层筛选、评分、分级注入；**未被选中的 API 根本不进 Context**，从源头避免 Token 浪费（架构级优化，优于协议级 Prompt Caching） |
| **API 语义搜索系统** | 语义 / 领域+意图 / 批量多意图 / 宽松兜底 **4 维搜索**，可插拔搜索策略 + 上下文感知推荐（最近使用 + 同领域奖励分）+ 隐式学习（未选中 API 自动衰减权重） |
| **参数解析容错** | 单引号 JSON、字段无引号、Java 注释、尾随逗号、Windows 路径 `\X`、裸 `@ref` 等 **11 种 LLM 输出格式问题自动修复**，AI 无需产出完美 JSON |
| **大参数捕获与引用**（业界独有） | `<et_var_ref id="ID">` 标签定义大参数 → `@ref:ID` 轻量引用，超长 / 特殊字符参数不直塞 tool_call，避免截断与转义错误，失败自动检测并引导重试 |

### 2.3 执行引擎

| 特征 | 亮点说明 |
|---|---|
| **AiChatInterceptor 生命周期拦截器** | 洋葱栈模型（进入正序、退出逆序，嵌套资源自动收尾）：请求级 `onChatStart` / `onChatEnd`、轮次级 `onRoundStart` / `onRoundEnd`、发送前 `onBeforeRequestSend`、响应与错误 `onResponseReceived` / `onResponseError` / `onRequestError`、模型切换 `onModelSwitch`、流式逐帧 `onDelta`、工具级 `onToolCall` / `onToolCallResult`、结果级 `beforeResultReturn`、取消级 `onCancel`。全链路**可修改**（改请求体 / 工具参数 / 工具结果 / 最终 answer·think），支持 Spring Bean 与 Java 插件两种注册方式，并可用 `context.addInterceptor()` / `removeInterceptor()` 在运行时动态增删；内置 40 余个实现（上下文注入 / 会话裁剪 / 上下文快照 / 长期记忆 / 结构化输出 / 自评价 / 防呆 / 指标与请求快照审计等），完整机制见下文「3. 引擎执行机制：拦截器链」 |
| **结构化输出** | `json_schema` / `json_object` 结构化返回，输出校验 + 自动重试（最多 3 次） |
| **AI 自评价 + 自动重答** | AI 运行时注册评价标准 → LLM-as-Judge 评判 → 不通过**自动重答**（标准保留再评价），全程在线闭环 |
| **智能会话裁剪** | AI 摘要替换长历史为 system 消息 + 独立线程池**后台预摘要**（随机 provider 防限速争抢）+ `dataMd5` 原始内容可追溯 |
| **计划执行 plan_execute** | DAG 依赖调度 + 无依赖自动并行 + 循环依赖 DFS 预检 + 每步独立模型（providerId）+ SSE 实时进度 + 断点恢复 |

### 2.4 记忆与上下文

| 特征 | 亮点说明 |
|---|---|
| **上下文快照持久化** | 跨对话恢复 API 权重 / 智能体栈 / 使用历史（`ContextSnapshotInterceptor`） |
| **记忆系统** | JDBC 持久化，个人 / 公司**双域**，自动注入 system prompt，支持 `@记忆:【key】` 引用语法 + LRU 访问追踪 |
| **页面上下文注入** | `pageContext` 将前端页面顶级对象注入，AI 感知当前页面状态，`sessionId` 跨请求续接 |

### 2.5 平台集成与生态

| 特征 | 亮点说明 |
|---|---|
| **智能体（Agent）平台** | 声明式 `AgentDefine` + 自动参数收集（ask_user 交互）+ 嵌套子智能体**隔离执行** + 执行审计 + 反馈系统 |
| **双向 MCP 集成** | Server + Client 双向，网关智能识别（网关型 / 静态型差异化注入），支持 HTTP+SSE / Stdio 传输，两阶段 DIALOG 用户交互 |
| **Skill 系统** | 声明式 YAML+Markdown 技能，工作区文件读写 / Python·Bash·Node 脚本执行 / Docker 沙箱，WatchService 热加载 + 依赖自动安装 + URL 远程导入 |
| **CLI 集成** | `ppm` 命令 365+ 能力：前缀匹配、能力分组发现、语义搜索、批量执行、管道 JSON 输出、JWT+HMAC 认证 |
| **用户交互 ConfirmTool** | confirm / select / multiselect / input 四类交互，同一 API 支持 INTERNAL（SSE 阻塞）与 MCP（两阶段 DIALOG）双模式，超时自动取消 |
| **Token 追踪与成本估算** | 按轮次明细追踪 + 缓存命中 / 未命中区分（promptCacheHitTokens）+ 内置四档价格成本估算 |

> 另含：文档与产出（Word / PDF / HTML / EPUB、Excel 报表、文件上传下载）、可靠性保障（请求重试 + 抖动退避 + 并发信号量、SSE 心跳、签名防重放、异步流式执行）、运维可观测（能力注册表在线热刷新 `refreshRegistry`、能力清单实时发现 `getApis`）。

---

## 3. 引擎执行机制：拦截器链（AiChatInterceptor）

引擎把一次 AI 对话的完整生命周期抽象为一条**拦截器链**。对话页、IM、MCP / A2A、定时任务、消息触发、子智能体、CLI 等入口最终都经过这条链；上下文注入、会话裁剪、上下文快照、长期记忆、结构化输出、防呆、指标与审计等内置能力本身也是以拦截器形式挂在链上的。接入方需要往引擎里加入自定义逻辑时，优先实现 `AiChatInterceptor`。

### 3.1 生命周期与执行顺序

接口所有方法均为 `default` 空实现，按需覆盖：

| 阶段 | 方法 | 触发时机 | 典型用途 |
|---|---|---|---|
| 请求开始 | `onChatStart(ctx)` | 整个请求开始，尚未调用模型 | 初始化资源、注入全局上下文、前置校验 |
| 轮次开始 | `onRoundStart(ctx, round)` | 每轮模型调用开始 | 修改本轮 `AiRequestInput`（messages / tools / 模型参数）、注入动态上下文 |
| 发送前 | `onBeforeRequestSend(ctx, url, body, headers)` | 请求体构建完成、HTTP 发送前 | 原地修改请求体 `body` 或请求头 `headers`（如非标准鉴权头） |
| 响应到达 | `onResponseReceived(ctx, statusCode, costMs)` | 收到 HTTP 响应头后、解析流之前 | 状态码与耗时监控 |
| 响应错误 | `onResponseError(ctx, statusCode, errorBody)` | 收到非 2xx 响应 | 采集错误码与错误体、告警 |
| 请求错误 | `onRequestError(ctx, error)` | 网络异常、超时、重试耗尽、流中断 | 记录异常、告警 |
| 模型切换 | `onModelSwitch(ctx, phase)` | 故障转移或轮末切换模型前 | 结算原模型段落的用量与结局 |
| 流式帧 | `onDelta(ctx, content, reasoningContent, toolMap)` | 每条 SSE delta 推送前（高频） | 改写正文 / 思考内容、干预工具调用累积 |
| 工具调用前 | `onToolCall(ctx, round, toolCalls)` | 工具执行前 | 修改工具参数、拦截敏感调用 |
| 工具执行后 | `onToolCallResult(ctx, round, toolCalls)` | 工具执行后 | 修改工具结果、失败重试、审计 |
| 轮次结束 | `onRoundEnd(ctx, round, hasToolCalls)` | 每轮结束 | 累计 token、提前终止 |
| 结果返回前 | `beforeResultReturn(ctx, answer, think)` | 最终答案返回前 | 改写最终答案 / 思考文本、触发重答 |
| 取消 | `onCancel(ctx)` | 客户端断开连接 | 清理中间状态 |
| 请求结束 | `onChatEnd(ctx, success)` | 整个请求结束（正常与异常均触发一次） | 清理、上报 |

**执行顺序（洋葱栈）**：

- 进入类阶段（`onChatStart` → `onRoundStart` → 发送 / 流式 / 工具各阶段）按 `@Order` 升序执行（值越小越先进入）；
- 收尾类阶段（`onToolCallResult`、`onRoundEnd`、`beforeResultReturn`、`onCancel`、`onChatEnd`）按逆序执行，保证嵌套资源按打开的相反顺序收尾；
- 一次请求可包含多轮（模型返回工具调用后进入下一轮），轮次级方法每轮都会触发；
- 单个拦截器抛出的异常会被捕获并记录日志，不会中断主流程。

### 3.2 注册方式与生效范围

| 方式 | 说明 |
|---|---|
| Spring Bean | 实现 `AiChatInterceptor` 并标注 `@Component`，启动时自动收集，作用于所有公司；`@Order` 控制顺序 |
| Java 插件 | 实现同一接口，插件加载时自动注册，无需 `@Component`；`plugin.json` 指定 `companyID` 时只对该公司生效 |

控制注解：

- **`@Order(n)`**：控制拦截器在链中的顺序；
- **`@MatchesToolInvocationSource`**：限定适用的调用来源（`INTERNAL` / `MCP` / `CLI` / `A2A` / `SCHEDULE` / `MESSAGE_ACTION` 等）。不标注时只在主流程 `INTERNAL` 生效，特殊来源需要显式声明；
- **`@ObservabilityOnly`**：标记纯观测型拦截器（只读上下文、不修改发给模型的内容，如指标、请求快照、生命周期事件）。`useSimpleAdapter=true` 的简单链路（内部解析 / 摘要等）默认不装配常规拦截器，但会装配标注此注解的观测型拦截器，避免观测盲区。会改动 prompt / messages / 工具集的拦截器不可标注。

其它约定：

- 结果缓存回放（命中同 key 缓存答案）不走模型，也不跑拦截器链；
- 运行时可通过 `ctx.addInterceptor(interceptor)` / `ctx.removeInterceptor(interceptor)` 动态增删，只对当前请求生效；动态加入的拦截器从后续轮次开始触发，已经结束的阶段不会补调；
- 拦截器内注入系统提示统一使用 `SystemPromptUtil.inject(...)`，不要手工往 `messages` 里塞。

最小示例：

```java
@Component
@Order(100)
public class AuditInterceptor implements AiChatInterceptor {

    @Override
    public void onToolCall(AiChatContext ctx, int round, List<ToolCallRequest> calls) {
        // 工具执行前：记录或修改参数
    }

    @Override
    public void onChatEnd(AiChatContext ctx, boolean success) {
        // 请求结束：清理、上报
    }
}
```

更完整的自定义拦截器示例、`SystemPromptUtil` 用法与插件打包方式见 [插件开发指南](./plugin-guide.html) 的「对话拦截器：AiChatInterceptor」。

### 3.3 与其它扩展点的区别

| 扩展点 | 作用范围 | 触发时机 | 典型场景 |
|---|---|---|---|
| `AiChatInterceptor` | 一次 AI 对话请求的完整生命周期 | 请求 / 轮次 / 模型调用 / 流式帧 / 工具 / 结果各阶段 | 上下文注入、审计、防呆、改写模型输入输出 |
| `ApiHook` / `StaticApiHook` | 每次 AI 执行 API / 工具 | 执行前 `preHandle`、执行后 `postHandle`、异常 `onError`、能力描述增强 `enhanceDetail` | 参数校验、结果脱敏、短路、补充参数说明 |
| `HttpRequestInterceptor` | 所有出站 HTTP API 请求（平台 API 与外部 API） | HTTP 请求发出前 | 统一追加签名头、身份透传、修改 URL / 参数 |
| 请求钩子（脚本 API 的 `hook` 节点） | `/api` 业务接口的 HTTP 请求 | 业务请求前 / 响应写出前 | 业务接口级前置校验与响应改写，与 AI 对话生命周期无关 |
| ChatEvent / Webhook | 引擎事件对外投递 | 对话各阶段事件产生时 | 外部系统订阅 `answer_delta` / `tool_call` / `request_start` 等事件 |

### 3.4 内置拦截器

引擎内置 40 余个拦截器实现（含 1 个惰性上下文基类 `LazyContextInterceptor`）。按职责可分为：

| 类别 | 主要内置实现 | 职责 |
|---|---|---|
| 上下文注入 | `MemoryContextInterceptor`、`ReferenceContextInterceptor`、`ConstraintLedgerInterceptor`、`ModelSystemPromptInterceptor`、`HookPromptContextInterceptor`、`SkillContextInterceptor`、`AppContextInterceptor`、`BootstrapContextInterceptor`、`McpContextInterceptor`、`McpClientContextInterceptor`、`A2aClientContextInterceptor`、`DevFileContextInterceptor`、`CapabilityPackInterceptor`、`SubAgentInterceptor`、`UnattendedModeInterceptor`、`SessionTitlePromptInterceptor` | 按需把记忆、用户 @ 引用、会话约束、模型系统提示词、技能 / 自举 API / App / MCP / A2A / 开发文件 / 能力包等上下文注入本轮请求 |
| 会话治理 | `ConversationPruneInterceptor`、`ContextSnapshotInterceptor`、`SessionRoleGuardInterceptor`、`SupplementDeliveryInterceptor`、`PendingSubAgentWaitInterceptor`、`PersonalLicenseGuardInterceptor` | 长会话裁剪与后台摘要、上下文快照恢复与保存、会话角色护栏、执行中补充输入与后台子 Agent 消息交付、个人版授权闸门 |
| 质量与防呆 | `EvaluationInterceptor`、`LoopGuardInterceptor`、`ExecuteGuardInterceptor`、`ToolFailureGuidanceInterceptor`、`LargeArgumentReminderInterceptor`、`ExecutionBudgetInterceptor`、`ThinkingBudgetInterceptor`、`VarRefInterceptor`、`StructuredOutputInterceptor`、`CapabilityBlacklistInterceptor` | 自评价与自动重答、死循环熔断、执行防呆、工具失败纠偏、大参数提醒与引用注册、执行 / 思考预算收敛、结构化输出、能力黑名单 |
| 输出与交付 | `ExcelDownloadInterceptor`、`FileDownloadInterceptor`、`LinkBaseUrlInterceptor`、`SubAgentTraceInterceptor`、`AiResultCacheInterceptor`、`AsyncTaskNoticeInterceptor`、`AsyncTaskResultNotifyInterceptor` | 文件 / Excel 自动下载、相对链接补全、子 Agent 过程回流、结果缓存写入、异步任务完成通知 |
| 模型与可观测 | `ModelCustomHeaderInterceptor`、`AiMetricInterceptor`、`RequestSnapshotInterceptor`、`ChatLifecycleEventInterceptor`、`CacheHitLogInterceptor`、`AgentExecLogInterceptor` | 模型请求自定义头、运行指标埋点、请求快照、生命周期事件发射、缓存命中日志、智能体执行日志 |

> 内置实现随版本演进，以上为当前版本的主要实现；具体以运行版本的 `AiChatInterceptor` 实现类为准。

---

## 4. 接入前提

1. **用户登录**：所有接口均需在**已登录**状态下调用，服务端会校验当前用户是否已登录，未登录返回 401。
2. **请求头签名**（必选）：AI 对话接口必须携带 `content-digest`（及 `content-date`）请求头，服务端**强制校验**，缺失或校验失败将拒绝请求，详见 [6.2 请求签名校验](#62-请求签名校验sha)。
3. **模型配置**：需在系统后台「智能体」模块中已配置可用的 AI Provider（模型网关），接入方通过 `provider` + `model` 字段指定。

---

## 5. 接口总览

| # | 方法 | 路径 | 说明 |
|---|---|---|---|
| 1 | POST | `/api/ai/chatController/chat/completions` | **核心流式对话**（SSE，功能最全） |
| 2 | POST | `/api/ai/chatController/chatClean` | 精简流式对话（跳过系统提示词、简化适配器） |
| 3 | POST | `/api/ai/chatController/chat/startTip` | 获取 AI 启动欢迎语（同步返回文本） |
| 4 | POST | `/api/ai/chatController/getApis` | 获取已注册的全部 AI 能力（API/Tool）定义 |
| 5 | POST | `/api/ai/chatController/refreshRegistry` | 手动刷新能力注册表（需企业管理员） |
| 6 | POST | `/api/ai/chatController/addFiles` | 上传 AI 附件文件 |
| 7 | GET | `/api/ai/chatController/download?fileId=xxx` | 下载 AI 工具生成的文件 |

> 注：接口 6（addFiles）依赖系统 Wiki/知识库组件。

---

## 6. 通用约定

### 6.1 登录鉴权

接口通过会话上下文获取当前用户，无需在 body 中传用户信息。若未登录，接口返回 **401**（前端收到 401 后通常弹出登录框）。

### 6.2 请求签名校验（sha）

`AiChatController` 在 `chat/completions`、`chatClean`、`chat/startTip` 中调用 `AiRequestShaCheckUtil.checkShaInput(param)` 进行签名校验，用于**防篡改与防重放**。

**签名计算方式**：

```
dateString  = 当前时间 UTC 字符串（GMT 格式）
value       = AES_encrypt(sharedShaKey)   // sharedShaKey 为前后端共享密钥
raw         = dateString + ":" + value + ":" + JSON.stringify(body)
content-digest = SHA1_hex(raw)            // SHA-1 十六进制字符串
```

**请求头**：

| Header | 说明 |
|---|---|
| `content-digest` | 上述 SHA-1 签名值（**必传**，缺失或校验失败即拒绝请求） |
| `content-date` | AES 加密的 GMT 时间，用于防重放；与服务器时间差超过 30 分钟视为无效 |

> ⚠️ **必选校验（对接规范）**：新接入方**必须**携带 `content-digest` 与 `content-date` 签名头；签名不匹配、或 `content-date` 时间与服务器差超过 30 分钟，请求将被拒绝。接入方必须保证请求体与签名 raw 串完全一致（字段顺序影响 SHA-1 结果）。
>
> 💡 **无兼容放行**：对话接口强制校验签名，缺少 `content-date` 或 `content-digest`、签名不匹配、时间超限一律拒绝（返回「非法请求！」或「页面参数被非法篡改！」）。

### 6.3 SSE 会话标识 `sse-client-id`

`chat/completions` 支持请求头 `sse-client-id` 标识客户端会话：

- 前端首次发起时生成一个 UUID 并复用于后续所有请求（用于定位/续接同一会话）；
- 若未传，服务端自动生成一个 UUID；
- 服务端在响应中会通过该标识关联上下文（见 `AiChatContext.bindRequestResponse`）。

### 6.4 响应内容类型

流式接口响应头：

```
Content-Type: text/event-stream;charset=UTF-8
Cache-Control: no-cache
Connection: keep-alive
X-Accel-Buffering: no
```

`X-Accel-Buffering: no` 用于避免 Nginx 等反向代理缓冲导致流式不实时。

---

## 7. 核心接口：AI 流式对话

### 7.1 接口定义

```
POST /api/ai/chatController/chat/completions
Content-Type: application/json
```

### 7.2 请求体：`AiRequestParam`

| 字段 | 类型 | 必填 | 说明 |
|---|---|---|---|
| `messages` | Array | **是** | 对话消息列表，OpenAI 格式（`role` / `content` / `tool_calls` / `tool_call_id`） |
| `model` | String | 否 | 模型名称，如 `gpt-3.5-turbo` |
| `provider` | Object | 否 | 模型网关；结构 `{id, apiurl, apiFormat?}`，`apiFormat` 默认 `chat_completions` |
| `stream` | Boolean | 否 | 是否流式（引擎固定 SSE 返回） |
| `sessionId` | String | 否 | 会话 ID，用于上下文续接 |
| `pageContext` | String | 否 | 页面上下文，注入页面顶级对象，供引擎理解当前页面状态 |
| `agentDefineId` | Integer | 否 | 预定义 AI 智能体 ID，执行时引擎按智能体定义运行 |
| `responseFormat` | Object | 否 | 结构化输出：`{type: "text"|"json_schema"|"json_object", jsonSchema?: {...}}` |
| `options` | Object | 否 | 透传的额外参数（如采样温度等） |
| `tool_choice` | Object | 否 | 工具选择策略 |
| `noContextSnapshotStore` | Boolean | 否 | `true` 时不保存上下文快照（跨会话记忆） |
| `sha` | String | 否 | 签名（亦可通过请求头传入） |

**messages 完整示例**（含多轮工具调用，基于真实对话精简并脱敏）：

```json
{
  "provider": {
    "id": "<你的模型网关ID>",
    "apiurl": "https://<你的AI网关地址>/chat/completions"
  },
  "model": "<模型名称>",
  "stream": true,
  "messages": [
    {
      "role": "user",
      "content": "查询我的待办情况",
      "reasoning_content": ""
    },
    {
      "role": "assistant",
      "content": "正在搜索待办相关能力…",
      "reasoning_content": "用户想查看自己的待办情况，先搜索系统中与待办查询相关的能力，找到合适 API 后再执行。",
      "tool_calls": [
        {
          "id": "call_xxx1",
          "type": "function",
          "function": {
            "name": "et_search_apis_by_intent",
            "arguments": "{\"intent\": \"查询我的待办列表\", \"keywords\": \"todo,list\"}"
          }
        }
      ]
    },
    {
      "role": "tool",
      "tool_call_id": "call_xxx1",
      "content": "[ApiMatchResult(score=1.0, apiDetail=AiApiDetail(definition=AiApiDefinition(apiCode=et.todo.list, apiName=【待办】查询指定类型待办详情列表, apiPath=/api/portal/home/todo/list, method=POST, desc=…), bodyFields=[ApiField(name=tabKey, …), ApiField(name=pageNo, …)]))]"
    },
    {
      "role": "assistant",
      "content": "正在查询我的待办列表…",
      "reasoning_content": "已找到待办查询接口 et.todo.list，参数为 tabKey、pageNo、pageSize，执行查询。",
      "tool_calls": [
        {
          "id": "call_xxx2",
          "type": "function",
          "function": {
            "name": "et_execute_api_request",
            "arguments": "{\"request\": {\"apiCode\": \"et.todo.list\", \"url\": \"/api/portal/home/todo/list\", \"method\": \"POST\", \"requestBody\": \"{\\\"tabKey\\\":\\\"task\\\",\\\"pageNo\\\":1,\\\"pageSize\\\":10}\"}}"
          }
        }
      ]
    },
    {
      "role": "tool",
      "tool_call_id": "call_xxx2",
      "content": "{\"code\":\"success\",\"data\":[{\"id\":123,\"title\":\"<待办标题>\",\"status\":\"待处理\",\"deadline\":\"2026-08-15\"}, …], \"page\":{\"totalRows\":5}}"
    }
  ]
}
```

> 说明：示例保留引擎真实请求形态（`provider` 网关 + `reasoning_content` 思考过程 + 多轮 `tool_calls`/`tool` 闭环），已对网关地址、内部接口与业务数据做占位脱敏。

### 7.3 SSE 流式响应协议

每个 SSE 消息的 `data` 为一段 JSON，结构为统一帧 `ChatSseFrame`：

```json
{ "type": "<事件类型>", "content": "<事件数据>", "flag": "AiResponse" }
```

| 字段 | 说明 |
|---|---|
| `type` | 事件类型，见下节 `SseFrameType` |
| `content` | 事件数据（按类型不同为字符串 / 对象） |
| `flag` | 固定标识 `"AiResponse"`，用于过滤非引擎消息 |

> 前端务必校验 `flag === "AiResponse"` 后再处理，避免误消费其他来源的推送。

### 7.4 事件帧说明（`SseFrameType`）

| 事件类型 | 说明 | content 形态 |
|---|---|---|
| `think` | 模型思考过程 | 增量文本 |
| `answer_delta` | 回答增量（流式） | `{round, data, delta, ...}` |
| `answer` | 完整回答 | 文本 |
| `tool_calls` | 触发工具调用 | 工具调用对象数组 |
| `tool_result` | 工具执行结果 | 工具结果 |
| `bound_records` | 全量轮次记录快照（请求结束前推一次；包含每轮的完整执行过程：回答、思考、工具调用与工具结果，用于前端恢复历史轮次并保持前缀缓存一致） | 轮次对象数组 |
| `token_usage` | token 用量统计 | 对象 |
| `plan_progress_data` | 多步骤计划进度（JSON，`type` 字段区分 page/batch/request） | 对象 |
| `restart` | 触发重答/重启 | 对象 |
| `finish` | 流结束 | 对象 |
| `server_error` | 服务端错误 | 错误对象（SSE event name 映射为 `error`） |
| `error_over_times` | 重试超限错误 | 错误对象（SSE event name 映射为 `error`） |

> 协议细节：`server_error`、`error_over_times` 通过 `SseEmitter.event().name("error").data(frame)` 推送，即收到 `event: error`；其余事件以普通 `data` 推送。引擎内部每 30 秒发送心跳注释行（`: keep-alive`）保持长连接。

### 7.5 完整接入示例（curl）

```bash
curl -N -X POST 'http://<host>:8081/api/ai/chatController/chat/completions' \
  -H 'Content-Type: application/json' \
  -H 'Cookie: <登录态 Cookie>' \
  -H 'sse-client-id: 550e8400-e29b-41d4-a716-446655440000' \
  -H 'content-digest: <SHA1(dateString:value:body)>' \
  -d '{
    "provider": {"id": "openai", "apiurl": "https://api.xxx.com/v1"},
    "model": "gpt-4o-mini",
    "stream": true,
    "messages": [
      {"role": "system", "content": "你是企业级智能业务助理。"},
      {"role": "user", "content": "查询我名下的项目列表"}
    ]
  }'
```

### 7.6 完整接入示例（前端：POST + SSE）

> ⚠️ 浏览器原生 `EventSource` 仅支持 GET，引擎接口为 POST，因此前端需使用 **fetch + ReadableStream** 或现成的 `fetchEventSource`（`@microsoft/fetch-event-source`）库。以下为系统前端 `src/service/openai/chat.ai.service.ts` 的真实接入方式。

```ts
import { fetchEventSource } from '@microsoft/fetch-event-source';

const body = {
  pageContext: undefined,                       // 可选：页面上下文
  provider: { id: provider.id, apiurl: provider.apiurl },
  model: provider.model,
  stream: true,
  messages,                                     // OpenAI 格式消息
  tools,                                        // 可选工具
};

// 1) 生成签名
const dateString = new Date().toUTCString();
const value = AES_encrypt(SHARED_SHA_KEY);
const raw = `${dateString}:${value}:${JSON.stringify(body)}`;
const sha1 = sha1Hex(raw);                       // 即 content-digest

// 2) 发起 POST SSE 流式请求
await fetchEventSource('/api/ai/chatController/chat/completions', {
  method: 'POST',
  openWhenHidden: true,
  headers: {
    'sse-client-id': sseClientID,                // 客户端会话 UUID
    'content-digest': sha1,
    'Content-Type': 'application/json',
  },
  body: JSON.stringify(body),
  signal: abort.signal,
  async onopen(response) {
    if (response.ok && response.headers.get('content-type')?.includes('text/event-stream')) return;
    if (response.status === 401) throw new FatalError();   // 密钥错误
    if (response.status === 499) { /* 登录失效，弹窗重登后重试 */ }
    throw new FatalError();
  },
  onmessage(event) {
    const data = event.data;
    if (!data || ['[DONE]', 'NONE', 'none'].includes(data.trim())) return;  // 结束标识
    const chunk = JSON.parse(data);
    if (chunk.flag !== 'AiResponse') return;     // 过滤非引擎帧

    switch (chunk.type) {
      case 'answer_delta':
        answerText += chunk.content.data || '';  // 累加增量
        break;
      case 'tool_calls':
        renderToolCall(chunk.content);           // 展示工具调用过程
        break;
      case 'tool_result':
        renderToolResult(chunk.content);
        break;
      case 'finish':
        onFinish(); break;
      case 'server_error':
      case 'error_over_times':
        showError(chunk.content); break;
    }
  },
});
```

### 7.7 服务端 Java 接入（复用引擎）

引擎内部也可被其他服务端模块直接调用：

```java
import com.easytrack.ai.agent.chatClient.chat.ETOpenAiChatClient;
import com.easytrack.ai.agent.chatClient.model.vo.AiChatConfig;
import com.easytrack.ai.agent.chatClient.model.vo.AiRequestParam;
import com.easytrack.ai.agent.chatClient.model.vo.StructuredOutputSchema;

// 1) 同步取回答（阻塞等待完整结果）
String answer = ETOpenAiChatClient.getInstance().chatGetAnswer(
    AiChatConfig.builder()
        .user(user)
        .param(param)
        .build());

// 2) 流式（异步返回上下文，可拿到 SseEmitter 推向客户端）
AiChatContext context = ETOpenAiChatClient.getInstance().chatCompletions(
    AiChatConfig.builder().user(user).param(param).build());
AiChatContext.bindRequestResponse(context, response, request);  // 绑定 HTTP 响应
return context.getEmitter();                                    // 返回 SseEmitter

// 3) 服务端结构化输出（优先级高于 param.responseFormat）
AiChatConfig.builder()
    .user(user)
    .param(param)
    .responseFormat(StructuredOutputSchema.jsonSchema("{...}")) // 要求输出符合 JSON Schema
    .build();
```

`AiChatConfig` 关键配置项：

| 配置项 | 说明 |
|---|---|
| `user` / `param` | 当前用户 与 请求参数 |
| `useSimpleAdapter` | `true` 使用简化适配器（chatClean 模式） |
| `skipSystemPrompt` | `true` 跳过引擎系统提示词注入，仅用自身 messages（适合 replan/摘要等纯技术调用） |
| `internalSilent` | 内部静默模式：不推 SSE 到前端（摘要等后台任务使用） |
| `responseFormat` | 结构化输出 Schema（服务端入口） |
| `dynamicSystemEnabled` | 是否启用动态系统上下文组装（默认开启） |
| `customizer` | 追加自定义回调（如 `c.getLoginAuth().extractFromRequest(request)`） |

---

## 8. 精简对话接口 chatClean

与 `chat/completions` 同构，但引擎以 **clean 模式** 执行：

```
POST /api/ai/chatController/chatClean
```

差异点：请求内部以 `skipSystemPrompt=true` + `useSimpleAdapter=true` 构建 `AiChatConfig`，即 **不注入引擎系统提示词、采用简化适配器**。适合纯文本对话、无需系统能力的场景，响应仍为 SSE 流。

---

## 9. 启动欢迎语 chat/startTip

同步接口，返回一段 AI 自我介绍欢迎语（≤150 字），用于前端对话框初始化展示：

```
POST /api/ai/chatController/chat/startTip
Content-Type: application/json
```

请求体示例：

```json
{
  "provider": { "id": "openai", "apiurl": "https://api.xxx.com/v1" },
  "model": "gpt-4o-mini",
  "stream": true
}
```

服务端会强制注入"作为企业级智能业务助理介绍自己"的系统指令，并设置 `noContextSnapshotStore=true`（不保存快照）。响应为 `BaseMvcResult<String>`，`data` 为欢迎语文本。

---

## 10. 能力发现与刷新

### 10.1 getApis：获取全部 AI 能力定义

```
POST /api/ai/chatController/getApis
```

返回 `BaseMvcResult<List<AiApiDefinition>>`，列出引擎当前注册的全部 AI 能力（业务 API + 工具 + 智能体），每个 `AiApiDefinition` 含能力编码、名称、描述、入参 Schema 等元数据。用于：

- 前端渲染能力清单 / 搜索；
- 接入方了解系统"能做什么"，从而编写准确的提示词。

> 引擎内部采用**三层能力架构**：`search`（海选匹配）→ `get_api_detail`（精选取参）→ `execute_api_request`（执行）。AI 在对话中通过这组工具自主完成"理解需求 → 找 API → 取参数 → 执行"。

### 10.2 refreshRegistry：手动刷新注册表

```
POST /api/ai/chatController/refreshRegistry
```

- 仅 **企业管理员** 可调用（非管理员抛 `ApiLogicException`）；
- 触发 `CapabilityRegistryRefreshEvent`（类型 `MANUAL_TRIGGER`），异步执行注册表刷新、缓存更新与向量库重建；
- 返回 `BaseMvcResult.success("注册表刷新已触发")`。

> 开发/运维场景使用：新增 `@Tool` 或 `@AiApiFunction` 能力后，服务端可通过该接口在线感知，无需重启。

---

## 11. 文件接口

### 11.1 addFiles：上传 AI 附件

```
POST /api/ai/chatController/addFiles
Content-Type: multipart/form-data
```

- 参数：`files`（可多个 `MultipartFile`）；
- 流程：校验后缀（`AttachUtils.checkFileSuffix`）→ 写入 Wiki 知识库（空间类型 `ai_file`）→ 返回文件 ID 列表；
- 返回：`BaseMvcResult<List<Integer>>`，`data` 为新建文档 ID 数组（作为附件引用）。

### 11.2 download：下载 AI 工具生成的文件

```
GET /api/ai/chatController/download?fileId=xxx
```

- 通过 `FileCacheManager` 查找缓存文件（文件不存在/已过期返回 404）；
- 支持 Range 断点下载（`RangeDownFileUtil.normalDownFile`），按文件后缀设置 `Content-Type`。

---

## 12. 接入注意事项

1. **流式连接保活**：接口每 30 秒发送 `: keep-alive` 心跳注释，代理层（Cloudflare/Nginx）需避免在 100 秒内掐断空闲连接；反向代理需透传 `X-Accel-Buffering: no` 或等价关闭缓冲。
2. **结束标识**：SSE 中 `[DONE]` / `NONE` 表示对话结束，客户端需据此结束累积。
3. **`flag` 过滤**：解析帧时先校验 `flag === "AiResponse"`，避免误处理非引擎推送。
4. **错误事件**：`server_error` / `error_over_times` 以 `event: error` 形式推送，前端应监听 error 事件。
5. **签名一致性**：`content-digest` 的 raw 串由 `dateString:value:bodyStr` 拼接，`bodyStr` 必须与请求体序列化结果**完全一致**（字段顺序影响 SHA-1 结果），签名已为必选，服务端与前端必须共用同一序列化方案。
6. **会话续接**：复用 `sessionId`（或 `sse-client-id`）可在多轮请求间保持上下文；需要关闭跨会话记忆时传 `noContextSnapshotStore=true`。
7. **结构化输出**：`responseFormat.json_schema` 要求输出严格符合 Schema，引擎不满足时自动重答修正，适合需要固定 JSON 结构的场景。
8. **能力注册**：系统新增能力后，生产环境一般随重启自动注册；调试期可用 `refreshRegistry`（管理员）热刷新。

---

*文档生成依据：`AiChatController.java`、`AiRequestParam.java`、`AiChatConfig.java`、`AiChatContext.java`、`AiChatSseWriter.java`、`SseFrameType.java`、`ChatSseFrame.java`、`AiRequestShaCheckUtil.java`、`HeartbeatWriterUtil.java`、`AiHttpChatAdapter.java` 及前端 `chat.ai.service.ts`。*

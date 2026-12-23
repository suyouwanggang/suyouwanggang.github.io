> 版本：`specVersion = 1.0`　更新：2026-12-20
>
> 面向集成方：把「AI 行为实时外送」（合规审计 / 实时风控 / SIEM / 自建监控）接到 ET-AI 输出侧事件流。

## 1. 数据链路

```
事件产生
  ├─ AiChatSseWriter.emit(...)（引擎写帧；生命周期事件由拦截器/特殊路径调用）
  │    ├─ 写前端 SSE（受 shouldPushSse 控制；内部静默、EVENT_ONLY 类型不写前端）
  │    ├─ ChatEventBus.publish(event)
  │    │    ├─ subscribe(listener)       同步，引擎内部机制专用（子会话转发/A2A 桥接/镜像）
  │    │    └─ subscribeAsync(listener)  异步有序，第三方 Java 扩展用
  │    └─ ChatEventExportService.emit(context, event)
  │         └─ 匹配订阅方 → 有界队列 → 独立线程池 POST Webhook（可选 HMAC 签名）
  └─ 生命周期事件：ChatLifecycleEventInterceptor（onChatStart/onChatEnd/onCancel）
       / SupplementDeliveryInterceptor.register（user_supplement）
       / ETOpenAiChatClient（缓存回放、镜像，不走拦截器链）
       → 仍经 AiChatSseWriter.emit（EVENT_ONLY 跳过 SSE）→ 事件总线/对外导出
```

**同源**：发给前端的事件与程序消费的事件是同一条 `ChatEvent(type, data, flag)`——前端看到的帧和外部收到的事件 data 结构一致。

## 2. 对外事件封装（Envelope）

Webhook 收到的请求体：

```json
{
  "specVersion": "1.0",
  "eventId": "a1b2c3d4e5f60718293a4b5c6d7e8f90",
  "occurredAt": 1797734878593,
  "companyId": 1000,
  "userId": 1008,
  "requestId": "3f2a...32位hex",
  "rootRequestId": "3f2a...32位hex",
  "sessionId": "sess-xxx",
  "round": 3,
  "type": "tool_result",
  "flag": "AiResponse",
  "data": { }
}
```

| 字段 | 类型 | 说明 |
|---|---|---|
| `specVersion` | string | 契约版本，当前 `1.0`。新增事件类型/新增字段向后兼容；破坏性变更才升版本 |
| `eventId` | string | 事件唯一 ID（32 位 hex）；接收方按它去重（at-most-once 投递，见 §5） |
| `occurredAt` | long | 产生时间（epoch ms） |
| `companyId` / `userId` | int | 归属公司/用户（Context 无用户时省略） |
| `requestId` | string | 本次 AI 请求追踪 ID（= `AiChatContext.contextUniqueId`，与 `ai_chat_request_snapshot` / `ai_tool_call_metric` 同源） |
| `rootRequestId` | string | 仅子会话事件出现：所属根请求 ID |
| `sessionId` | string | 会话 ID（`AiRequestParam.sessionId`，可空） |
| `round` | int | 当前轮次（子会话事件取根请求当前轮次） |
| `type` | string | 事件类型（见 §3） |
| `flag` | string | 引擎标准帧为 `AiResponse`；自定义事件省略 |
| `data` | any | 事件载荷：string / object / array，结构随 `type`；超过 `max-data-bytes` 时替换为 `{"truncated":true,"originalBytes":N,"preview":"..."}` |

### 请求头

| 头 | 说明 |
|---|---|
| `Content-Type: application/json; charset=utf-8` | |
| `User-Agent: et-ai-chat-event/1.0` | |
| `X-ETAI-Event` | 事件类型（同 `type`） |
| `X-ETAI-Request-Id` | 请求追踪 ID（同 `requestId`） |
| `X-ETAI-Timestamp` | 发送时间（epoch ms） |
| `X-ETAI-Signature` | 仅配置了 `secret` 时：`sha256=<Hex(HMAC-SHA256(secret, timestamp + "." + body))>` |
| `subscriber.headers.*` | 配置的附加头（如 `Authorization`）原样发送 |

签名校验（接收方伪代码）：

```python
ts = headers["X-ETAI-Timestamp"]
expected = "sha256=" + hmac.new(secret.encode(), (ts + "." + raw_body).encode(), hashlib.sha256).hexdigest()
assert hmac.compare_digest(expected, headers["X-ETAI-Signature"])
assert abs(now_ms - int(ts)) < 5 * 60 * 1000   # 建议校验时间窗
```

## 3. 事件类型清单

### 3.1 引擎标准帧（`SseFrameType`，`flag=AiResponse`）

> 下表的 data 是帧 `content`（即对外事件 envelope 的 `data`）。`think` / `answer_delta` 的 `delta=true` 表示追加到该轮对应文本，`false` 表示用 `data` 覆盖该轮文本；`round` 为轮次槽位。除 §3.3 的 EVENT_ONLY 类型外这些帧同时写前端 SSE；SSE 侧 `server_error` / `error_over_times` 的事件名映射为 `error`，其余走默认 message，对外 `type` 始终是枚举名。
>
> **Webhook 投递**：下表所有类型都走 `AiChatSseWriter.emit → ChatEventBus → ChatEventExportService` 对外导出通道。默认仅 `answer_delta` / `think` / `arguments_progress` 会被 `include-delta=false` 过滤（配置 `include-delta: true` 后也会推送），其余默认投递；最终是否投递到某个订阅方还受其 `events` 白名单与 `company-id` 过滤。

| type | 含义 / 触发时机 | data |
|---|---|---|
| `think` | 思考/过程增量：模型 reasoning 流、plan_execute 步骤进度旁白、大参数生成摘要、子会话（子 Agent/视觉）增量转发等 | `{"data":string,"delta":bool,"round":int}` |
| `answer_delta` | 回答正文增量 ⚠️ 高频（默认不外送）；也用于补充输入的提示文案、A2A 远端增量、PPT 生成旧路径 | `{"data":string,"delta":bool,"round":int}`；例外：PPT 生成旧路径 `writeSSEContent` 的 data 为 `{pptx_url:string}` 或 `{type:"ppt_generation", page_count:int, status:string, pptx_url?:string}`（非 delta 结构） |
| `tool_calls` | 模型发起工具调用；**每个工具一帧** | `{"data":{"id":string,"type":"function","function":{"name":string,"arguments":string}},"round":int}` |
| `tool_result` | 工具执行结果；**每个工具一帧**（`success` 在帧顶层，`data` 是发给 LLM 的 tool 消息结构） | `{"data":{"role":"tool","tool_call_id":string,"content":string},"round":int,"success":bool,"durationMs":long,"subTimings"?:[{"index":int,"apiCode":string,"durationMs":long}]}` |
| `answer` | 最终完整回答（正常结束、检查重答通过后一次） | `{"content":string,"think":string}`；若正文为空则 `content` 取思考内容、`think="思考内容等于回答"` |
| `finish` | 请求收尾帧（`token_usage` 之后、请求结束前） | `{"data": "stop" 或 "content_filter" 或 "tool_calls" 或 "length" 或 "not_finished" 或 "server_error"}` |
| `server_error` | 服务端/模型请求失败或终止性错误 | string 错误文本 |
| `error_over_times` | 重试/工具轮次超限、防呆强停、超时终止等 | string 原因文本 |
| `token_usage` | token 用量与估算成本（`finish` 前推；前 4 项是最后一轮明细，`total*` 是本次请求累计） | `{"promptTokens":int,"completionTokens":int,"reasoningTokens":int,"cacheHitTokens":int,"totalPromptTokens":int,"totalCompletionTokens":int,"totalTokens":int,"totalCacheHitTokens":int,"cost":number}` |
| `bound_records` | 全量轮次记录快照（请求结束前推一次，用于前端恢复历史/前缀缓存一致） | `[{"type": "NORMAL" 或 "RESTART", "restartReason": string, "content": string, "thinking": string, "tools": [{"id": string, "type": "function", "function": {"name": string, "arguments": string}}], "toolResults": [{"role": "tool", "tool_call_id": string, "content": string}]}]` |
| `restart` | 拦截器判定本轮回答不合格、触发重答（重跑前推） | `{"reason":string}` |
| `plan_progress_data` | plan_execute 步骤进度快照（`PlanProgressManager`）；当前后端只发 `step`/`end`，前端组件额外兼容 `page`/`batch`/`request`（预留） | `{"type": "step", "total": int, "items": [{"index": int, "status": "pending" 或 "running" 或 "done" 或 "failed", "goal": string}]}` 或 `{"type": "end"}` |
| `arguments_progress` | 工具参数生成进度（大参数直传监测，软阈值命中后节流推送；`finished=true` 为收尾帧） | `{"toolCallId":string,"toolName":string,"chars":int,"costMs":long,"reminded":bool,"finished":bool,"round":int}` |
| `session_title` | 会话标题更新（`set_session_title` 成功后，一请求最多一次） | `{"sessionId":string,"title":string}` |
| `async_task_finished` | 后台异步任务结果已投递到当前对话 | `AiChatTaskResultVo`：`{id,taskId,recordId,sessionId,taskType,status,title,content,fileId,fileName,contentType,downloadUrl,errorMessage,createTime,finishTime}`；`downloadUrl` 仅 `fileId` 非空时填充，`createTime/finishTime` 为 Date |

> 另有 4 个生命周期类型也在 `SseFrameType` 中，但只走事件总线/对外订阅、不写前端 SSE，见 §3.3。

### 3.2 交互/协议事件（业务事件，`flag` 省略）

| type | 含义 | data 简要 |
|---|---|---|
| `confirm` | 需要用户确认（确认卡片） | `ConfirmRequiredResponse` 或 `Map`（含 `confirmTaskId`/`kind`/`title`/`content` 等） |
| `confirm_done` | 确认已完成 | `{"type":"CONFIRM_DONE","apiCode":string,"taskId"?:string,"success":bool,"message":string}` |
| `sse-api-execute` | 能力执行统一通知（经 `execute_capability_request` 执行的能力；INTERNAL） | `{"apiCode": string, "capabilityType": string, "code": string, "url": string, "status": "success" 或 "failed", "result"?: any, "resultTruncated"?: bool, "error"?: string}`（`result` 超 8KB 截断并置 `resultTruncated`） |
| `sse-capability-changed` | 能力配置变更 | 变更数据 |
| `sse-backlog-changed` | 需求/用户故事变更 | 变更数据 |
| `app-file-change` | App 文件变更 | `{"appName":...}` |
| `push_event_form_batch_new` | 表单批量新建 | 事件数据 |
| `push_event_product_case_batch_new` | 产品用例批量新建 | 事件数据 |
| `generateWord` | 前端生成 Word 协作 | `{taskId,markdown,fileName}` |
| `open_report` | 打开报表 | `{"report":{...报表节点,含 url},"etObject":object}` |
| `get_web_page_context` | 获取页面上下文 | `{userId,taskId}` |
| `async_task_started` | 后台任务已启动 | `{"sessionId":...}` |
| `download_file` | 前端自动下载文件（文档/Excel/缓存文件） | `{"fileName":...,"method":"get","url":...}` |
| `link_menu` / `link_object` 等 | `send_message_to_user` 工具的消息类型（`messageType` 原样作 eventName） | `{content,title}` |

> 新业务事件会继续通过 `AiChatSseWriter.emit(String eventName, Object data, context)` 追加；接入方应对未知 `type` 做忽略并记录，不要因未知类型断链。
>
> **Webhook 投递**：本表所有业务事件同样经 `AiChatSseWriter.emit(String, ...)` 进入对外导出通道，不因前端是否消费而区分；是否送达受订阅方 `events` 白名单过滤。新增事件必须走 `AiChatSseWriter.emit`（`SseFrameType` 或字符串事件名）；直接写 `SseEmitter` 不会进入事件总线/Webhook。
>
> 事件发布入口已收敛：`download_file`（文件/Excel 下载拦截器、FileContentTool）与 PPT 生成过程的 `answer_delta` 原先直接写 emitter，现已统一走 `AiChatSseWriter.emit`，因此这些事件同样进入事件总线与对外推送；同 key 请求镜像也已改走 `AiChatSseWriter.emit`（独立 requestId 的 answer_delta/finish + 生命周期事件）。仍直接写 emitter 的只有：心跳注释（非事件）、MCP 协议帧（非 ChatEvent）。

### 3.3 生命周期事件（仅事件总线/对外订阅，不写前端 SSE）

| type | 含义 | data 简要 |
|---|---|---|
| `request_start` | 对话请求开始（含用户提问） | `{question, model?, sessionId?, recordId?, agentDefineId?, source, apiCode?, mirrored?}` |
| `request_end` | 对话请求结束（终态汇总） | `{success, finishReason, cancelled, forceStopped, timedOut, hasError, error?, durationMs?}` |
| `request_cancel` | 请求被主动取消（客户端断开/取消接口，由 `onCancel` 发出） | `{reason:"cancelled"}` |
| `user_supplement` | 执行中用户补充输入 | `{content, recordId?}` |

说明：
- 发射机制：由 `ChatLifecycleEventInterceptor`（`@ObservabilityOnly`、`@MatchesToolInvocationSource` 全来源）在 `onChatStart` / `onChatEnd` / `onCancel` 发出，覆盖 INTERNAL / 简单链路 / MCP / CLI 等；`user_supplement` 由 `SupplementDeliveryInterceptor.register` 发。缓存回放、同 key 镜像不跑拦截器链，由 `ETOpenAiChatClient` 直接补发 `request_start` / `request_end`。
- `request_start`：`question` 取最后一条 `user` 消息文本（支持字符串与多段数组，非文本段以 `[type]` 标出）。`source` 为 `INTERNAL` / `CLI` / `MCP` / `A2A` 等调用来源；CLI 额外带 `apiCode`，镜像请求带 `mirrored:true`。
- `request_end`：在请求 finally 出口发一次，`cancelled` 表示客户端断开/取消，`forceStopped` 防呆熔断，`timedOut` 时间预算耗尽；异常路径也会带上 `error`。
- 这 4 个类型只在事件总线 / 对外订阅可见，**不写前端 SSE**（前端不认识这些帧，避免无谓重渲染）；仍走 `AiChatSseWriter.emit` 同一入口，顺序与其它事件一致。
- MCP/CLI 是单次工具执行、不经引擎对话主循环，其 `tool_calls` / `tool_result` 帧可能不产生，但 `request_start` / `request_end` 一定成对出现。

## 4. 订阅方式

### 4.1 Webhook（推荐，外部系统）

`homedir/config/config.yml`：

```yaml
ai:
  chat:
    event-export:
      enabled: true
      include-delta: false          # 合规/风控通常不需要 answer_delta/think/arguments_progress
      queue-capacity: 5000
      worker-threads: 1             # 1 = 按产生顺序投递
      timeout-seconds: 5
      max-data-bytes: 0             # 0=不截断；可限制 tool_result 等大载荷
      subscribers:
        - name: siem
          url: https://siem.example.com/et-ai/events
          company-id: 1000           # 可选；空/0 = 全部公司
          events: [tool_calls, tool_result, confirm, finish, server_error]   # 空 = 除增量外全部
          headers:
            Authorization: "Bearer xxxxx"
          secret: "your-hmac-secret"
          timeout-seconds: 8
```

- 配置绑定后需**重启**生效（`@ConfigurationProperties` 启动绑定）。
- 激活时机：Bean 初始化只登记入口；**投递线程/HttpClient 延迟到 `EasyTrackInitCompletedEvent` 之后**（首个事件到来时懒激活兜底）才创建；`ai.config.disable-ai=true`（`AiSwitch.disabled()`）时不启动任何线程与连接。
- 支持多订阅方；按 `company-id` 与 `events` 白名单过滤。
- 返回 2xx 记成功；非 2xx / 超时 / 异常记失败并打 WARN 日志（不重试）。

### 4.2 Java 异步扩展点

```java
ctx.getChatEventBus().subscribeAsync(event -> {
    // 异步有序执行，不阻塞 SSE；异常被捕获，不影响引擎
});
```

- 仅用于同进程扩展；若订阅方可能慢（IO/网络），用 `subscribeAsync` 或走 Webhook。
- `subscribe(Consumer<ChatEvent>)` 是**同步**通道，只保留给引擎内部机制（子会话增量转发、A2A confirm 桥接、同 key 请求镜像），第三方不要使用。
- 退订：`unsubscribeAsync(listener)`。
- **需要更详细的执行日志**（轮次、工具入参/结果、请求体等）：优先用内置审计日志 + 请求快照（`ai.request-snapshot.*`）+ `ai.chat.request-dump-enabled`；进程内细粒度用自定义 `AiChatInterceptor`（`@Component`/Java 插件，只读标 `@ObservabilityOnly`，慢 IO 异步化），会话内事件可在 `onChatStart` 调 `subscribeAsync`。配置手册「事件与对外订阅（Webhook）→ 需要更详细的执行日志怎么做」有完整示例。

### 4.3 接收端解析示例（Webhook）

处理顺序建议：**先验签（基于原始字节）→ 按 `eventId` 去重 → 按 `type` 分发 → 忽略未知类型并记录 → 尽快返回 2xx**（不重试，at-most-once）。

Java（Spring Boot）示例：

```java
@RestController
public class EtAiEventController {
    private static final String SECRET = System.getenv("ETAI_WEBHOOK_SECRET"); // 与 subscriber.secret 一致

    @PostMapping("/et-ai/events")
    public ResponseEntity<Void> receive(@RequestBody byte[] rawBody,
                                        @RequestHeader("X-ETAI-Timestamp") String ts,
                                        @RequestHeader(value = "X-ETAI-Signature", required = false) String sig) {
        // 1) 验签：用原始字节，不要先反序列化再拼 JSON
        if (SECRET != null && sig != null) {
            long t = Long.parseLong(ts);
            if (Math.abs(System.currentTimeMillis() - t) > 5 * 60_000L) {
                return ResponseEntity.status(401).build();
            }
            String expected = "sha256=" + hmacHex(SECRET, ts + "." + new String(rawBody, StandardCharsets.UTF_8));
            if (!MessageDigest.isEqual(expected.getBytes(), sig.getBytes())) {
                return ResponseEntity.status(401).build();
            }
        }
        // 2) 解析 envelope
        JsonNode env = MAPPER.readTree(rawBody);
        String eventId = env.path("eventId").asText();
        String type = env.path("type").asText();
        JsonNode data = env.path("data");
        String requestId = env.path("requestId").asText();
        // 3) 分发（示例字段；完整结构见 §3）
        switch (type) {
            case "request_start" -> {
                String question = data.path("question").asText(null);
                String source = data.path("source").asText(null);
                // 记录提问/来源
            }
            case "tool_calls" -> { /* data.data: {id,type,function{name,arguments}}, data.round */ }
            case "tool_result" -> {
                boolean success = data.path("success").asBoolean();
                JsonNode toolMsg = data.path("data"); // {role:"tool", tool_call_id, content}
                // 记录工具执行结果
            }
            case "confirm" -> { /* 确认卡片内容；外部系统只订阅，不参与确认交互 */ }
            case "finish", "request_end", "server_error", "error_over_times" -> {
                // 终态：request_end 带 success/finishReason/cancelled/error/durationMs
            }
            default -> { /* 未知类型：记录后忽略，不要断链，也不要抛异常 */ }
        }
        return ResponseEntity.ok().build();
    }

    private static String hmacHex(String secret, String msg) {
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(secret.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
            byte[] d = mac.doFinal(msg.getBytes(StandardCharsets.UTF_8));
            StringBuilder sb = new StringBuilder();
            for (byte b : d) sb.append(String.format("%02x", b));
            return sb.toString();
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }
}
```

Python（最小接收示例）：

```python
import hashlib, hmac, json

def on_et_ai_event(headers, raw_body: bytes, secret: str | None):
    ts = headers.get("X-ETAI-Timestamp", "")
    sig = headers.get("X-ETAI-Signature")
    if secret and sig:
        expect = "sha256=" + hmac.new(secret.encode(), f"{ts}.".encode() + raw_body, hashlib.sha256).hexdigest()
        if not hmac.compare_digest(expect, sig):
            return "401", {}
    ev = json.loads(raw_body)
    t, data, rid = ev["type"], ev.get("data"), ev.get("requestId")
    if t == "request_start":
        log_start(rid, data.get("question"), data.get("source"), data.get("sessionId"))
    elif t == "tool_result":
        log_tool(rid, data.get("data", {}).get("tool_call_id"), data.get("success"))
    elif t in ("finish", "request_end", "server_error", "error_over_times"):
        log_end(rid, t, data)
    # 未知 type 记录并忽略
    return "200", {}
```

> 仅当接收端是 ET 前端（SSE）时才会接触“裸帧”形态；Webhook 接收方永远收到 §2 的 envelope，`data` 字段结构与 §3 描述一致。

### 4.4 前端 SSE 解析参考（非 Webhook 必需）

前端处理逻辑可作为理解 `data` 结构的对照：

```ts
// 1) 默认 SSE 帧（flag="AiResponse"）——对应 §3.1 的 SseFrameType：
//    {"type":"answer_delta","content":{"data":"...","delta":true,"round":1},"flag":"AiResponse","requestId":"..."}
const frames: Record<string, (chunk) => void> = {
  think:        c => appendOrReplace(c.content.round, 'thinking', c.content), // delta=true 追加，false 覆盖
  answer_delta: c => appendOrReplace(c.content.round, 'content',  c.content),
  tool_calls:   c => upsertTool(c.content.data, c.content.round),            // data={id,type:"function",function{name,arguments}}
  tool_result:  c => upsertToolResult(c.content, c.content.round),           // content={data:{role,tool_call_id,content},success,durationMs,subTimings?}
  answer:       c => { finalContent = c.content.content; finalThink = c.content.think; },
  finish:       c => { finishReason = c.content.data; },
  token_usage:  c => { usage = c.content; },
  bound_records: c => rebuildRounds(c.content), // data 是轮次数组
  // ... 其余见 §3.1；未知 type 查表为 undefined，直接跳过
};
if (chunk.flag === 'AiResponse') frames[chunk.type]?.(chunk);

// 2) 命名事件（event: confirm / download_file / ...，对应 §3.2）：
//    按 event.event 分发到 AI_CHAT_EVENT[eventName]，未单独处理的走通用总线 ai-event-{eventName}
```

说明：前端对未知 `type` 直接忽略（`frames[type]?.`）；外部 Webhook 接收方建议同样忽略未知类型并记录，避免 ET 新增事件类型时断链。

## 5. 投递语义与边界

- **投递语义**：at-most-once（不重试；接收方按 `eventId` 去重）。
- **队列与背压**：`queue-capacity` 有界，满时丢弃新事件并计数/限频告警；**不阻塞** SSE 写入路径。Java `subscribeAsync` 同样有界（每请求队列上限 2000，超限丢弃并限频告警），防止慢订阅者把内存撑爆。
- **顺序**：同一请求内事件按产生顺序入队；`worker-threads=1`（默认）时按序投递，多线程时仅保证单事件原子性、不保证跨事件顺序。
- **增量帧**：`answer_delta` / `think` / `arguments_progress` 默认不推送，`include-delta: true` 才送（流量大，慎用）。
- **结束保证**：请求正常结束以 `finish` 为准，异常以 `server_error` / `error_over_times` 为准；生命周期 `request_end` 在 finally 出口再给一次终态汇总（`success/finishReason/cancelled/forceStopped/timedOut/hasError/error/durationMs`）；子会话结束事件也带 `rootRequestId` 可关联。
- **前端断连不影响事件**：SSE 写失败（客户端断开）时仍会先发布/推送事件，再向上抛原 `IOException`（保持原有调用方行为）。
- **数据敏感**：`tool_result`、`answer`、部分交互事件含业务数据；配置订阅方前先确认接收端合规要求，必要时设 `max-data-bytes` 截断或只订阅需要的 `events`。
- **公司隔离**：`company-id` 过滤在入队前完成，不同公司订阅方不会收到对方事件。

## 6. 实现位置

| 类 | 职责 |
|---|---|
| `com.easytrack.ai.agent.chatClient.core.ChatEvent` | 事件模型（record：type/data/flag） |
| `com.easytrack.ai.agent.chatClient.core.ChatEventBus` | 每请求事件总线：同步 `subscribe` + 有序异步 `subscribeAsync` |
| `com.easytrack.ai.agent.chatClient.core.AiChatSseWriter` | 唯一发布入口：写 SSE（EVENT_ONLY 跳过）→ publish → 对外导出 |
| `com.easytrack.ai.agent.chatClient.core.AiChatLifecycleEvents` | 生命周期事件组装（question 提取、startExtra 合并、durationMs） |
| `com.easytrack.ai.agent.chatClient.interceptor.ChatLifecycleEventInterceptor` | 拦截器发射 request_start / request_end / request_cancel（@ObservabilityOnly，全来源） |
| `com.easytrack.ai.agent.chatClient.interceptor.SupplementDeliveryInterceptor` | `register` 时发射 user_supplement |
| `com.easytrack.ai.agent.chatClient.core.export.ChatEventExportProperties` | `ai.chat.event-export.*` 配置 |
| `com.easytrack.ai.agent.chatClient.core.export.ChatEventExportService` | Webhook 异步投递（过滤/队列/签名/计数） |

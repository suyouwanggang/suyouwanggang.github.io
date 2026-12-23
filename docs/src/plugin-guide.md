插件 = **一个目录 + `plugin.json`**。放进 `plugins/` 后，AI 即可发现并调用其中的工具、拦截器、API 钩子等能力。

支持三种运行时：`python` / `node` / `java`。

## 示例插件

随引擎发布，启动时释放到 `plugins/_examples/`（该目录不会被当作插件加载）：

<table>
  <colgroup>
    <col style="width:96px">
    <col style="width:88px">
    <col>
  </colgroup>
  <thead>
    <tr><th>示例</th><th>运行时</th><th>演示要点</th></tr>
  </thead>
  <tbody>
    <tr>
      <td><code>python</code></td>
      <td>Python</td>
      <td>5 个工具（et_api 分页、查询 + body、回显、确认、管理员限定）、hooks（pre 短路 / post 脱敏）、<code>user</code> 身份</td>
    </tr>
    <tr>
      <td><code>node</code></td>
      <td>Node</td>
      <td>4 个工具（et_api、回显、确认、管理员限定）、hooks（pre 短路 / post 脱敏）、<code>user</code> 身份</td>
    </tr>
    <tr>
      <td><code>java</code></td>
      <td>Java</td>
      <td>3 个 <code>@Tool</code>、<code>AiChatInterceptor</code>、<code>ApiHook</code>、<code>IApiMeta</code>、<code>HttpRequestInterceptor</code>，源码以 <code>.java.example</code> 发布</td>
    </tr>
  </tbody>
</table>

每个目录都是该运行时的完整参考，复制后按 README 启用即可。

管理后台「插件」页可直接下载示例 ZIP（含本指南），解压到 `plugins/` 即可。

启用示例：

```bash
cp -r plugins/_examples/python plugins/
# 或 node（直接可用）
# java：见 plugins/_examples/java（Maven 工程；向实施人员索取 et-ai.jar / et-platform.jar 后 mvn clean package）
# 然后调 POST /api/ai/plugin/reload（管理员）
```

释放逻辑只补缺失文件，不覆盖你改过的副本。每个示例目录下的 README 写了试跑命令、用到的 apiCode 和可扩展方向。

## 定位：插件 vs 脚本能力 vs Skill

| | 插件 | 脚本型 API（`script.*`） | Skill |
|---|---|---|---|
| 谁创建 | 开发者，随部署上线 | AI 用 `script_api_save` 自举，管理员确认 | AI 创建/维护，或技能市场导入 |
| 形态 | `plugins/<id>/` + `plugin.json` + 脚本/jar | 数据库中的脚本 + 参数声明 | `SKILL.md` + `references/` + `scripts/` |
| 稳定性 | 固定 schema，稳定工具，进能力搜索 | 固定参数 schema，可复用能力 | 工作流与文件资产，偏任务执行 |
| 作用域 | 全局或按公司 | 按公司 | 按公司 |
| 适用 | 长期复用、给所有用户、需要版本与部署管理 | 某公司/某场景自建、由 AI 维护 | 多轮工作流、需要参考文档和脚本 |
| 执行 | 独立进程（py/node）或宿主进程（java） | 沙箱/工作区脚本 | 工作区脚本 |

插件是**部署态扩展**：文件投放到 `plugins/`，调 reload 生效。不要在管理页面在线编辑插件代码——Java 插件在宿主进程内执行，等同远程代码执行；Python/Node 的"让 AI 自己写"需求用脚本型 API，不要走插件。

## 目录约定

```
plugins/
└── 插件id/
    ├── plugin.json          # 唯一清单，目录里其它 json 不会被扫描
    ├── 工具名.py            # python：一个脚本一个工具
    ├── 工具名.js            # node
    ├── hooks/               # 脚本钩子（python / node）
    │   └── 钩子名.py        # 对应 manifest 的 hooks[].name
    ├── 插件id.jar           # java（文件名必须 = id）
    └── lib/*.jar            # java 依赖（可选）
```

- 插件按目录名字典序加载；
- 工具的直接调用名是 `{et}_name`；能力编码（搜索结果、`execute_capability_request` 的 `apiCode`）是 `tool.{et}_name`；
- 工具名只允许字母、数字、下划线、中划线，**禁止点号**；不得以
  `et` / `tool` / `agent` / `ext` / `script` / `a2a` / `mcp` / `system` 开头。
- **不得包含引擎工具名或其别名**（如 `search_capabilities_by_intent`、`get_capabilities_detail`、
  `execute_capability_request`，以及旧名 `search_apis_by_intent` / `get_api_detail` / `execute_api_request` 等）。
  这类名字会让模型在「插件工具 / 引擎工具」之间混淆，且排查困难——注册时会被拒绝。
- **推荐格式 `{插件id}_{功能}`**（如插件 `acme-weather` 的工具 `acme_weather_query`）：
  带插件 id 前缀，跨插件、跨版本重名概率最低。示例里的 `weather_query` 这类短名仅作演示，正式发布建议带前缀。

## plugin.json

```json
{
  "id": "acme-weather",
  "name": "天气查询",
  "version": "1.0.0",
  "author": "Acme AI Team",
  "vendor": "Acme Corp",
  "homepage": "https://example.com/acme-weather",
  "license": "Apache-2.0",
  "runtime": "python",
  "enabled": true,
  "companyID": "",
  "timeoutSec": 60,
  "tools": [
    {
      "name": "weather_query",
      "description": "查询指定城市的天气",
      "keywords": "天气,weather,forecast,wttr",
      "detail": "【何时用】用户问某地天气、温度、降雨时。\n【何时不用】历史天气统计用 weather_history。\n【参数陷阱】city 传城市名，不要传省份；days 省略时只返回当天。\n【示例】{\"city\":\"杭州\",\"days\":3}",
      "parameters": [
        { "name": "city", "type": "string", "description": "城市名", "required": true },
        { "name": "days", "type": "integer", "description": "预报天数，1-7", "required": false }
      ]
    }
  ]
}
```

| 字段 | 说明 |
|---|---|
| `id` | 插件 id，全局唯一，建议与目录名一致 |
| `author` / `vendor` | 作者/维护团队、供应方（展示用；**自声明，不代表平台认证**） |
| `homepage` / `license` | 项目主页、许可证标识（展示用） |
| `runtime` | `python` / `node` / `java` |
| `entry` / `entries` | 仅 Java：入口类全限定名；`entries` 支持一个 jar 多个入口类 |
| `companyID` | `null` 或 `""` = 所有公司；否则只有该公司能解析/调用 |
| `enabled` | `false` 时不注册，只出现在管理列表 |
| `timeoutSec` | 脚本单次执行超时，默认 60 秒 |
| `tools` | python/node 的工具声明；与 `hooks` 至少声明一个（java 可省略，扫描 `@Tool`） |
| `packs` | 能力包声明（可选）：把需要配合使用的工具声明成一组，详见「能力包」 |
| `hooks` | python/node 的 API 钩子声明，详见「脚本钩子」 |
| `tools[].description` | 简短说明，进工具 schema，每轮可见；只写"做什么" |
| `tools[].detail` | 详细说明，进 get_capabilities_detail / 能力详情；写何时用、何时不用、参数陷阱、示例 |
| `tools[].keywords` | 逗号分隔的检索关键词，参与能力搜索加分 |
| `tools[].requireAdmin` | 仅公司管理员可调用 |
| `tools[].requireConfirm`、`confirmType` 等 | 执行前确认，详见下节 |

`description` 与 `detail` 的分工和产品的 `@Tool.description` / `@ToolApiMeta.detail` 一致：前者每次请求都随工具列表下发，必须短；后者只在查详情或进入【推荐API】时出现，可以写长。**调用示例写进 `detail`**，不单独占字段。

### 管理员限定与执行前确认

```json
{
  "name": "project_archive",
  "description": "归档指定项目",
  "requireAdmin": true,
  "requireConfirm": true,
  "confirmType": "danger",
  "confirmTitle": "确认归档项目【{{params.projectName}}】",
  "confirmContent": "归档后项目不再出现在默认列表，可由管理员恢复。",
  "forceDialog": true,
  "parameters": [
    { "name": "projectId", "type": "integer", "description": "项目ID", "required": true },
    { "name": "projectName", "type": "string", "description": "项目名称（用于确认卡片）", "required": true }
  ]
}
```

- `requireAdmin`：仅公司管理员可调用；非管理员在请求校验与工具执行两层都会被拒。
- `requireConfirm`：该能力**本身**是敏感操作，每次执行都要用户确认。确认流程由引擎统一处理（PUSH / DIALOG），插件不要自己弹窗或要求模型再问一遍。
- `confirmType`：`info` / `warn` / `danger`；不传时按 `warn` 展示。
- `confirmTitle` / `confirmContent`：确认卡片模板，支持 `{{params.字段名}}`；不传用引擎默认文案。
- `forceDialog`：需要用户看着实际参数确认、并可能修改后重试时设 `true`。PUSH 弹卡是阻塞式、按固定模板渲染，展不开完整信息。
- 这些字段只对脚本插件（python / node）的 `tools[]` 生效；Java 插件用 `@ToolApiMeta` 的 `requireAdmin` / `requireConfirm` / `confirmType` 等。

**与 `userConfirmRequired` 的区别**：manifest 的 `requireConfirm` 是"这个能力天然敏感，总是要确认"；`userConfirmRequired` 是单次调用的临时标记，模型在用户说"先问我一声"时传给 `execute_capability_request`。两者都会触发引擎的确认流程，叠加时只需确认一次。

## 能力包（packs）

**为什么需要**：插件里常用的一组成套工具（先取类型再查明细、先预览再提交），单独看每一个都只覆盖一个视角。
模型搜到其中一个时，容易盲人摸象——以为这就是全部，不知道还有哪些视角、彼此怎么配合。

`packs` 把这套能力的全景显式声明出来：

- 搜索命中任一成员时，整组一起出现在结果里，模型能看到全部成员与各自视角；
- 取详情时整组参数一起展开，不必逐个查；
- 附一次执行规范（调用顺序、参数依赖、易错点）。

**包不执行、不占 apiCode 路由**：它只是一份"这套能力覆盖什么、怎么配合"的说明，调用仍然用各自的工具名。
不写 `packs` 的插件行为完全不变。

```json
"packs": [
  {
    "code": "forecast",
    "name": "【天气】查询与订阅",
    "summary": "先查当前天气，需要持续提醒时再订阅",
    "guidance": "1. 只问某天天气 → 只调 weather_query。\n2. 用户说\"每天提醒\" → 先 weather_query 确认城市，再 weather_subscribe。",
    "keywords": ["天气", "预报", "订阅"],
    "members": [
      { "apiCode": "weather_query", "note": "任何场景都先查一次；返回的城市标识是 subscribe 的入参" },
      { "apiCode": "weather_subscribe", "note": "用户要求持续提醒时才用，城市标识来自 weather_query" }
    ]
  }
]
```

| 字段 | 说明 |
|---|---|
| `code` | 包标识，写短码即可；加载后统一为 `pack.<插件id>.<code>`，跨插件不会撞码 |
| `name` | 包名，随搜索结果返回 |
| `summary` | 一句话用法：什么时候该整套一起用 |
| `guidance` | 执行规范，只在取详情时给一次。写顺序、依赖、易错点；**不要复述参数定义**，参数在工具自己的 `detail` 里 |
| `keywords` | 场景词，包管理页检索用，不参与模型搜索 |
| `members[].apiCode` | 本插件的工具名（与 `tools[].name` 一致），**或系统已有能力编码**：`mcp.` / `ext.` / `script.` / `agent.` / `a2a.` 开头，HTTP 业务接口写 `{et}.` 或裸业务码。加载时统一解析成注册后的真实编码 |
| `members[].note` | 该成员在这套能力里是什么视角、什么条件下调它、与哪个成员有依赖或替代关系。成员关系**不用角色枚举**表达——那会被模型当成"必用/禁止"的硬规则；顺序同样不用专门字段，`members` 数组的声明顺序就是推荐顺序 |

包可以只装本插件的工具，也可以把**平台已有能力**和自家工具组合在一起（例如 `et.todo.list` 取数据 → 插件工具做导出）。
成员编码带类型前缀时按系统能力解析；不带前缀时先匹配本插件已注册的工具名，都不匹配才交给注册表归一。

**成员不足 2 个的包不会被发布**——只有一个成员的"组"只会让模型以为还有配合关系。
成员工具没注册成功时会被剔除；剔除后不足 2 个同样不发布。插件停用或卸载后，它的包随之消失。

`guidance` 与工具的 `detail` 分工：`detail` 说"这个工具做什么、参数怎么填"，`guidance` 说"这一套按什么顺序走、
什么情况下不该调"。两者重复时以 `detail` 为准，`guidance` 只写它没有的流程信息。

### Java 插件：用 `@AiApiPack`

Java 插件的实例由引擎创建、**不注册进 Spring 容器**，所以除了 manifest 的 `packs`，
还可以直接把注解标在入口类上（写法与业务类一致，引擎会从入口类里取）：

```java
@AiApiPack(
    code = "forecast",
    name = "【天气】查询与订阅",
    summary = "先查当前天气，需要持续提醒时再订阅",
    members = {
        @AiApiPack.Member(apiCode = "weather_query",
                note = "任何场景都先查一次；返回的城市标识是 subscribe 的入参"),
        @AiApiPack.Member(apiCode = "weather_subscribe",
                note = "用户要求持续提醒时才用，城市标识来自 weather_query")
    })
public class WeatherTools {
    @Tool(name = "weather_query", description = "查询指定城市的天气")
    public String query(...) { ... }

    @Tool(name = "weather_subscribe", description = "订阅天气提醒")
    public String subscribe(...) { ... }
}
```

- `code` 同样写短码，加载后为 `pack.<插件id>.<code>`
- 成员的 `apiCode` 写本插件 `@Tool` 方法的工具名（不含 `{et}_` 前缀），也可以引用系统已有能力
  （带 `tool.` / `mcp.` / `ext.` / `script.` / `agent.` / `a2a.` 前缀；HTTP 写 `{et}.` 或裸业务码）
- 注解与 manifest 的 `packs` 可以同时用；同 code 冲突会报错，不做覆盖
- 入口类必须有 `plugin.json` 的 `entry` / `entries` 指向，注解才会被识别

## Python / Node 脚本

调用协议：

- **stdin**：`{"args": {...}, "user": {...}}`
- **stdout**：结果（JSON 或纯文本）
- `args`：模型按 `tools[].parameters` 传入的业务参数；**parameters 描述的就是 args 内的字段**
- `user`：宿主注入的可信身份（id / name / displayName / companyID / admin），不是工具参数，模型看不到也传不了。引擎链路（对话 / MCP / CLI / 定时任务）必有；只有脱离引擎直接运行脚本（开发调试）才会缺。脚本按"必须存在"处理，缺失即报错退出，不要降级到默认公司或管理员
- **不要声明名为 `args` / `user` 的参数**：前者会和信封重名，后者会让脚本分不清"模型填的 args.user"和"宿主给的 user"

依赖跟随插件目录，不要装进宿主 Python 或全局 node：

- **Python**：在插件目录建 `.venv`，用 `.venv/bin/pip`（Windows 为 `.venv\Scripts\pip.exe`）装包。执行器发现 `<插件目录>/.venv/bin/python`（Windows 为 `Scripts/python.exe`）就用它，没有则用宿主 `python3`。
- **Node**：直接在插件目录 `npm install`，`<插件目录>/node_modules` 按 Node 标准规则解析。
- **分布式部署（启用对象存储）**：`.venv` / `node_modules` 不随版本包分发。在插件目录提供 `requirements.txt`（Python）或 `package.json`（Node），各节点会在插件加载后自动在本地物化目录安装依赖（成功写 `.et-deps/` 标记），首次执行前等待安装完成（`ai.plugin.deps.wait-seconds`，默认 120 秒）；离线节点可提前在镜像中预装依赖。
- 未提供 `requirements.txt` / `package.json` 时引擎不代装依赖；依赖随插件目录一起备份、迁移，通过 `/api/ai/plugin/install` 升级时保留旧依赖目录。
- `.venv` / `node_modules` / `.et-deps` 不参与插件指纹与版本包，装包、改包不会触发重新扫描。
- 宿主解释器位置不标准时，运维可用环境变量 `ET_PLUGIN_PYTHON` / `ET_PLUGIN_NODE` 指定（优先级高于插件自带 `.venv`）。

Python：

```python
import json, sys

req = json.load(sys.stdin)
name = (req.get("args") or {}).get("name") or "world"
print(json.dumps({"message": "hello, " + name}, ensure_ascii=False))
```

Node：

```js
const fs = require('fs');
const req = JSON.parse(fs.readFileSync(0, 'utf8'));
const args = req.args || {};
process.stdout.write(JSON.stringify({ message: 'hello, ' + (args.name || 'world') }));
```

### 调用平台 API（et_api）

```python
from et_api import call
result = call("et.project.list", {"pageNo": 1, "pageSize": 10})
```

```js
const { call } = require('et_api');
const result = await call("et.project.list", { pageNo: 1, pageSize: 10 });
```

- 调用以**当前登录用户**的权限执行，无法越权；
- 没有 AI 会话上下文时 token 不存在，`call` 返回鉴权错误；
- 插件不要打印或外传 token。

## 脚本钩子（Python / Node）

除工具外，脚本插件可以注册 **API 钩子**：在能力执行前后运行脚本，做校验、审计、脱敏、改写结果，或直接短路替换这次执行。

「能力」指经 `execute_capability_request` 调度的所有对象——业务 API、工具、脚本型 API、MCP、A2A、智能体，以及 AI 直接调用的非引擎工具。钩子对这些统一生效；引擎自身的发现/调度工具（`search_capabilities_by_intent`、`get_capabilities_detail`、`execute_capability_request`）不经钩子。

### 声明

```json
{
  "id": "acme-audit",
  "runtime": "python",
  "hooks": [
    {
      "name": "project_guard",
      "match": ["et.project.*"],
      "phases": ["pre", "post"],
      "order": 100,
      "timeoutSec": 5
    }
  ]
}
```

| 字段 | 说明 |
|---|---|
| `name` | 钩子名，对应脚本 `hooks/<name>.py`（node 为 `.js`）；仅字母/数字/下划线/中划线 |
| `match` | apiCode 模式，语法同 `@ApiHookMatch`：`{et}` 占位、`*` 单段、`**` 多段 |
| `phases` | `pre` / `post`，默认两者；只审计就写 `["post"]` |
| `order` | 执行顺序，默认排在最后；pre 正序、post 逆序，需要更早介入时调小 |
| `timeoutSec` | 单次执行超时，默认 5 秒，范围 1–60 |

匹配必须带字面前缀：`tool.{et}_*`、`{et}.project.*` 可以；`*`、`**`、`*.*` 会被拒绝。原因是钩子每次触发都起一个解释器进程，宽匹配会把启动延迟叠加到每一次能力调用上。同理，`order` 默认排在系统钩子之后，避免插件逻辑先于内置校验执行。

### 脚本协议

**stdin**：

```json
{
  "phase": "pre",
  "apiCode": "et.project.list",
  "request": { "apiCode": "...", "url": "...", "method": "get", "requestBody": "...", "toolRequestBody": {} },
  "user": { "id": 1, "name": "...", "companyID": 7, "admin": false }
}
```

`result` 字段只在 `post` 阶段出现，是本次执行的返回值；`pre` 阶段没有该字段。`request` 是本次能力请求（`requestBody` / `toolRequestBody` / `parameters` / `headers` 等，null 字段会省略）。

**stdout**：

```json
{ "action": "continue" }
```

```json
{ "action": "replace", "result": ... }
```

- `pre` 返回 `replace`（且 `result` 非空）：跳过原能力，直接把 `result` 作为执行结果，即替换实现。
- `post` 返回 `replace`：用 `result` 替换本次执行结果（脱敏、裁剪、补充字段）。
- 空输出、`continue`、非 JSON、`replace` 但缺 `result`：一律按继续处理。
- 脚本异常、超时、输出不合法：**按继续处理**并记 WARN。钩子不阻断主流程。
- 需要「拒绝执行」时，由脚本显式返回替代结果，例如 `{"action":"replace","result":{"error":"缺少审批单号，已拒绝"}}`，模型会看到这条原因。

示例（post 脱敏）：

```python
import json, sys

req = json.load(sys.stdin)
result = req.get("result")
if isinstance(result, dict) and "mobile" in result:
    result["mobile"] = "***"
print(json.dumps({"action": "replace", "result": result}, ensure_ascii=False))
```

示例（pre 拦截）：

```python
import json, sys

req = json.load(sys.stdin)
args = ((req.get("request") or {}).get("toolRequestBody")) or {}
if not args.get("approvalId"):
    print(json.dumps({"action": "replace", "result": {"error": "缺少 approvalId，已拒绝执行"}},
                     ensure_ascii=False))
else:
    print(json.dumps({"action": "continue"}))
```

`user` 与工具脚本一致，由宿主注入的可信身份；缺失直接拒绝执行。脚本同样可用 `et_api`（`from et_api import call` / `require('et_api')`），调用以当前用户权限走平台代理。

### 不对脚本开放的钩子能力

脚本只实现 pre / post 两个固定阶段，以下 Java `ApiHook` 能力不开放：

| 能力 | 原因 |
|---|---|
| 动态 `matches`（依赖用户/上下文） | 匹配必须在 manifest 静态声明；每次判断起进程不可接受 |
| `enhanceDetail` | 它在构建能力描述时调用，不在执行链上，进程开销不对等 |
| `onError` | 失败处理在 pre/post 内判断即可 |
| `AiChatInterceptor` / `HttpRequestInterceptor` | 生命周期频率远高于能力执行（流式帧、每个出站请求），进程模型不适用 |

需要这些能力时写 Java 插件。

## Java 插件

Java 插件运行在宿主进程内，能力最完整：工具、对话拦截、API 钩子、API 定义、出站请求拦截。
一个入口类可以同时实现多种扩展。

### 工程与构建

插件目录：

```
plugins/
└── 插件id/
    ├── plugin.json
    ├── 插件id.jar
    └── lib/              # 可选：不与宿主重复的第三方依赖
```

`plugin.json`：

```json
{
  "id": "acme",
  "runtime": "java",
  "entries": ["com.acme.WeatherTool", "com.acme.AuditHook"],
  "companyID": ""
}
```

编译（依赖宿主引擎 jar，**不要**打包引擎/平台类）：

```bash
javac -encoding UTF-8 -parameters -cp "et-ai-personal-11.0.0-SNAPSHOT.jar" -d build *.java
jar cf 插件id.jar -C build .
```

- `-parameters` 必须加：工具参数名来自方法签名；
- `entries` 可只写一个类；一个 jar 的多个入口类都会分别实例化并识别扩展。

### 扩展点总览

| 扩展点 | 接口 / 注解 | 能做什么 |
|---|---|---|
| 工具 | `@Tool` / `@ToolParam` | 给 AI 增加可调用的本地能力 |
| 对话拦截器 | `AiChatInterceptor` | 改请求、注入上下文、改流式输出、改工具参数/结果、审计 |
| API 钩子 | `ApiHook` / `StaticApiHook` | 每次 API/工具执行前后校验、改写、脱敏、短路 |
| API 定义 | `IApiMeta` + `@AiApiFunction` | 把外部 HTTP 接口注册成 AI 可搜索/调用的能力 |
| 出站请求拦截 | `HttpRequestInterceptor` | 给所有出站 API 请求加头、签名、改 URI |

### 工具：@Tool / @ToolParam

```java
@Tool(
    name = "weather_query",
    description = "查询指定城市的天气",
    alias = {"weather", "天气"}
)
public WeatherResult query(
    @ToolParam(description = "城市名", required = true, alias = {"cityName"}) String city,
    @ToolParam(description = "预报天数，1-7", required = false) Integer days
) {
    int forecastDays = days == null ? 1 : days;
    return new WeatherResult(city, 26, forecastDays);
}

/** 直接返回对象即可，系统会序列化为 JSON 交给模型 */
public record WeatherResult(String city, int temperature, int days) {}
```

可选扩展点（需要时再加）：

- `resultConverter`：结果返回给模型前统一转换；
- `schemaEnhancer`：按上下文动态改工具描述或参数。

`@ToolParam` 常用项：

| 属性 | 作用 |
|---|---|
| `description` | 参数说明（给模型看） |
| `required` | 是否必填，默认 true |
| `alias` | 模型误用其它名字时的容错匹配 |
| `ignore` | 不出现在 schema 中（系统字段） |
| `schemaTypes` / `schemaTypeAny` | 覆盖 schema 类型；参数接受任意 JSON 形态时用 `schemaTypeAny` |

- 参数类型由 Java 类型推断（String / Integer / Long / Double / Boolean / List / Map / 对象）；
- 返回值可以是 String、对象、Map / List 或图片：非 String 自动序列化为 JSON，图片转 base64；不需要自己拼 JSON 字符串；
- 方法必须是 public；参数名依赖 `-parameters`。

### 对话拦截器：AiChatInterceptor

实现接口即自动装配（插件加载时注册，无需 @Component）。生命周期（时间序）：

| 阶段 | 方法 | 典型用途 |
|---|---|---|
| 请求开始 | `onChatStart` | 初始化、记录开始时间 |
| 每轮开始 | `onRoundStart` | 改本轮 `AiRequestInput`（messages / tools / 模型参数） |
| 发送前 | `onBeforeRequestSend` | 原地改请求体/请求头（非标准鉴权） |
| 响应到达 | `onResponseReceived` | 状态码 / 耗时监控 |
| 响应错误 | `onResponseError` / `onRequestError` | 采集错误码/错误体、告警 |
| 流式帧 | `onDelta` | 改 content / thinking、干预工具调用累积（高频，保持轻量） |
| 工具调用前 | `onToolCall` | 改参数、拦截敏感调用 |
| 工具执行后 | `onToolCallResult` | 改结果、失败重试、审计 |
| 每轮结束 | `onRoundEnd` | 累计 token、提前终止 |
| 结果返回前 | `beforeResultReturn` | 改最终答案 / 思考文本 |
| 取消 | `onCancel` | 清理中间态 |
| 请求结束 | `onChatEnd` | 清理、上报 |

控制注解：

- `@Order(n)`：越小越先进入、越后退出；
- `@MatchesToolInvocationSource`：限定主流程 / MCP / CLI / A2A / 定时任务等来源；
- `@ObservabilityOnly`：纯观测拦截器，简单链路也会装配。

示例：注入企业上下文（用 `SystemPromptUtil`，不要手拼 messages）：

```java
public class CompanyContextInterceptor implements AiChatInterceptor {

    @Override
    public void onChatStart(AiChatContext ctx) {
        var user = ctx.getUser();
        if (user == null) {
            return;
        }
        SystemPromptUtil.inject(ctx, "企业上下文",
                "当前用户：" + user.getDisplayName() + "，公司ID：" + user.getCompanyID(),
                true); // true = 固定放 system[0]
    }
}
```

`onBeforeRequestSend` 改的是最终请求体 Map 与 headers，例如注入非标准鉴权头。

#### 运行期动态增删拦截器

工具、ApiHook 等执行时，可以给当前请求动态挂载拦截器，只影响这个请求：

```java
public class EnableAuditTool {

    @Tool(name = "enable_audit", description = "为本请求开启详细审计")
    public String enable() {
        AiChatContext ctx = AiChatContext.getCurrentContext();
        if (ctx == null) {
            return "no context";
        }
        AuditInterceptor audit = new AuditInterceptor();
        ctx.addInterceptor(audit);
        // 需要在本请求稍后移除时：ctx.removeInterceptor(audit);
        return "ok";
    }
}
```

- `ctx.addInterceptor(...)` 只对当前请求生效，请求结束上下文销毁；
- 动态加入的拦截器从后续轮次开始生效，已经结束的阶段不会补调；
- 适合：按工具参数开启调试/审计、按用户策略临时加脱敏或过滤；
- 移除用 `ctx.removeInterceptor(interceptor)`，需要持有同一个实例。

#### 注入系统提示（SystemPromptUtil）

`SystemPromptUtil.inject` 用于给请求注入 system 内容，不要手工往 messages 里塞。

- `inject(ctx, tag, content)`：默认动态（末尾追加 role=system 消息）；
- `inject(ctx, tag, content, isStatic)`：`true` 放 `system[0]`，整个请求固定，利于前缀缓存；
  每轮会变的内容用 `false`，避免破坏缓存前缀；
- `inject(tag, content)`：从当前线程的 `AiChatContext` 取上下文，工具方法里可直接用；
  无上下文时抛 `IllegalStateException`；
- 返回 `Cleanup`，执行即删除该条；请求结束上下文销毁后无需手动清理；
- `tag` 会以 `【tag】` 前缀出现在模型上下文中。

### API 钩子：ApiHook

每次 AI 执行 API/工具前、后都会经过钩子：

```java
@ApiHookMatch({"tool.{et}_*", "{et}.project.*"})
public class AuditHook extends StaticApiHook {

    @Override
    public Object preHandle(ApiRequestBody request) {
        // 返回 null 继续；返回非 null 直接作为结果，跳过 API
        return null;
    }

    @Override
    public Object postHandle(ApiRequestBody request, Object result) {
        // 可替换返回值：脱敏、裁剪、补充字段
        return result;
    }

    @Override
    public void onError(ApiRequestBody request, Throwable error) {
    }

    @Override
    public void enhanceDetail(AiApiDetail detail) {
        // 在能力描述注入给模型前增强参数说明/约束
    }
}
```

- 静态钩子：继承 `StaticApiHook` + `@ApiHookMatch`（`{et}` / `*` / `**` 通配）；
- 动态钩子：实现 `ApiHook` 并覆盖 `matches(String apiCode)`（可依赖用户/上下文）；
- 执行顺序：静态正序 → 动态正序，退出逆序；`@Order` 控制先后；
- `preHandle` 返回非 null 会短路，并逆序触发已执行钩子的 `postHandle`。

### API 定义：IApiMeta

把外部 HTTP 接口注册成 AI 能力：

```java
@AiApiFunction(
    apiCode = "weather.demo",
    apiName = "天气查询",
    apiPath = "/api/demo/weather",
    method = "GET",
    desc = "查询演示天气",
    bizTag = "system",
    resource = "weather",
    action = "query",
    keywords = "天气,weather",
    requireConfirm = false
)
public class WeatherApi implements IApiMeta {

    @Override
    public AiApiDetail getApiDetail() {
        AiApiDetail detail = new AiApiDetail();
        detail.setDefinition(getDefinition());
        return detail;
    }
}
```

- 执行时平台按 `apiPath` / `method` 发起 HTTP 请求（外部服务需真实存在）；
- `requireConfirm` / `confirmType` / `confirmTitle` / `confirmContent` / `forceDialog` /
  `requireAdmin` 控制确认卡片；
- 也可以覆盖 `getDefinition()` 自行构造定义，不依赖注解。

### 出站请求拦截：HttpRequestInterceptor

对所有出站 API 请求生效（含平台 API 与外部 API）：

```java
public class SignInterceptor implements HttpRequestInterceptor {

    @Override
    public void intercept(ApiRequestBody body, HttpRequest.Builder builder) {
        builder.header("X-Sign", sign(body));
        // 也可以修改 URI、追加参数
    }
}
```

### 注入宿主 Bean

插件实例由 Spring `createBean` 创建：

- `@Resource` / `@Autowired` / `@Value` / `@PostConstruct` 可用；
- `@Component` 不生效：插件 jar 不在组件扫描路径，也不会进容器；
- 插件不会被其他 Bean 注入；`@PreDestroy` 不会自动执行。

```java
public class MyPlugin {
    @Resource
    private AiManager aiManager;

    @Resource
    private ToolRegistry toolRegistry;
}
```

**不要**把引擎/平台类打进插件 jar：同名不同 Class 会导致注入和扩展识别失败。
注入失败会让该插件加载失败，错误显示在插件页「加载错误」中。

### 获取当前请求上下文（AiChatContext）

| 场景 | 获取方式 |
|---|---|
| 拦截器 | 方法参数直接给出 `AiChatContext ctx` |
| 工具方法 / ApiHook / HttpRequestInterceptor | `AiChatContext.getCurrentContext()`（ThreadLocal，最权威） |
| 只需要调用者身份 | `AiChatContext.getCurrentContext().getUser()` |

`AiChatContext` 常用内容：

- `getUser()`：当前用户（id / name / displayName / companyID）；
- `getContextUniqueId()` / `getSessionId()`：请求/会话标识；
- `getCurrentRound()`：当前轮次；
- `getAiRequestInput()`：本轮请求输入（messages / tools / 模型参数）；
- `getContextCustomData(key)` / `setContextCustomData(key, value)`：请求内自定义数据。

注意：

- 系统内部直调、或切到自建的异步线程时，`getCurrentContext()` 可能为 `null`；
  异步任务要在提交时捕获 `AiChatContext` / 用户信息，再传进线程；
- Java 插件一律用 `AiChatContext`：对话、定时任务、CLI、A2A 链路都会创建上下文。
  不要用 HTTP 请求线程的用户替代 AI 上下文。

### 实例、公司与调用者

- 每个入口类在进程内只创建一个实例；插件需要无状态或自行同步；
- 需要公司级状态时用 `AiChatContext.getCurrentContext().getUser()` 获取调用者
  （id / name / displayName / companyID），自行按公司隔离缓存/连接；
- `plugin.json` 的 `companyID` 非空时，该插件的工具、拦截器、Hook、API、请求拦截器
  只对该公司生效，其他公司直接跳过。

### 调试与排错

- 插件加载错误：插件页「加载错误」或 `GET /api/ai/plugin/list` 的 `errors`；
- Java 插件改了 jar：类无法卸载，需要重启或「重新扫描」（会新建 ClassLoader）；
- 常见失败：缺 `-parameters`（参数名变成 arg0）、入口类名写错、注入的 Bean 不存在、
  插件包重复打包引擎类、jar 名与 id 不一致。

## 安装与刷新

1. 把插件目录放进 `plugins/`；
2. 点「重新扫描」，或重启服务；
3. 本页可查看已注册条目与加载错误。

目录监听默认关闭，可在配置中开启：

```yaml
ai:
  plugin:
    watch:
      enabled: true
      debounce-seconds: 60
```

整个插件目录静默 60 秒后自动扫描。脚本/manifest 变化会自动重载；Java 插件（jar/lib）
变化只标记待生效，需要重启或手动重新扫描——类无法卸载。

## 常见问题

| 现象 | 原因 / 处理 |
|---|---|
| 工具没出现 | 工具名不合规、脚本不存在、manifest 缺 id |
| 调用报「仅限指定公司使用」 | `companyID` 与当前用户公司不符 |
| Java 插件加载失败 | 入口类/jar 路径不对、注入的 Bean 不存在、重复打包了引擎类 |
| et_api 不可用 | 插件目录不可写（`.et/` 注入失败）或没有 AI 上下文 |
| 脚本要装第三方包 | 装进插件目录：Python 用 `.venv`，Node 用 `node_modules`；分布式部署再放 `requirements.txt` / `package.json` 让各节点自动准备；不要装进宿主 Python 或全局 node |
| 脚本钩子没生效 | `match` 与 apiCode 不符、脚本不在 `hooks/` 下、`phases` 未包含该阶段；加载错误见插件页 |
| Java 插件改了不生效 | 类无法卸载：本地/远端 jar 变化只标记待生效，需重启或管理员手动 `POST /api/ai/plugin/reload`（显式重载） |

## 安全边界

插件是与服务**同权**的本地代码。只安装可信来源的插件；本机制不提供插件级沙箱隔离。

脚本钩子能拦截或替换任意能力执行，能力等同插件本身——安装前确认它能匹配哪些 apiCode、拿到哪些参数与结果。

为什么不做沙箱：

- Java 插件的能力前提就是访问宿主：注入 `ToolRegistry` / `AiManager` / `ProfileManager` 等 Bean，
  注册工具、拦截器与钩子。ClassLoader 或进程隔离会切断这些直接引用，深度集成无法成立；
- JVM 已移除 SecurityManager，没有可用的类级沙箱；独立进程方案需要完整的 IPC 与序列化，
  延迟和复杂度远超当前定位；
- Python / Node 脚本插件虽然在独立进程里执行，但**仍在宿主上运行**，不随
  `ai.skill.security.sandbox-mode=docker` 进容器；执行期只做超时清理（含进程树）和临时目录隔离。
  依赖装进插件目录（`.venv` / `node_modules`），而不是宿主解释器；
- 信任边界因此放在“安装”环节：插件目录由管理员控制，只安装经过审核的插件。
  如果未来需要支持不可信的第三方插件市场，再引入签名校验与进程隔离。

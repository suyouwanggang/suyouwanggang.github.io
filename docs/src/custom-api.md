> 用户在 EasyTrack 后台定义外部 HTTP API → 注册为 AI 可调用的能力 → 在项目管理的多个场景中调用
>
> **典型集成场景：** SAP 预算同步 / 金蝶财务凭证 / OA 审批流 / 供应商门户 / HR 系统

---

## 一、前置概念

### 1.1 两层结构

```
API 项目（CustomApiProject）          ← 服务分组，包含 baseUrl/公共头/认证配置
  └── API 定义（CustomApiDefine）      ← 具体接口，包含 路径/方法/参数/请求示例
```

一个项目对应一个外部系统（如 SAP 接口），项目下的每个 API 对应该系统的一个具体功能。

### 1.2 内部 API vs 外部 API

| 类型 | projectId | url | baseUrl | 典型用途 |
|------|-----------|-----|---------|---------|
| **内部 API** | =0 | `/api/...` | 无 | 注册系统自带但未在代码层注解的内部接口 |
| **外部 API** | >0 | 相对路径或完整 URL | 项目配置 | 对接三方系统：SAP/金蝶/企微/钉钉/飞书/OA |

### 1.3 企业集成场景

| 外部系统 | 领域 | 示例 API |
|---------|------|---------|
| **SAP BPC** | 预算财务 | 查询项目 WBS 预算、回写实际成本、获取成本中心 |
| **金蝶 K3** | 财务 | 同步付款计划、查询发票状态、获取科目余额 |
| **企业微信/钉钉** | 通讯审批 | 发送审批通知、查询组织架构、同步消息 |
| **OA 系统** | 审批流 | 发起审批流程、查询审批进度、撤回申请 |
| **供应商门户** | 采购 | 查询 PO 状态、确认交期、上传验收单 |

---

## 二、完整工作流程

### 业务场景：对接 SAP BPC 预算系统

**背景：** EasyTrack 中的项目从 SAP BPC 获取年度预算数据，项目完工后回写实际成本至 SAP。
项目经理需要 AI 能直接在对话中查询「项目编号 P2024-001 的年度预算执行情况」。

---

#### Step 1：创建 API 项目「SAP BPC 接口」

> 用户通过后台「项目API」→「新建项目」配置 SAP 服务器连接

| 用户操作 | 系统处理 |
|---------|---------|
| 1. 进入「后台开放平台」→「项目API」菜单 | 展示已有的外部 API 项目列表（分页） |
| 2. 点击「新建项目」| 弹出创建表单 |
| 3. 填写项目配置：<br>**项目名称：** SAP BPC 接口<br>**baseUrl：** `https://api.example.com:8443`<br>**公共请求头：** `{"Content-Type":"application/json"}`<br>**认证类型：** basic<br>**认证配置：** `{"username":"et_service","password":"xxxx"}`<br>**描述：** SAP BPC 预算业务数据接口 | 校验：<br> name ≤100、baseUrl ≤500、格式合法 |
| 4. 点击「保存」| → `POST /api/ai/custom-api/project/save`<br>→ `CustomApiProjectBiz.save()`<br>→ 写入 `ai_custom_api_project` 表（状态=0草稿）<br>→ 返回 `{id: 1001, name: "SAP BPC 接口"}` |
| 5. 列表页显示新项目「SAP BPC 接口」，状态「草稿」| |

---

#### Step 2：在项目中创建 API 定义「预算查询」

> 在「SAP BPC 接口」项目下创建具体的预算查询接口

| 用户操作 | 系统处理 |
|---------|---------|
| 1. 在项目列表点击「SAP BPC 接口」进入详情 | 展示该项目下的所有 API 列表 |
| 2. 点击「新建 API」| 弹出 API 定义表单 |
| 3. 填写基本信息：<br>**名称：** 项目预算查询<br>**编码：** `budget_query`<br>**URL：** `/sap/bpc/project/{projectCode}/budget`<br>**方法：** `POST`<br>**所属项目：** SAP BPC 接口（自动带入）<br>**描述：** 根据项目编码查询 SAP BPC 年度预算数据 | 校验：<br>name/code/url 必填<br>code 格式：字母数字下划线 |
| 4. 配置参数定义（paramSchema）：<br>```json<br>{<br>  "pathParams": [<br>    {"name":"projectCode","desc":"项目编码","required":true,"type":"string"}<br>  ],<br>  "bodyFields": [<br>    {"name":"year","desc":"预算年度","required":true,"type":"string"},<br>    {"name":"costType","desc":"成本类型","required":false,"type":"string"}<br>  ]<br>}<br>``` | 系统保存 JSON Schema |
| 5. 填写关键词：<br>**关键词：** `预算,项目预算,年度预算,BPC,budget`<br>**能力标签：** `query,finance,budget`<br>**补充说明：** `返回年度预算总额、已使用金额、剩余金额、预算执行率` | 用于 AI 意图搜索匹配 |
| 6. 😊 **AI 智能辅助**：用户可让 AI 根据名称和描述自动生成参数定义 | AI 分析名称/描述 → 推荐匹配的 JSON Schema |
| 7. 点击「保存」| → `POST /api/ai/custom-api/save`<br>→ 写入 `ai_custom_api` 表（状态=0草稿）<br>→ 返回 `{id: 5001, code:"budget_query"}` |

---

#### Step 3：再创建第二个 API「成本回写」

> 同一项目下继续添加 API

| 用户操作 | 系统处理 |
|---------|---------|
| 重复 Step 2，填写：<br>**名称：** 实际成本回写<br>**编码：** `cost_writeback`<br>**URL：** `/sap/bpc/project/{projectCode}/actualCost`<br>**方法：** `POST`<br>**描述：** 将项目实际成本回写至 SAP BPC<br>**关键词：** `成本回写,实际成本,cost,writeback`<br>**能力标签：** `write,finance,cost`<br>**补充说明：** `写入后返回 SAP 确认凭证号`<br>**参数：** pathParams:[projectCode] / bodyFields:[amount,year,period] | → 写入 `ai_custom_api` 表<br>→ 返回 `{id: 5002, code:"cost_writeback"}` |

---

#### Step 4：发布项目和 API

> 发布后 AI 才能搜索到并调用

| 用户操作 | 系统处理 |
|---------|---------|
| 1. 在 API 列表页勾选两个 API，点击「批量发布」| → API status = 1 (已发布) |
| 2. 返回项目列表，点击「发布」「SAP BPC 接口」项目 | → 项目 status = 1<br>→ 触发 `CapabilityRegistryRefreshEvent`<br>→ `CustomHttpApiRegistry.refresh()` 重新加载<br>→ API 注册到 `ApiRegisterProviderManager` |
| 3. 验证：在 ppm 命令行搜索 | `ppm list \| grep budget`<br>→ `[CUSTOM_HTTP] et.custom.budget_query - 项目预算查询` |

---

## 三、定义完成后的系统效果

### 3.1 注册为三层架构的能力

```
ICapabilityRegistry
  └── CustomHttpApiRegistry (CapabilityType.CUSTOM_HTTP_API)
        ├── et.custom.budget_query      → AiApiDetail (含参数/示例/拼装后的URL)
        └── et.custom.cost_writeback    → AiApiDetail
```

### 3.2 AI 可通过三层架构搜索到

```
AI: search_apis_by_intent("查询项目预算") 
  → 命中 et.custom.budget_query（评分 0.91）
  → 返回 {apiCode, score, briefDesc}
```

---

## 四、调用场景

### 场景 1：AI 智能对话（最常用）

> **入口：** 用户在 AI 对话中提问

**用户输入：**
```
查一下项目 P2024-001 今年的预算执行情况
```

**AI 执行链路：**

```
1. AI 意图识别 → "查询项目预算执行"
2. search_apis_by_intent("查询项目预算")
   → 匹配到 et.custom.budget_query（评分 0.91）
3. get_api_detail("et.custom.budget_query")
   → 获取完整 API 定义：
     baseUrl = https://api.example.com:8443  (来自项目)
     url = /sap/bpc/project/{projectCode}/budget
     bodyFields: [{year, costType}]
4. execute_api_request(
     apiCode="et.custom.budget_query",
     requestBody={projectCode:"P2024-001", year:"2024"})
   → CustomHttpApiRegistry 拼装：
     URL: https://api.example.com:8443/sap/bpc/project/P2024-001/budget
     Headers: {"Content-Type":"application/json"} + AP自定义头
     Body: {"projectCode":"P2024-001", "year":"2024"}
   → HTTP POST → SAP BPC 响应
5. AI 解析结果 → "P2024-001 项目年度预算 500 万，已执行 320 万，执行率 64%"
```

**前端展示：**
```
✅ 项目P2024-001 2024年度预算执行情况：

预算总额：5,000,000.00元
已执行：  3,200,000.00元（64%）
其中：
  - 人工成本：1,800,000.00元
  - 材料成本：1,000,000.00元
  - 设备租赁：400,000.00元

剩余预算：1,800,000.00元
```

---

### 场景 2：智能体中主动调用

> **入口：** 用户在智能体（如「项目预算监控助手」）中对话

**智能体配置：**

```yaml
name: 项目预算监控助手
apis:
  - et.custom.budget_query          ← 显式授权
  - et.custom.cost_writeback        ← 显式授权
---
## 指令
1. 用户输入项目编号后，自动调用 budget_query 查询预算
2. 如预算执行率 > 80%，提醒用户关注超支风险
3. 用户确认后调用 cost_writeback 回写成本
```

**AI 执行链路：**

```
用户：监控 P2024-001 的预算
  → 智能体 agent_execute → 注入 system prompt
  → AI 自动调 budget_query → 获取预算数据
  → 发现执行率 64% < 80%，无需告警
  → 输出：「P2024-001 预算执行率 64%，处于健康范围」
```

---

### 场景 3：工作流节点触发

> **入口：** 项目里程碑达成时，自动触发智能体

**配置方式：** 在 AI 智能体中配置定时检查逻辑，或在业务事件（如项目阶段关口）中触发 auto-execute

```
业务事件：项目 P2024-001 达到「设计评审完成」里程碑
  → 触发智能体 auto-execute
  → system prompt 指示 AI 自动查询预算执行情况
  → AI 调 budget_query → 获取预算数据
  → 输出预算执行报告
  → 发送到企业微信群（调用企业微信 API）
```

---

### 场景 4：页面菜单/报表集成

> **入口：** 在项目中嵌入「预算查询」按钮

**配置方式：** 通过系统的菜单权限配置，将 AI 对话预填充特定 prompt

```
项目经理在项目详情页中点击「AI 预算分析」
  → 前端调用 AI 对话接口，预填充：
    "请分析当前项目【P2024-001】的预算执行情况"
  → AI 自动调 et.custom.budget_query
  → 结果直接展示在项目页面的侧边栏
```

---

## 五、API 调用时的 URL 拼装规则

### 5.1 外部 API（projectId > 0）

```
项目 baseUrl:    https://api.example.com:8443
API 相对路径:    /sap/bpc/project/{projectCode}/budget
路径变量替换:    projectCode = P2024-001
完整请求 URL:    https://api.example.com:8443/sap/bpc/project/P2024-001/budget

请求头合并:
  项目公共头:     {"Content-Type":"application/json"}
  API 自定义头:   {"X-Source-System":"EASYTRAK"}
  合并结果:       {"Content-Type":"application/json","X-Source-System":"EASYTRAK"}

认证传递:
  auth_type=basic → Headers 自动追加 Authorization: Basic xxx
```

### 5.2 内部 API（projectId = 0）

```
URL = /api/xxx → 指向本系统内部接口
→ 不走外部 HTTP，由当前系统处理
→ 用于注册项目中需要的、但无 @AiApiFunction 注解的内部接口
```

---

## 六、权限与状态管理

| 操作 | 权限 | 说明 |
|------|------|------|
| 查看项目/API 列表 | 登录用户 | 仅展示本公司数据 |
| 创建/编辑项目 | 管理员 | 需要 `AdminAccessCheckAdapter` |
| 创建/编辑 API | 管理员 | |
| 发布项目 | 管理员 | 发布后项目下的 API 才对 AI 可见 |
| 发布 API/批量发布 | 管理员 | API 被注册到能力注册表 |
| 禁用 | 管理员 | AI 搜索不到禁用的 API |
| AI 对话中调用 | 登录用户 | 由 `execute_api_request` 工具代理调用 |

**状态流转：**

```
草稿 (0) ──发布──→ 已发布 (1) ──禁用──→ 已禁用 (-1)
                ↑                      │
                └─────── 启用 ──────────┘
```

---

## 七、API 注册与刷新链路

```
用户发布 API → status = 1
  → CustomApiBiz.publish()
  → 触发 CapabilityRegistryRefreshEvent
  → CustomHttpApiRegistry.refresh()
     → 扫描 ai_custom_api 表，过滤已发布 + 所属项目已发布的
     → 为每条记录构建 AiApiDefinition + AiApiDetail
     → 注册到 ApiRegisterProviderManager
       apiCode 格式: {prefix}.custom.{code}
       如: et.custom.budget_query
  → 搜索索引重建
  → AI 可搜索到
```

---

## 八、自定义 API 在能力体系中的位置

```
能力注册中心（ApiRegisterProviderManager）
  ├── ToolCapabilityRegistry         ← @Tool 本地工具
  ├── AgentCapabilityRegistry        ← 声明式智能体
  ├── McpClientCapabilityRegistry    ← MCP 服务器工具
  ├── CustomHttpApiRegistry          ← ← 自定义 API（本文）
  └── HttpApiRegistry                ← 系统内部 HTTP API
```

自定义 API 与系统内置 API 在 AI 视角**完全一致**——统一通过 `search_apis_by_intent` 搜索、`execute_api_request` 调用，AI 不需要区分是内置还是自定义。

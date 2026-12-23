> 版本：2026-12-07
> 读者：实施、客户 IT、需要在脚本/CI 中调用能力的团队

ET-AI CLI 是命令行客户端：登录、查询能力、执行能力。发行包内的可执行文件名为 `ppm-cli`，下文命令统一写作 `ppm-cli`。

CLI 与服务端通过三个接口交互，本身不包含业务逻辑，调用权限与在系统内一致。

---

## 一、获取与安装

### 获取发行包（免 JVM，推荐）

发行包是一整份目录，目标机器不需要安装 Java：

Windows：

```
ppm-cli/
  ppm-cli.exe        # 直接运行
  ppm-cli.bat        # 控制台包装（自动切 UTF-8，避免中文乱码）
  app/  runtime/     # 内置运行时
```

Linux：

```
ppm-cli/
  bin/ppm-cli        # 直接运行
  lib/               # 内置运行时
```

Windows 用 `ppm-cli.bat` 启动，中文输出才不会乱码；Linux 直接运行 `bin/ppm-cli`。

获取方式：随 ET 版本发布包提供，或联系实施人员获取与当前服务端匹配的版本。

---

## 二、登录

```bash
ppm-cli login --server https://<ET域名>/pm --token <用户令牌>
```

- `--server`：服务基地址，含上下文路径（通常是 `/pm`）；
- `--token`：ET 用户令牌，向管理员获取；
- 登录信息加密保存在 `~/.ppm/config`，后续命令无需重复输入；
- 退出：`ppm-cli logout`。

---

## 三、常用命令

```bash
# 列出可调用能力
ppm-cli list

# 按意图搜索能力（AI 友好，适合不确定 apiCode 时）
ppm-cli tool.et_search_capabilities_by_intent --intent "查询我的项目列表"

# 查看某个能力的参数
ppm-cli tool.et_get_capabilities_detail --apiCode "et.project.search"

# 执行能力
ppm-cli et.project.search --name "数字孪生"
ppm-cli tool.et_execute_capability_request --apiCode "et.project.search" --params '{"name":"数字孪生"}'
```

输出规则：

- 终端直连时按可读格式展示；
- 管道或重定向时自动输出 JSON；
- 也可以显式加 `--format json`。

---

## 四、复杂参数

含空格、换行、JSON、代码等字符的参数，用 Base64 传入，前缀 `b64:`：

```bash
# 原始值：console.log("hello");
ppm-cli tool.et_skill_execute --code "b64:Y29uc29sZS5sb2coImhlbGxvIik7"
```

参数值会被自动解码，不需要手动做 JSON 转义。

---

## 五、脚本示例

```bash
#!/usr/bin/env bash
set -euo pipefail

ppm-cli login --server "$ET_SERVER" --token "$ET_TOKEN"

# 取项目列表并交给 jq 处理
ppm-cli et.project.search --format json | jq '.data'

# 按名称批量查询
for name in "数字孪生" "智慧园区"; do
  ppm-cli et.project.search --name "$name" --format json
done
```

在 CI 中建议把令牌放环境变量或密钥管理，不要写进脚本。

---

## 六、与 MCP / A2A 的区别

| | CLI | MCP | A2A |
|---|---|---|---|
| 调用方式 | 命令行/脚本 | 标准 MCP 客户端 | 标准 A2A 客户端 |
| 适合 | 批处理、CI、运维 | AI 对话、Agent 工具调用 | 多轮智能体任务 |
| 身份 | ET 用户令牌 | OAuth / 令牌 / IM / 登录态 | 令牌 / 登录态 |
| 是否需要浏览器 | 否 | OAuth 方式需要 | 否 |

三者可以同时使用，权限都按调用者身份校验。

---

## 七、排障

| 现象 | 处理 |
|---|---|
| `未登录` / 401 | 重新 `ppm-cli login`，确认令牌未过期 |
| 连接失败 | 确认 `--server` 含上下文路径且从本机可达 |
| 中文乱码 | Windows 下用 `ppm-cli.bat`，或先执行 `chcp 65001` |
| 找不到 apiCode | 先 `ppm-cli list` 或按意图搜索，前缀匹配到多个时会提示补全 |
| 大参数被截断/转义出错 | 改用 `b64:` 传值 |

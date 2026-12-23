一个插件覆盖 Python 运行时支持的全部形态：**多个工具 + 敏感操作确认 + 管理员限定 + API 钩子 + et_api**。

## 覆盖的能力

| 形态 | 文件 | 演示内容 |
|---|---|---|
| 工具（et_api） | `my_work_digest.py` | `et_api.call`、`skipAiAdvice=True`、从 `page.totalRows` 读总数、Markdown + `go_to_detail` 链接 |
| 工具（查询+body） | `project_timesheet_report.py` | URL 查询参数 + body 参数、手动翻页、脚本内聚合 |
| 工具 | `python_demo_echo.py` | 读取 `{args, user}`、参数容错、宿主注入的调用者身份 |
| 工具（确认） | `python_demo_archive.py` | `requireConfirm` / `confirmType=danger` / `forceDialog` |
| 工具（管理员） | `python_demo_admin_ping.py` | `requireAdmin`：非管理员在请求校验与执行两层都会被拒 |
| 钩子 | `hooks/audit.py` | pre 短路、post 脱敏、`match`/`phases`/`order`/`timeoutSec` |

一个工具对应插件目录下的同名脚本：`tools[].name = python_demo_echo` → `python_demo_echo.py`。

## 目录

```
python/
├── plugin.json
├── my_work_digest.py
├── project_timesheet_report.py
├── python_demo_echo.py
├── python_demo_archive.py
├── python_demo_admin_ping.py
└── hooks/
    └── audit.py
```

## manifest 要点

```json
{
  "runtime": "python",
  "tools": [
    { "name": "my_work_digest", "description": "...", "parameters": [...] },
    { "name": "python_demo_archive", "requireConfirm": true, "confirmType": "danger", "forceDialog": true },
    { "name": "python_demo_admin_ping", "requireAdmin": true }
  ],
  "hooks": [
    { "name": "audit", "match": ["et.project.*", "tool.et_*"],
      "phases": ["pre", "post"], "order": 200, "timeoutSec": 5 }
  ]
}
```

- `tools[].name` 只允许字母/数字/下划线/中划线，不得使用 `et`/`tool`/`agent`/`script`/`mcp` 等系统前缀；
- `requireConfirm` 是能力本身天然敏感，每次执行都要确认；`forceDialog` 走对话式确认；
- `requireAdmin` 在请求校验与执行两层生效；
- `match` 必须带字面前缀（`et.project.*`、`tool.et_*` 可以；`*`、`**` 会被拒绝）。

## 脚本协议

工具：stdin `{"args": {...}, "user": {...}}`，stdout 返回结果。

钩子：stdin `{"phase": "pre"|"post", "apiCode": "...", "request": {...}, "user": {...}, "result": ...}`，
stdout 返回 `{"action": "continue"}` 或 `{"action": "replace", "result": ...}`。

- `pre` + `replace`：短路，跳过原能力；
- `post` + `replace`：替换本次执行结果；
- 脚本异常/超时：按 continue 处理并记 WARN（fail-open）。

## 启用与验证

```bash
cp -r plugins/_examples/python plugins/
# 调 POST /api/ai/plugin/reload（管理员）
```

1. 插件页「扩展」列应出现 `工具 ×5`、`API Hook ×1`；
2. `my_work_digest` 返回 Markdown 摘要；`project_timesheet_report` 返回工时表；
3. `python_demo_echo` 返回回显文本与调用者公司；
4. `python_demo_archive` 先弹确认卡片；`python_demo_admin_ping` 非管理员被拒；
5. 调 `et.project.list`，结果里的手机号字段被脱敏为 `***`，`dryRun=true` 时被钩子短路。

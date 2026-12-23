> 适用：使用 Ollama 在本地运行小模型的场景
> 定位：**可选组件，大多数部署不需要**

易趋灵犀本身不依赖 Ollama。在系统里，Ollama 提供的本地模型只建议承担**后台辅助用途**——「摘要」「低成本」等用途下的工具执行结果摘要、长会话压缩等；它不承担主对话与工具调用闭环。绝大多数情况下，直接接入云端大模型即可，无需部署 Ollama。

如果确实有「数据不出内网 / 省去摘要调用费用」的需求，再按本文在本地运行一个小模型，并按第五节把它登记为「摘要 / 低成本」用途的模型即可。

## 一、环境要求

| 配置项 | 最低要求 | 推荐配置 |
|---|---|---|
| CPU | 支持 AVX 指令集 | Intel i7 / AMD Ryzen 7 以上 |
| 内存 | 8GB | 16GB+ |
| 磁盘 | 10GB 可用空间 | 50GB+ SSD |
| GPU | 可选（CPU 运行，速度较慢） | NVIDIA GPU 8GB+ 显存 |
| 网络 | 能访问 ollama.com（仅下载安装包与模型时需要） | 安装完成后可离线运行 |

## 二、安装

### 2.1 Linux

```bash
curl -fsSL https://ollama.com/install.sh | sh
sudo systemctl start ollama
sudo systemctl enable ollama
ollama --version
```

### 2.2 macOS

```bash
brew install ollama
brew services start ollama
```

### 2.3 Windows

1. 下载安装包：<https://ollama.com/download>
2. 双击安装，按向导完成；
3. 安装完成后打开终端执行 `ollama --version` 验证。

## 三、下载模型

摘要与压缩是短输入、短输出任务，选小参数模型即可：

```bash
# 中文场景推荐
ollama pull qwen2.5:7b

# 或英文为主的场景
ollama pull llama3.1:8b

# 查看已下载模型
ollama list
```

## 四、运行参数

### 4.1 允许本机其他进程访问（默认已监听 127.0.0.1:11434，通常无需修改）

系统与 Ollama 在同一台机器时，保持默认监听即可。若 Ollama 装在另一台内网机器上，才需要放开监听：

```bash
sudo systemctl edit ollama
# 添加：
[Service]
Environment="OLLAMA_HOST=0.0.0.0:11434"
```

> 放开监听后请用防火墙限制来源 IP，不要暴露到公网。

### 4.2 模型存储路径（磁盘空间不足时）

```bash
export OLLAMA_MODELS=/data/ollama/models
# 持久化（Linux）
echo 'export OLLAMA_MODELS=/data/ollama/models' >> ~/.bashrc
```

### 4.3 GPU 加速（有 NVIDIA 显卡时）

按 Ollama 官方文档安装对应驱动与运行时；执行 `ollama run qwen2.5:7b "你好"` 后，用 `nvidia-smi` 确认是否使用 GPU。

## 五、在易趋灵犀中登记模型

模型不在配置文件里登记，而在管理页面配置：

1. 确认 Ollama 已运行、模型可响应：`curl http://localhost:11434/api/tags`；
2. 登录后打开「管理后台 → 模型接入」，点击「注册」；
3. 按 Ollama 提供的 OpenAI 兼容接口填写：

| 字段 | 填法 |
|---|---|
| 名称 | 如「本地摘要模型」 |
| 模型能力 | 文本(通用) |
| 用途 | 勾选「摘要」「低成本」（不要勾「对话」） |
| 接口形式（API 标准） | `chat_completions` |
| 接口地址 | `http://localhost:11434/v1`（Ollama 装在另一台机器时改为对应机器地址） |
| 模型代码 | `qwen2.5:7b`（与 `ollama list` 一致） |
| 上下文窗口 | 填服务端实际窗口（K），如 `32`；与启动参数 `n_ctx` 保持一致 |
| API Key | 随意填一个非空占位值（Ollama 不校验） |

4. 保存后点击「测试一下」，确认文本能力通过；
5. 在对话页用较长的对话或工具输出验证摘要行为符合预期。

> 系统按模型的「用途」把后台任务分派给它：「摘要」用于会话压缩、工具结果摘要；「低成本」用于子任务 / 摘要都没打标签时的兜底。未勾选「对话」不会影响主对话所用模型。

## 六、健康检查（可选）

Ollama 不可用时系统会自动回退到已配置的其他模型，不会导致对话中断；如需监控，可写一个简单的定时检查：

```bash
#!/bin/bash
if ! curl -s http://localhost:11434/api/tags > /dev/null; then
    echo "$(date): Ollama 服务不可用，尝试重启..."
    sudo systemctl restart ollama
fi
```

```bash
chmod +x ollama-health-check.sh
crontab -e
# 每 5 分钟检查一次
*/5 * * * * /path/to/ollama-health-check.sh >> /var/log/ollama-health.log 2>&1
```

## 七、常见问题

| 问题 | 处理 |
|---|---|
| 下载模型慢 | 配置代理或使用镜像源 |
| 内存不足 | 换更小的模型（如 `qwen2.5:3b`） |
| 对话返回乱码 | 设置环境变量 `LANG=zh_CN.UTF-8` 后重启 |
| 服务启动失败 | 检查端口占用：`lsof -i :11434` |
| GPU 不生效 | 检查 NVIDIA 驱动与运行时是否安装 |
| 「测试一下」失败 | 先在本机 `curl http://localhost:11434/v1/models` 确认接口可达；地址是否少写 `/v1`；模型代码是否与 `ollama list` 一致 |

## 八、模型管理命令

```bash
ollama list                    # 查看已安装模型
ollama show qwen2.5:7b         # 查看模型信息
ollama rm qwen2.5:7b           # 删除模型
ollama cp qwen2.5:7b my-model  # 复制模型
```

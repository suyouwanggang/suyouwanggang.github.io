## 一、环境要求

| 配置项 | 最低要求 | 推荐配置 |
|--------|---------|---------|
| CPU | 支持 AVX 指令集 | Intel i7 / AMD Ryzen 7 以上 |
| 内存 | 8GB | 16GB+ |
| 磁盘 | 10GB 可用空间 | 50GB+ SSD |
| GPU | 可选（CPU 运行） | NVIDIA GPU 8GB+ 显存 |
| 网络 | 能访问 ollama.com | 稳定的外网连接 |

---

## 二、安装步骤

### 2.1 Linux 安装（推荐用于生产环境）

```bash
# 一键安装
curl -fsSL https://ollama.com/install.sh | sh

# 启动服务
sudo systemctl start ollama
sudo systemctl enable ollama  # 开机自启

# 验证安装
ollama --version
```

### 2.2 macOS 安装

```bash
# 使用 Homebrew
brew install ollama

# 启动服务
brew services start ollama
```

### 2.3 Windows 安装

1. 下载安装包：https://ollama.com/download
2. 双击安装，按向导完成
3. 安装程序会自动添加环境变量

---

## 三、模型下载（针对 PPM AI 摘要系统）

根据项目配置，推荐下载以下模型：

```bash
# Llama 3.1 (8B) - 128K 上下文，适合摘要需求
ollama pull llama3.1:8b

# Qwen 2.5 (可选，中文效果更好)
ollama pull qwen2.5:7b

# 查看已下载模型
ollama list
```

---

## 四、配置优化

### 4.1 修改监听地址（允许远程访问）

```bash
# Linux/macOS
sudo systemctl edit ollama

# 添加以下内容：
[Service]
Environment="OLLAMA_HOST=0.0.0.0:11434"
```

### 4.2 配置模型存储路径（磁盘空间不足时）

```bash
# 修改存储路径
export OLLAMA_MODELS=/data/ollama/models

# 持久化配置（Linux）
echo 'export OLLAMA_MODELS=/data/ollama/models' >> ~/.bashrc
```

### 4.3 GPU 加速（如果有 NVIDIA 显卡）

```bash
# 安装 NVIDIA Docker 运行时
distribution=$(. /etc/os-release;echo $ID$VERSION_ID)
curl -s -L https://nvidia.github.io/nvidia-docker/gpgkey | sudo apt-key add -
curl -s -L https://nvidia.github.io/nvidia-docker/$distribution/nvidia-docker.list | sudo tee /etc/apt/sources.list.d/nvidia-docker.list

sudo apt-get update && sudo apt-get install -y nvidia-container-toolkit

# 验证 GPU 可用
ollama run llama3.1:8b "你好"
# 查看是否使用了 GPU：nvidia-smi
```

---

## 五、与 PPM 项目集成

### 5.1 配置文件（application.yml）

```yaml
ai:
  ollama:
    url: http://localhost:11434
    model: llama3.1:8b
    timeout:
      connect: 30
      read: 120
    max-input-length: 25000  # 128K 模型支持到 25KB 输入
  summary:
    enabled: true
```

### 5.2 验证 Ollama 可用性

```bash
# 测试接口
curl http://localhost:11434/api/tags

# 测试生成
curl http://localhost:11434/api/generate -d '{
  "model": "llama3.1:8b",
  "prompt": "请摘要以下文本：这是一段测试文本",
  "stream": false
}'
```

### 5.3 对话记忆压缩配置

当对话轮数过多时，系统会自动压缩历史消息，减少 Token 消耗：

```yaml
ai:
  memory:
    enabled: true              # 记忆压缩开关
    trigger-length: 16000      # 触发压缩的字符数（约 8K tokens）
    preserve-rounds: 3         # 保留最近几轮完整对话
    summary-max-length: 2000   # 摘要最大长度
    summary-timeout-sec: 30    # 摘要超时时间
```

**压缩策略说明**：
1. 始终保留系统消息（第一条）
2. 保留最近 3 轮完整对话（user + assistant）
3. 对更早的对话进行 AI 摘要
4. 将摘要作为 `[历史对话摘要]` 系统消息插入

**监控日志**：
```
消息长度 18500 超过阈值 16000，触发记忆压缩
记忆压缩完成: 原始 12 条消息 -> 压缩后 8 条消息, 摘要长度 450
```

### 5.4 健康检查脚本

创建 `ollama-health-check.sh`：

```bash
#!/bin/bash

if ! curl -s http://localhost:11434/api/tags > /dev/null; then
    echo "$(date): Ollama 服务不可用，尝试重启..."
    sudo systemctl restart ollama
    sleep 5
    
    if curl -s http://localhost:11434/api/tags > /dev/null; then
        echo "$(date): Ollama 重启成功"
    else
        echo "$(date): Ollama 重启失败，请人工检查"
    fi
fi
```

添加到定时任务：

```bash
chmod +x ollama-health-check.sh
crontab -e

# 每5分钟检查一次
*/5 * * * * /path/to/ollama-health-check.sh >> /var/log/ollama-health.log 2>&1
```

---

## 六、常见问题

| 问题 | 解决方案 |
|------|---------|
| 下载模型慢 | 配置代理或使用镜像站 |
| 内存不足 | 使用更小的模型（如 llama3.1:4b） |
| 中文输出乱码 | 设置环境变量 `LANG=zh_CN.UTF-8` |
| 服务启动失败 | 检查端口占用：`lsof -i :11434` |
| GPU 不生效 | 安装 NVIDIA 驱动和 CUDA Toolkit |

---

## 七、模型管理命令

```bash
# 查看已安装模型
ollama list

# 删除模型
ollama rm llama3.1:8b

# 复制模型（自定义配置）
ollama cp llama3.1:8b my-custom-model

# 查看模型信息
ollama show llama3.1:8b
```

---

## 八、项目相关配置说明

### 8.1 阈值配置（与代码对应）

```yaml
# 阈值统一在 SummaryExecutor 中配置
SUMMARY_THRESHOLD: 30000      # 触发摘要的阈值（30KB）
RULE_TRUNCATE_LIMIT: 30000    # 规则压缩目标上限（30KB）
AI_OUTPUT_LIMIT: 10000        # AI 输出限制（10KB）
```

### 8.2 摘要策略匹配

系统通过 `SummaryStrategyMatcher` 匹配以下路径模式，直接使用 AI 摘要：

- `/tool/get_file_content_by_tika` - Tika 文档解析
- `/tool/ai_parse_*` - AI 文档解析服务
- `/tool/**/document/**` - 包含 document 路径的
- `/tool/extract_*_content` - 内容提取类工具

---

## 九、部署检查清单

- [ ] Ollama 服务已安装并运行
- [ ] 所需模型已下载（llama3.1:8b 或 qwen2.5:7b）
- [ ] 服务监听地址配置正确（默认 0.0.0.0:11434）
- [ ] PPM 项目配置文件中 URL 指向正确
- [ ] 防火墙开放 11434 端口（如有需要）
- [ ] 健康检查脚本已配置
- [ ] 日志监控已配置

---

**文档版本**：1.0  
**更新日期**：2026-04-17  
**适用项目**：PPM 2025 AI 摘要系统

一个 jar 覆盖 Java 运行时支持的全部扩展点。**不提供预编译 jar，也不提供引擎 jar**：Java 插件依赖引擎类，jar 随引擎版本绑定。引擎 jar 需向实施人员索取，按当前部署版本编译。

从管理页下载的示例 ZIP 里，`.example` 后缀已自动去掉，解压后可直接 `mvn clean package`。

## 目录

```
java/
├── pom.xml
├── plugin.json                          # ZIP 中已由 plugin.json.example 改名
├── lib/                                 # 向实施人员索取引擎 jar 后放这里（见 lib/README.txt）
└── src/main/java/com/example/plugin/
    ├── GreetingTool.java
    ├── CompanyContextInterceptor.java
    ├── ProjectAuditHook.java
    ├── DemoWeatherApi.java
    └── SignRequestInterceptor.java
```

## 覆盖的扩展点

`plugin.json` 的 `entries` 列全即可；一个入口类也可以同时实现多种扩展。

| 文件 | 扩展点 | 演示内容 |
|---|---|---|
| `GreetingTool.java` | `@Tool` | 3 个工具：普通工具、`@ToolApiMeta` 敏感操作确认、`requireAdmin` 管理员限定；`@ToolParam`、`PluginRuntime.currentUser()` |
| `CompanyContextInterceptor.java` | `AiChatInterceptor` | `onChatStart` 注入系统提示、`onToolCall` 审计工具调用 |
| `ProjectAuditHook.java` | `ApiHook` | `@ApiHookMatch`、pre 短路、post 替换、onError、enhanceDetail |
| `DemoWeatherApi.java` | `IApiMeta` | `@AiApiFunction` 把外部 HTTP 接口注册成能力 |
| `SignRequestInterceptor.java` | `HttpRequestInterceptor` | 给所有出站请求加统一请求头 |

## 构建

1. 向实施人员索取引擎 jar，放到 `lib/`
   - 需要 `et-ai.jar`（AI 引擎类）和 `et-platform.jar`（如 `User` 等平台基础类）
   - 企业版通常位于发布包的 `et-lib/`（共 20 多个模块 jar）；独立版以实施提供的为准
   - 如果用到其他模块（`et-common`、`et-vo`、`et-ppm` 等），同样向实施人员索取，在 pom 里按相同 `systemPath` 写法追加
   - 也可以不拷文件，直接指定路径：`mvn clean package -Dengine.jar=/path/to/et-ai.jar -Dengine.platform.jar=/path/to/et-platform.jar`

2. 打包：

```bash
mvn clean package
```

产物：`target/java-example.jar`（文件名 = `plugin.json` 的 `id`）。

## 依赖约定

- **引擎**：`system` scope 引入，只参与编译，**不会打进插件包**。
- **产品常用依赖**：Jackson、Spring Context/Web、Servlet API、Validation、Commons Lang3、Commons IO、SLF4J、Lombok。全部 `provided`，只参与编译，**不会打进插件包**；运行期用宿主加载的版本，避免版本冲突。客户开发直接引用，无需自己找 jar。
- **第三方运行期依赖**：插件主 jar 不要打进去，放到**插件目录**的 `lib/`（`plugins/java-example/lib/*.jar`），加载器会把它们加入插件 ClassLoader。
- 版本基线来自 `spring-boot-dependencies`（与引擎同版本），pom 里的 provided 依赖无需写版本号。

> 若团队统一用私有仓库，可把引擎依赖改成 `provided` 并安装到本地仓库：
> `mvn install:install-file -Dfile=et-ai.jar -DgroupId=com.easytrack -DartifactId=et-ai -Dversion=12.8.0 -Dpackaging=jar`

## 安装

```
plugins/
└── java-example/
    ├── plugin.json
    └── java-example.jar
```

改完调用 `POST /api/ai/plugin/reload`（管理员）。Java 插件在宿主进程内执行，只安装可信来源。

## 手工编译（不使用 Maven 时）

```bash
javac -encoding UTF-8 -parameters -cp "et-ai.jar" -d build src/main/java/com/example/plugin/*.java
jar cf java-example.jar -C build .
```

`-parameters` 必须加：工具参数名来自方法签名。

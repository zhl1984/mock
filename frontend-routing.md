# 三服务固定前缀：前端改造与一次性切换说明

本次将对外接口改为按部署服务分流。前端、后端及网关同批切换，不保留旧 Dataset/Production 地址的兼容路由。请求方法、业务参数、响应结构、权限和商户规则保持原契约；前端主要调整请求客户端及拼接地址的位置。

## 1. 统一约定

| 所属服务 | 对外 baseURL | 示例 | 服务内收到的路径 |
| --- | --- | --- | --- |
| Suite 综合服务 | `/api` | `/api/auth/login` | `/auth/login` |
| Dataset 数据集服务 | `/api/dataset` | `/api/dataset/datasets` | `/datasets` |
| Production 生产服务 | `/api/production` | `/api/production/projects` | `/projects` |

`dataset` 是服务前缀，`datasets` 是业务资源名，不能把 `/api/dataset/datasets` 缩写成 `/api/dataset`。

```mermaid
flowchart LR
    F[浏览器：同一域名] --> G[服务入口]
    G -->|/api/dataset/* 去掉服务前缀| D[Dataset]
    G -->|/api/production/* 去掉服务前缀| P[Production]
    G -->|其余 /api/* 去掉 api 前缀| S[Suite]
```

Nginx 只配置三个服务入口，不登记项目、数据集、任务、导出或算法回调等业务类型。新增 Controller 时选择所属服务客户端即可。同一服务内的完整路径和 HTTP 方法仍不能冲突；Suite 不再使用 `/dataset`、`/production` 作为顶层业务命名空间。

## 2. 前端需要调整的接口

下面的 `/**` 表示该路径本身及全部子路径；不改变参数、资源 ID 或 HTTP 方法。按后端实际所属服务选择客户端，不能按前端页面名称分类。

### Dataset：原 `/api` 改为 `/api/dataset`

| 原地址 | 新地址 | 用途 |
| --- | --- | --- |
| `/api/datasets/**` | `/api/dataset/datasets/**` | 列表、详情、样本、删除、复制、场景绑定、向量/多模态任务 |
| `/api/dataset-types/**` | `/api/dataset/dataset-types/**` | 数据类型 |
| `/api/dataset-imports/**` | `/api/dataset/dataset-imports/**` | 导入、对象存储检查、分片上传、重试、问题列表 |
| `/api/dataset-uploads/**` | `/api/dataset/dataset-uploads/**` | 上传会话列表、删除 |
| `/api/dataset-items/**` | `/api/dataset/dataset-items/**` | 样本资源、帧 |
| `/api/dataset-item-frames/**` | `/api/dataset/dataset-item-frames/**` | 帧资源 |
| `/api/dataset-resource-representations/**` | `/api/dataset/dataset-resource-representations/**` | 获取文件访问 URL |
| `/api/internal/dataset-imports` | `/api/dataset/internal/dataset-imports` | 受用户认证保护的导入管理接口；已有调用方才调整 |

### Production：原 `/api` 改为 `/api/production`

| 原地址 | 新地址 | 用途 |
| --- | --- | --- |
| `/api/projects/**` | `/api/production/projects/**` | 创建、编辑、详情、统计、生产启动、模型任务与恢复 |
| `/api/task/**` | `/api/production/task/**` | 任务列表、统计、领取、分配、提交、审核 |
| `/api/task-items/**` | `/api/production/task-items/**` | 任务样本 |
| `/api/annotation-tasks/**` | `/api/production/annotation-tasks/**` | 标注配置、结果保存/增量保存、提交、OHIF 元数据 |
| `/api/annotation-items/**` | `/api/production/annotation-items/**` | 帧、资源和视频帧查询 |
| `/api/quality-tasks/**` | `/api/production/quality-tasks/**` | 质检问题、记录与审核 |
| `/api/workbench/**` | `/api/production/workbench/**` | 工作台 |
| `/api/atlas/**` | `/api/production/atlas/**` | Atlas 可视化与导出 |
| `/api/model-iteration/**` | `/api/production/model-iteration/**` | 已有模型迭代相关调用；算法回调另见第 6 节 |

### Suite：仍使用 `/api`

账号、用户、角色、商户、菜单、工作组、平台配置、模型中心、报表、开放平台等继续使用 Suite 客户端。以下几个容易判断错的接口仍属于 Suite：

| 地址 | 说明 |
| --- | --- |
| `/api/models/**`、`/api/model-labels/**` | 模型中心仍归 Platform，不因生产页面调用就切到 Production |
| `/api/label-templates/**`、`/api/quality-schemes/**`、`/api/prompt-templates/**` | 配置管理仍归 Platform |
| `/api/business-scenes/**`、`/api/scene-search-configs/**`、`/api/semantic-search/**` | 场景配置与语义检索仍归 Platform |
| `/api/project-dashboard/**`、`/api/executive-dashboard/**`、`/api/dashboard/**` | 报表仍归 Suite，不因统计项目/数据集而切换服务 |
| `/api/exports/**` | 统一异步导出任务仍归 Suite，包括创建、轮询和下载 |
| `/api/open/projects/**` | 开放平台项目接口仍归 Suite，由后端协作 Production |

特别区分 `/api/production/atlas/.../export` 与 `/api/exports/...`：前者是 Production 的 Atlas 接口，后者是 Suite 的统一导出任务接口。

## 3. 请求层改法

建议保留现有请求封装、拦截器、错误处理和登录失效逻辑，只让工厂支持指定 baseURL。示例中的 `createClient` 代表项目现有请求工厂，不是需要安装的新库。

```javascript
export const suiteApi = createClient({ baseURL: '/api' });
export const datasetApi = createClient({ baseURL: '/api/dataset' });
export const productionApi = createClient({ baseURL: '/api/production' });

datasetApi.get('/datasets', { params });
productionApi.post('/projects', form);
suiteApi.post('/exports', exportRequest);
```

调用方法内不再重复写完整 `/api/...`，避免拼出 `/api/dataset/api/datasets`。不要在统一拦截器中重新枚举业务路径来猜服务，这会把原先的网关维护问题搬到前端。

除了 Axios 请求文件，还要搜索 `fetch`、上传组件的 `action`、分片上传接口、`window.open`、`location.href`、下载链接、iframe、OHIF 请求地址及其他硬编码 URL。业务接口使用新服务前缀，前端页面路由不需要按此规则改名。

获取预签名地址的接口需要调整，但后端返回的完整预签名 URL、对象存储 URL 和包含签名的查询参数应原样使用，不要再次添加服务前缀。`/minio/**` 仍是独立的存储代理。后端返回的 `/api/exports/<编码>/download` 是站点根路径，也不能拼到 Dataset/Production 客户端的 baseURL 后面。

## 4. 登录与本地代理

继续通过 Suite 登录。`access_token` 是 HttpOnly Cookie，`Path=/` 可覆盖三个服务入口；同源请求自动携带，前端不应读取或手工传成 Bearer Token。三个客户端须共享原有认证处理，不要改成三次登录。

推荐浏览器始终请求当前来源的 `/api/...`。本地 Vite 可以直接代理三个 IDEA 服务，不必启动 Nginx。更具体的前缀必须放在 `/api` 前面：

```javascript
// vite.config.ts：三个入口分别去掉自己的前缀
server: {
  proxy: {
    '^/api/dataset(?:/|$)': {
      target: 'http://127.0.0.1:18081',
      changeOrigin: true,
      rewrite: path => path.replace(/^\/api\/dataset(?=\/|$)/, '') || '/',
    },
    '^/api/production(?:/|$)': {
      target: 'http://127.0.0.1:18082',
      changeOrigin: true,
      rewrite: path => path.replace(/^\/api\/production(?=\/|$)/, '') || '/',
    },
    '^/api(?:/|$)': {
      target: 'http://127.0.0.1:18080',
      changeOrigin: true,
      rewrite: path => path.replace(/^\/api(?=\/|$)/, '') || '/',
    },
  },
}
```

该代理用于本机开发，不作为对外安全网关；开发服务器仅监听本机。若本地仍统一代理到 Docker 网关，则保留完整新 URL，不在前端代理中再次去除服务前缀。

Postman 直连 IDEA 端口时继续使用 `/datasets`、`/projects` 等服务内路径。Suite 导出直连路径由 `/api/exports` 统一为 `/exports`；经过网关仍是 `/api/exports`。

## 5. 文档、内部接口和文件入口

文档开启时，三份文档入口分别为 `/api/doc.html`、`/api/dataset/doc.html`、`/api/production/doc.html`。OpenAPI JSON 对应在同一前缀下追加 `/v3/api-docs`。prod 环境沿用文档关闭规则。

网关设置对应的 `X-Forwarded-Prefix`，应用使用 `server.forward-headers-strategy: framework` 处理文档和重定向地址；直连服务时没有这个头，不需要添加服务前缀。应用端口只允许可信服务网络访问；不要把任意客户端提供的转发头直接当作可信入口。

`/internal/v1/**` 和 `/actuator` 在无前缀、Suite、Dataset、Production 入口下均被网关阻断。前端不能通过 `/api/dataset/internal/v1/...` 调用服务内部接口。`/api/dataset/internal/dataset-imports` 不属于这个内部命名空间，仍执行用户权限校验。

## 6. 算法回调：后端和运维同步调整

不再为回调保留单独的 Nginx 业务规则。回调也按服务前缀访问：

| 用途 | 新的对外回调路径 |
| --- | --- |
| 数据集向量任务 | `/api/dataset/dataset-processing/callbacks/vector` |
| 数据集多模态任务 | `/api/dataset/dataset-processing/callbacks/multimodal` |
| 生产模型任务 | `/api/production/model-iteration/callback/<原动作>` |
| Atlas 多模态回调 | `/api/production/model-iteration/callback/multimodal` |

现有 `model.iteration.callback.public-endpoint` 表示“算法可访问的所属服务入口”，业务代码继续在后面追加回调路径。虽然配置键沿用历史名称，Dataset 和 Production 的值必须分别设置。例如当前独立开发环境：

```yaml
# /data/sc-v1/config/dataset-dev.yml
model:
  iteration:
    callback:
      public-endpoint: http://scint.dev.whdei.com:8190/api/dataset
```

```yaml
# /data/sc-v1/config/production-dev.yml
model:
  iteration:
    callback:
      public-endpoint: http://scint.dev.whdei.com:8190/api/production
```

合并到已有 `model` 节点，不要重复创建 YAML 根节点。真实域名以算法所在网络可访问为准。若仍使用 `MODEL_ITERATION_CALLBACK_PUBLIC_ENDPOINT` 环境变量，也要分别修改两端，不可共用一个值。IDEA 直连算法回调时使用服务端口根地址，不追加网关前缀；远端算法不能访问开发者机器的 `127.0.0.1`。

内部服务调用继续直接访问 `http://dataset:8080/internal/v1/...` 等原地址，`sc.integration.targets` 不添加对外前缀。MinIO 公网地址和签名规则不因本次服务前缀调整而更改。

## 7. 一次性发布与验收

1. 前端完成上述调用方梳理，后端构建新版镜像；本次不在仓库中修改独立前端工程。
2. 切换前完成仍使用旧回调地址的算法任务，包括等待提交、正在执行及计划重试的任务。已有 `project_model_job` 请求快照和算法侧保存的回调地址不会自动重写；如有遗留任务，须按任务实际状态安排处理，不能靠重启或改配置当作已经迁移。
3. 同批发布前端、Suite/Dataset/Production 镜像、新网关配置、外置回调配置与部署脚本。导出 Controller 的统一要求新版 Suite 与新网关配套；只替换网关会使旧 Suite 的导出入口不匹配。
4. 服务器配置文件覆盖包内默认值。若还覆盖了 `sc.openapi.proxy-prefix`，按服务改成 `/api`、`/api/dataset`、`/api/production`。确认没有旧环境变量覆盖新的回调配置。
5. 网关配置源为 `deploy/service-split/nginx.conf`，容器内为 `/etc/nginx/nginx.conf`。按既有流水线同步服务器副本并发布；执行 `docker exec sc-v1-gateway nginx -t` 和 `nginx -T` 核对实际配置。不要只修改本地文件就认为线上已生效。
6. 清理浏览器旧页面缓存后按下表验证。旧 `/api/datasets`、`/api/projects` 不再路由到 Dataset/Production；它们落入 Suite 通用入口，可能返回 401、403 或 404，不保证统一状态码。

| 验证项 | 预期 |
| --- | --- |
| 登录后分别访问三类接口 | 同一登录 Cookie 有效，商户与权限结果符合原规则 |
| 数据集列表、导入、分片上传、复制、资源预览 | 全部业务请求使用 `/api/dataset`，签名 URL 原样使用 |
| 项目创建、任务领取、标注保存、质检提交 | 全部生产接口使用 `/api/production` |
| 模型、配置、报表、统一导出 | 继续使用 `/api`；导出轮询和下载可用 |
| 向量、多模态和模型回调 | 下发地址带正确服务前缀，算法能实际回调 |
| 三份 Swagger 页面和调试 | 文档资源与调试 URL 指向各自服务，不重复追加前缀 |
| 内部与管理路径 | 三个前缀下的 `/internal/v1`、`/actuator` 均为网关 404 |
| 新增任意业务路径 | 只需在所属服务实现并由对应客户端调用，无需新增网关规则 |

部署探活只用于判断入口响应，不能替代登录后操作和算法联调。当前仓库不包含前端工程，前端团队需执行上述代码调整并完成页面验收。

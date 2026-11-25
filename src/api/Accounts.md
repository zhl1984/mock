---
title: v0.9迭代
language_tabs:
  - shell: Shell
  - http: HTTP
  - javascript: JavaScript
  - ruby: Ruby
  - python: Python
  - php: PHP
  - java: Java
  - go: Go
toc_footers: []
includes: []
search: true
code_clipboard: true
highlight_theme: darkula
headingLevel: 2
generator: "@tarslib/widdershins v4.0.30"

---

# v0.9迭代

Base URLs:

# Authentication

# 多商户账号与认证

<a id="opIdget_auth_switchable_accounts"></a>

## GET 分页查询关联商户账号

GET /auth/switchable-accounts

新增方案接口，尚未实现。仅根据当前身份手机号查找同入口可登录账号，排除成员删除、角色无效、商户删除或过期。先过滤再计数及分页。顶部 currentAccount 不受过滤或分页影响。无手机号或无匹配时 list=[]、total=0。前端比较 userId 判断当前账号，不返回 roleName/current。搜索重置到第一页。

### 请求参数

|名称|位置|类型|必选|说明|
|---|---|---|---|---|
|pageNo|query|integer| 否 |页码，默认 1。|
|pageSize|query|integer| 否 |每页条数，默认 10，最大 100。|
|keyword|query|string| 否 |商户名称包含查询，trim 后为空则不筛选。|

> 返回示例

> 200 Response

```json
{
    "code": "0",
    "message": "success",
    "data": {
        "currentAccount": {
            "userId": 101,
            "merchantId": 21,
            "merchantName": "商户 A",
            "userName": "张三",
            "loginName": "zhangsan-a"
        },
        "accountPage": {
            "pageNo": 1,
            "pageSize": 10,
            "total": 2,
            "list": [
                {
                    "userId": 305,
                    "merchantId": 56,
                    "merchantName": "商户 B",
                    "userName": "张三",
                    "loginName": "zhangsan-b"
                },
                {
                    "userId": 101,
                    "merchantId": 21,
                    "merchantName": "商户 A",
                    "userName": "张三",
                    "loginName": "zhangsan-a"
                }
            ]
        }
    }
}
```

> 参数或业务校验失败。

```json
{
    "code": "100001",
    "message": "请求参数错误",
    "data": null
}
```

> 401 Response

```json
{
    "code": "100102",
    "message": "登录状态已失效",
    "data": null
}
```

> 403 Response

```json
{
    "code": "100103",
    "message": "无权访问",
    "data": null
}
```

> 500 Response

```json
{
    "code": "100104",
    "message": "系统异常",
    "data": null
}
```

### 返回结果

|状态码|状态码含义|说明|数据模型|
|---|---|---|---|
|200|[OK](https://tools.ietf.org/html/rfc7231#section-6.3.1)|成功|Inline|
|400|[Bad Request](https://tools.ietf.org/html/rfc7231#section-6.5.1)|参数或业务校验失败。|Inline|
|401|[Unauthorized](https://tools.ietf.org/html/rfc7235#section-3.1)|登录状态已失效|Inline|
|403|[Forbidden](https://tools.ietf.org/html/rfc7231#section-6.5.3)|无权访问|Inline|
|500|[Internal Server Error](https://tools.ietf.org/html/rfc7231#section-6.6.1)|未分类系统异常。|Inline|

### 返回数据结构

状态码 **200**

*统一业务响应。*

|名称|类型|必选|约束|中文名|说明|
|---|---|---|---|---|---|
|» code|string|true|none||业务码，0 表示成功。|
|» message|string|true|none||提示信息。|
|» data|object|true|none||固定当前账号与关联分页结果。|
|»» currentAccount|object|true|none||商户账号展示信息。|
|»»» userId|integer(int64)|true|none||用户账号 ID，对应 sys_user.id。|
|»»» merchantId|integer(int64)|true|none||所属商户 ID。|
|»»» merchantName|string|true|none||所属商户名称。|
|»»» userName|string|true|none||成员姓名，允许重复。|
|»»» loginName|string|true|none||登录账号，全平台有效账号唯一。|
|»» accountPage|object|true|none||关联账号分页结果。|
|»»» pageNo|integer|true|none||实际页码，从 1 开始。|
|»»» pageSize|integer|true|none||每页条数，1～100。|
|»»» total|integer(int64)|true|none||满足全部过滤条件的总账号数。|
|»»» list|[object]|true|none||当前页账号；按 userId DESC 排序，当前账号符合过滤条件时也参与分页。|
|»»»» userId|integer(int64)|true|none||用户账号 ID，对应 sys_user.id。|
|»»»» merchantId|integer(int64)|true|none||所属商户 ID。|
|»»»» merchantName|string|true|none||所属商户名称。|
|»»»» userName|string|true|none||成员姓名，允许重复。|
|»»»» loginName|string|true|none||登录账号，全平台有效账号唯一。|

状态码 **400**

*统一业务响应。*

|名称|类型|必选|约束|中文名|说明|
|---|---|---|---|---|---|
|» code|string|true|none||业务码，0 表示成功。|
|» message|string|true|none||提示信息。|
|» data|object¦null|true|none||错误附加数据，本文件列举的错误为 null。|

状态码 **401**

*统一业务响应。*

|名称|类型|必选|约束|中文名|说明|
|---|---|---|---|---|---|
|» code|string|true|none||业务码，0 表示成功。|
|» message|string|true|none||提示信息。|
|» data|object¦null|true|none||错误附加数据，本文件列举的错误为 null。|

状态码 **403**

*统一业务响应。*

|名称|类型|必选|约束|中文名|说明|
|---|---|---|---|---|---|
|» code|string|true|none||业务码，0 表示成功。|
|» message|string|true|none||提示信息。|
|» data|object¦null|true|none||错误附加数据，本文件列举的错误为 null。|

状态码 **500**

*统一业务响应。*

|名称|类型|必选|约束|中文名|说明|
|---|---|---|---|---|---|
|» code|string|true|none||业务码，0 表示成功。|
|» message|string|true|none||提示信息。|
|» data|object¦null|true|none||错误附加数据，本文件列举的错误为 null。|

<a id="opIdpost_auth_switch_account"></a>

## POST 切换当前登录账号

POST /auth/switch-account

新增方案接口，尚未实现。校验 targetUserId 与当前用户绑定手机号相同且目标可登录；手机号关联须可信，未经验证的管理员填写号码不得直接作为跨账号免密切换依据。成功覆盖 Cookie、更新目标 last_login_at，不撤销其他设备会话。前端随后请求 /users/me 并按新菜单跳转。本方案约定成功返回 data=null，不返回 redirectUrl；拒绝切换暂复用现有 ACCESS_DENIED(100103)/HTTP403，避免虚构未分配业务码，实现时需同步确认。

> Body 请求参数

```json
{
    "targetUserId": 305
}
```

### 请求参数

|名称|位置|类型|必选|说明|
|---|---|---|---|---|
|body|body|object| 是 |none|
|» targetUserId|body|integer(int64)| 是 |目标 sys_user.id，必填正整数，不是商户 ID。|

> 返回示例

> 200 Response

```json
{
    "code": "0",
    "message": "success",
    "data": null
}
```

> 参数或业务校验失败。

```json
{
    "code": "100001",
    "message": "请求参数错误",
    "data": null
}
```

> 401 Response

```json
{
    "code": "100102",
    "message": "登录状态已失效",
    "data": null
}
```

> 403 Response

```json
{
    "code": "100103",
    "message": "目标账号不可切换",
    "data": null
}
```

> 500 Response

```json
{
    "code": "100104",
    "message": "系统异常",
    "data": null
}
```

### 返回结果

|状态码|状态码含义|说明|数据模型|
|---|---|---|---|
|200|[OK](https://tools.ietf.org/html/rfc7231#section-6.3.1)|成功|Inline|
|400|[Bad Request](https://tools.ietf.org/html/rfc7231#section-6.5.1)|参数或业务校验失败。|Inline|
|401|[Unauthorized](https://tools.ietf.org/html/rfc7235#section-3.1)|登录状态已失效|Inline|
|403|[Forbidden](https://tools.ietf.org/html/rfc7231#section-6.5.3)|方案约定：目标账号不属于同手机号、不可登录或手机号关联不可信。业务码复用现有 ACCESS_DENIED。|Inline|
|500|[Internal Server Error](https://tools.ietf.org/html/rfc7231#section-6.6.1)|未分类系统异常。|Inline|

### 返回数据结构

状态码 **200**

*统一业务响应。*

|名称|类型|必选|约束|中文名|说明|
|---|---|---|---|---|---|
|» code|string|true|none||业务码，0 表示成功。|
|» message|string|true|none||提示信息。|
|» data|object¦null|true|none||无业务数据，成功时为 null。|

状态码 **400**

*统一业务响应。*

|名称|类型|必选|约束|中文名|说明|
|---|---|---|---|---|---|
|» code|string|true|none||业务码，0 表示成功。|
|» message|string|true|none||提示信息。|
|» data|object¦null|true|none||错误附加数据，本文件列举的错误为 null。|

状态码 **401**

*统一业务响应。*

|名称|类型|必选|约束|中文名|说明|
|---|---|---|---|---|---|
|» code|string|true|none||业务码，0 表示成功。|
|» message|string|true|none||提示信息。|
|» data|object¦null|true|none||错误附加数据，本文件列举的错误为 null。|

状态码 **403**

*统一业务响应。*

|名称|类型|必选|约束|中文名|说明|
|---|---|---|---|---|---|
|» code|string|true|none||业务码，0 表示成功。|
|» message|string|true|none||提示信息。|
|» data|object¦null|true|none||错误附加数据，本文件列举的错误为 null。|

状态码 **500**

*统一业务响应。*

|名称|类型|必选|约束|中文名|说明|
|---|---|---|---|---|---|
|» code|string|true|none||业务码，0 表示成功。|
|» message|string|true|none||提示信息。|
|» data|object¦null|true|none||错误附加数据，本文件列举的错误为 null。|

### 返回头部 Header

|Status|Header|Type|Format|Description|
|---|---|---|---|---|
|200|Set-Cookie|string||服务端下发 access_token；HttpOnly、Path=/、SameSite=Lax，HTTPS 环境启用 Secure；不在响应体返回 Token。|

# 数据模型


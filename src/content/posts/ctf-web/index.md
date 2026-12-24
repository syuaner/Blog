---
title: CTF-Web 知识点总结（基于 CNSS 四道实战题目）
published: 2026-11-14
description: 梳理并归纳四份 CNSS CTF-Web 实战题目的核心技术知识点、漏洞原理、利用链条与黑盒排查方法论。
tags: [WP, CTF, Web]
category: 技术笔记
draft: false
---

本文档梳理并归纳了四份 CNSS CTF-Web 解题文档中的核心技术知识点、漏洞原理、利用链条与黑盒排查方法论，供复盘与速查使用。

## 题目与考点总览

| 题目 | 技术栈 / 场景 | 核心考点 |
| --- | --- | --- |
| **CNSS Rhine Lab** | Node.js + SPA + 关系型数据库 | `robots.txt` 侦察、前端 JS 逆向、原型链污染（开关越权 + 对象下标白名单绕过）、`UNION` SQL 注入 |
| **CNSS Magic Calculator** | Flask + Jinja2 + 前端交互 | 控制台并发爆破、Firefox 专属 CSS 属性彩蛋、Jinja2 SSTI（字符白名单与八进制转义、属性下标回退） |
| **CNSS 档案馆** | 纯 HTTP 协议与文件结构 | `Link` 头目录发现、`416`/`206` `Range` 分片、JPEG EOI 尾部追加、`ETag`/`304` 泄露凭据、`Basic` 认证、`gzip` `FNAME` 头 |
| **CNSS 疯狂星期四 PLAN** | PHP + mysqli + MySQL 8 + WAF | 会话绑定一次性校验头、黑盒差异分析、单趟删除型 WAF 双写绕过、`UNION` 形状探测与 `zzz` 清空结果集、无 `information_schema` 元数据旁路 |

---

## 一、信息收集与前端逆向

### 1. 目录与敏感路径探测
- **`robots.txt` 与隐藏接口**：`robots.txt` 中的 `Disallow` 条目（如 `Disallow: /api/debug`）直接指明服务端刻意隐藏的路径。
- **状态码语义区分**：
  - `403 Forbidden` 表示路径存在但被权限或开关拦截，往往比 `200` 更具利用价值。
  - 区分"实例过期/路由错误"与"业务报错"：观察响应头与响应体特征（如 `Content-Type: text/plain` + 固定 19 字节 `404 page not found` 为 nginx 默认 404，而 `application/json` 报错说明请求已到达后端应用）。
- **字典爆破去噪**：使用 `ffuf` 或 `feroxbuster` 时，先探测不存在路径的 404 基线响应长度，通过 `--fs` / `--filter-size` 过滤固定长度的 404 页面。

### 2. HTTP 响应头情报挖掘
- **`Link` 响应头**：服务端可能通过 `Link: </slot>; rel="child"` 或 `Link: </air/archive>; rel="alternate"; type="application/gzip"` 暴露未在页面正文中展示的接口与资源路径。
- **其他高价值头**：`Content-Range`（泄露资源总字节数）、`ETag` / `Cache-Control`（提示条件请求分支）、`WWW-Authenticate`（提示认证方式）、`Content-Disposition`（提示下载文件名，但可能是干扰项）。

### 3. 前端 SPA / JS 逆向与去噪
- **快速提取 API 清单**：从首页 HTML 定位打包后的 JS 资源（如 `/assets/index-*.js`），下载后使用 `grep -o '/api/[A-Za-z0-9_/-]*'` 或全局搜索 `fetch(`、`axios` 提取全部后端接口与参数结构。
- **识别前端反调试与干扰代码**：
  - 常见前端保护包括 `Function.prototype.toString()` 自校验、`debugger;` 配合 `Date.now()` / `performance.now()` 耗时检测（打开 DevTools 断点会导致超时退出）、迷宫计算与 VM 混淆。
  - **关键原则**：通过对照实验验证后端是否真正依赖这些混淆逻辑。例如在《疯狂星期四 PLAN》中，232KB 的 VM 混淆 JS 仅用于前端界面接管，后端实际只校验 `PHPSESSID` 与 HTML 中直接下发的 20 个 `X-CNSS-Chk-*` 请求头，完全无需去逆向执行 VM 代码。

---

## 二、HTTP 协议与语义利用

### 1. 条件请求与协商缓存（`ETag` + `If-None-Match`）
- **机制**：服务端在 `200` 响应中下发 `ETag: "v1"` 与 `Cache-Control: max-age=0, must-revalidate`。客户端再次请求时携带 `If-None-Match: "v1"`，服务端比对版本一致后返回 `304 Not Modified`。
- **利用点**：`304` 响应虽然**没有响应体（Body）**，但**响应头完整发送**。应用逻辑可能把敏感凭据（如 `X-Archive-Next-Credential`）放在 `304` 分支的响应头中。
- **实操细节**：
  - `ETag` 值的双引号属于标准 `entity-tag` 语法，发送 `If-None-Match` 时必须原样保留引号（如 `-H 'If-None-Match: "v1"'`），否则匹配失败退回 `200`。
  - 使用 Shell 变量提取响应头时，必须清理行尾的 `\r`（如 `tr -d '\r'`），防止构造出畸形请求头。
  - 无 `Last-Modified` 响应头时，使用 `If-Modified-Since` 无效。

### 2. 分片传输与范围请求（`416` + `Range` / `206`）
- **长度泄露**：直接请求受限资源返回 `416 Requested Range Not Satisfiable`，但响应头 `Content-Range: bytes */35239` 直接暴露了文件总字节数。
- **分片拼接**：若服务端限制单次范围大小（如单段不超过 64 字节且拒绝多段 Range），可使用 `curl --range start-end` 批量触发 `206 Partial Content` 获取分片。并发下载时需对分片文件名补零（如 `%06d.bin`），保证合并时的字典序与字节偏移顺序一致。

### 3. HTTP 认证、限速与客户端特性
- **Basic 认证**：收到 `401 Unauthorized` 与 `WWW-Authenticate: Basic` 时，使用 `curl -u user:pass` 或构造 `Authorization: Basic base64(user:pass)` 请求头。
- **频率限制（`429`）**：口令爆破遇到 `429 Too Many Requests` 时需开启限速与退避（如 `ffuf -t 1 -rate 3 -p 0.3`）。
- **浏览器特定特性**：如 CSS `@supports (-moz-appearance: none)` 配合 `body:active` 触发的动画隐藏路由，在 Firefox 按住页面可触发，也可直接通过 `view-source:` 查看静态 CSS 源码直接定位隐藏路径。

---

## 三、JavaScript 原型链污染（Prototype Pollution）

### 1. 漏洞成因
服务端接收用户提交的 JSON 对象（如 `POST /api/preferences` 的 `config`），并对其进行逐键赋值或浅/深合并（如 `merged[k] = v`）。当键名为 `__proto__` 时，操作会直接修改对象原型（通常指向 `Object.prototype`），使所有未显式定义同名属性的对象继承该污染属性。

### 2. 典型利用方式
1. **布尔开关越权**：后端判断 `if (debug)` 时，`debug` 未在目标对象上显式定义，污染 `{"config":{"__proto__":{"debug":true}}}` 后即可沿原型链读取到 `true`，解锁 `/api/debug` 获取数据库 `schema`。
2. **对象下标白名单绕过**：
   - 脆弱写法：`const ALLOWED = { title: 1, department: 1, id: 1 }; if (!ALLOWED[field]) ...`
   - 绕过方式：由于 `ALLOWED[field]` 会沿原型链查找，只需先通过原型链污染将**完整的 SQL 注入语句本身作为属性名**写入 `Object.prototype`（值为 `true`），后续校验即可直接放行。

### 3. 判定与防御
- **不可依赖回显判断**：服务端响应常会过滤 `__proto__` 字段，污染是否成功必须通过**副作用**验证（如 `/api/debug` 从 403 变为 200，或 `/api/search` 报错从 `field not allowed` 变为 `sql failed`）。
- **修复方案**：使用 `Object.create(null)` 作为配置目标对象；显式拒绝 `__proto__`、`constructor`、`prototype` 键；白名单校验改用数组 `.includes()` 或 `Object.hasOwn(ALLOWED, field)`；Node 启动可加 `--disable-proto=throw` 或冻结 `Object.freeze(Object.prototype)`。

---

## 四、服务端模板注入（Flask / Jinja2 SSTI）

### 1. 字符白名单绕过技巧
当服务端对表达式设置严格字符集限制（如仅允许 `0-9 + - * / \ ( ) [ ] _ '`，禁用所有字母和点号 `.`）：
- **绕过点号 `.`**：Jinja2 中 `obj['key']` 在常规下标查找失败时，会自动回退调用 `getattr(obj, 'key')`，因此可用中括号下标完全替代点号属性访问。
- **绕过字母限制**：Jinja2 的词法分析器（lexer）会解析字符串内的**八进制转义序列**（如 `\137` 代表 `_`、`\143` 代表 `c`），而正则过滤器仅检查原始输入字符，从而在模板执行阶段还原出任意属性名与字符串参数。

### 2. 通用对象链与实战要点
- **经典 RCE / 读文件链**：
  `('')['__class__']['__mro__'][1]['__subclasses__']()[idx]['__init__']['__globals__']['__builtins__']['open']('/FuLanGe')['read']()`（实际发送时将引号内字母和 `/` 转为八进制转义）。
- **动态定位子类下标**：`os._wrap_close` 在 `object.__subclasses__()` 中的下标 `idx` 会随镜像或运行环境变化，应先请求子类列表并在返回结果（注意先做 HTML 反转义）中动态检索索引，不要硬编码。
- **绕过前端长度限制**：遇到输入框 `maxlength` 限制时，可直接修改 DOM 属性或利用前端拼接栈（如 `expressionStack`）分段提交合法子表达式。

---

## 五、SQL 注入与 WAF 绕过

### 1. 黑盒差异分析与漏洞确认
- **单变量对照**：逐个测试特殊字符，观察是否触发数据库异常（如 `mysqli_sql_exception`、`sql failed`），并通过引号平衡（如 `a''b` 恢复正常）确认字符串拼接注入点。
- **报错信息利用**：
  - 区分**语法错误**（带 `near '...'`，说明引号未闭合或关键词被删导致语法残缺）与**列数不匹配错误**（无 `near` 子句，说明 `UNION` 语句本身语法合法）。
  - 利用栈回溯中的截断 SQL 片段（如 `'SELECT id, chic…'` 截断至 15 字符）提取未知列名的前缀线索（`chic*`），大幅缩小后续列名字典爆破范围。
- **参数化 vs 拼接区分**：对不同参数分别测试引号与合法列名。例如 `field=flag` 报 `sql failed` 而 `field=ordinal` 正常，证明 `field` 为直接拼接；而 `q` 参数无论输入多少引号均正常返回空集，证明 `q` 使用了参数化绑定。

### 2. `UNION` 联合注入核心流程
1. **清空原始结果集（`zzz'` 前缀）**：当页面仅渲染查询结果的**第一行**时，若直接用 `' UNION ...` 会导致原表所有记录排在前面淹没注入行。构造 `zzz'` 使原 `LIKE '%zzz'` 命中 0 行，确保注入行成为唯一且第一行输出。
2. **探测列数**：`ORDER BY` 被拦截时，使用 `UNION SELECT 1,2,...,n #` 递增探测，唯一不报错且返回结果的 `n` 即为原查询列数。
3. **定位可见列**：发送 `0x41,0x42,0x43,0x44` 等可区分十六进制常量，观察页面模板渲染哪几列以及是否拼接单位后缀（如第 1 列丢弃、第 2 列纯文本、第 3/4 列拼接 `元`/`份`），优先将字符串与聚合结果放在最干净的可见列（第 2 列）。
4. **列数对齐策略**（设原查询列数为 $A$，目标表列数为 $T$）：
   - $T = A$：直接使用 `SELECT *`；
   - $T < A$：使用 `SELECT *, <常量>` 补齐差额（注意 MySQL 要求 `*` 必须在常量之前，`4,*` 会语法报错）；
   - $T > A$：无法使用 `*`，必须先获取列名再显式指定 $A$ 个列。

### 3. WAF 机制识别与绕过
| WAF 行为特征 | 判定机制 | 有效绕过方式 | 无效方式 |
| --- | --- | --- | --- |
| 输入 `select` 返回首行菜单，大小写 `SeLeCt` 同样失效 | 不区分大小写、**单趟**整词删除（如 `str_ireplace`） | **双写**（`ununionion`、`sselectelect`、`frfromom`、`whwhereere`） | 大小写混淆、`/**/` 拆词、`/*!50000...*/` |
| 输入 `information` 或 `iinformationn` 均提示非法关键词 | 黑名单子串拦截 | 更换数据源或等价函数/语法 | 双写 |
| 输入 `or` 被拦但 `infoorrmation_schema` 未被拦截 | 带词边界的关键词拦截 | 避开该词或改用等价表达式 | — |

### 4. 无 `information_schema` 时的元数据旁路与取数
- **查表名**：使用 `mysql.innodb_table_stats`（筛选 `database_name=database()`）或 `sys.schema_object_overview` 进行交叉验证。
- **查列名**：
  - `mysql.innodb_index_stats`：通过 `stat_description` 可读取**已建索引的列**（通常至少能拿到主键如 `id`，但未建索引的列无法获取）。
  - `performance_schema.events_statements_summary_by_digest`：若开启且有记录，可用 `hex(digest_text)` 绕过字符集排序规则冲突（`Illegal mix of collations`）捞取建表语句。
  - **报错 Oracle + 字典**：`UNION SELECT 1,<候选列名>,3,4 FROM <表>#`，结合应用报错截断前缀（如 `chic*`）快速确认真实列名。
- **高效取数与避坑**：
  - 小表（如 20 行）先用 `count(*)` 评估规模，再通过 `LIMIT offset,1` 逐行读取。
  - 大表且已知内容特征时，在 `UNION` 分支内加 `WHERE <列> LIKE 0x25636e737325`（用十六进制字面量替代引号，避免引号冲突与关键词拦截），或用 `group_concat()` / `json_arrayagg()` 批量带出。

---

## 六、隐写与文件结构分析（Web 中的 Misc 考点）

- **JPEG 文件尾追加数据**：常规像素隐写工具（`exiftool`、`stegseek`）无果时，检查 JPEG 结束标志 `FF D9`（EOI）之后是否追加了隐藏数据。使用 `grep -abo $'\xff\xd9'` 定位最后一次出现的偏移，再用 `dd skip=$((EOI+2))` 导出尾部字节（如 Base64 编码的路径碎片）。注意 `strings` 默认不识别 UTF-8 中文，切勿仅靠 `strings` 漏掉中文线索。
- **`gzip` 头部 `FNAME` 字段**：当下载的 `.gz` 压缩包响应头带有伪装文件名（`Content-Disposition`）且解压内容为干扰词时，应检查 `gzip` 二进制头。若第 4 字节标志位 `FLG & 0x08` 置位，说明从第 11 字节（偏移 `0x0a`）开始至 `\0` 结束存放着原始文件名 `FNAME`，可通过 `file`、`xxd` 或 Python 直接提取。

---

## 七、通用黑盒解题方法论与避坑清单

### 1. 黑盒"差异分析"闭环
所有无源码题目的推进都遵循同一循环：**给定单变量输入 → 观察状态码/响应头/报错/页面结构差异 → 提出机制假设 → 设计对照实验证伪或确认**。避免盲猜 payload，先定机制再选绕过。

### 2. 常见实战踩坑速查
- **实例过期与 `Host` 头错位**：更换靶机实例后，Burp Target 与请求头中的 `Host` 必须同步更新，否则 nginx 会按旧 `Host` 路由并返回 19 字节默认 404。
- **反爬会话耦合**：若接口绑定了会话级一次性校验头（如 20 个 `X-CNSS-Chk-*` 配合 `PHPSESSID` 且每次会话仅限查一次），自动化脚本必须在每次查询前重新 `GET /` 获取新 Cookie 与对应请求头。
- **Shell 引号与 URL 编码**：在命令行构造含单双引号的 JSON 时，优先使用 `<<'EOF'` heredoc 或 `--data-binary @file` 避免转义破坏；URL 中的 `%`（如 `LIKE '%'`）必须编码为 `%25`。

# 东岳汽配网站 API 联调约定

本地默认地址为 `http://127.0.0.1:8080`。API 返回 JSON，产品图片返回 WebP。跨域开发将前端实际地址加入 `CORS_ORIGINS`。产品的 `image` 是相对于 API 服务的路径，前端异域部署时用 API 基础地址解析。

## 产品

| 请求 | 用途 | 参数或响应 |
|---|---|---|
| `GET /api/health` | 服务检查 | `{ status, inquiryMailConfigured }` |
| `GET /api/brands` | 品牌卡片 | `{ brands: { name: string, image: string | null }[] }` |
| `GET /api/products/filters` | 筛选选项 | `{ makes: string[], categories: { id, label }[] }` |
| `GET /api/products` | 查询和筛选 | `q` 搜索 OEM、品名、品牌和原表车型信息，`make` 和 `category` 可同时使用 |
| `GET /api/products/{id}` | 详情 | `{ product }`，详情附 `fitmentSource` 原表车型栏 |

查询响应为 `{ products, page, pageSize, total }`，每页默认 24 条，最多 100 条。品牌筛选用 `makes` 返回的名称，类别筛选用 `categories[].id`。OEM 查询忽略大小写、空格和常见标点，完整编号优先，可能返回多个相关产品。模拟目录示例为 `/api/products?q=demo001&make=Example%20Make&category=air-intake-hose`。

产品字段如下。

| 字段 | 类型 | 用途 |
|---|---|---|
| `id` | 字符串 | 目录内唯一标识 |
| `name` | 字符串 | 英文产品名称 |
| `category` 和 `categoryId` | 字符串 | 英文类别显示名和类别 ID |
| `makes` | 字符串数组 | 原表标注的车厂品牌 |
| `references` | 字符串数组 | OEM 交叉检索编号，保留前导零 |
| `image` | 路径或 `null` | 卡片和详情共用图片 |
| `fitmentSource` | 字符串数组 | 详情接口限定字段，来自客户表格原文 |

## 品牌展示

页面初始化时请求一次 `GET /api/brands`。接口返回完整目录的品牌，顺序与 `/api/products/filters` 的 `makes` 一致。品牌列表独立于产品目录的页码、搜索词和筛选条件。点击卡片时将 `name` 作为产品查询参数 `make`，从第 1 页开始加载。

以下为模拟响应。

```json
{
  "brands": [
    { "name": "Example A", "image": "/api/images/0123456789abcdef0123456789abcdef.webp" },
    { "name": "Example B", "image": null }
  ]
}
```

`image` 是该品牌适配产品的代表图。多品牌共用的产品可能出现在多个品牌卡片上。图片为空或加载失败时保留品牌名称和筛选入口。

使用现有产品接口地址即可请求品牌图。跨域联调时，按响应地址解析图片路径。

```ts
const catalogUrl = new URL(import.meta.env.VITE_CATALOG_URL, window.location.href)
const response = await fetch(new URL('/api/brands', catalogUrl))
if (!response.ok) throw new Error('Brand gallery unavailable')
const data: { brands: { name: string, image: string | null }[] } = await response.json()
const brands = data.brands.map(({ name, image }) => ({
  name,
  image: image ? new URL(image, response.url).href : null,
}))
```

## 询价清单

| 请求 | 用途 |
|---|---|
| `POST /api/quote` | 创建空清单，返回 `{ token, items: [] }` |
| `GET /api/quote` | 读取当前清单 |
| `POST /api/quote/items/{productId}` | 添加或累加数量，JSON 为 `{ "quantity": 1 }` |
| `PUT /api/quote/items/{productId}` | 新增或设置数量，JSON 为 `{ "quantity": 3 }` |
| `DELETE /api/quote/items/{productId}` | 移除产品 |

创建后，读取和修改都带 `Authorization: Bearer <token>`。把 token 保存在当前浏览器，清单更新后保留 30 天。读取或修改返回 `{ items: [{ productId, quantity, product }] }`。目录切换后若某个旧产品已移除，`product` 可能是 `null`，界面仍可让用户从清单里删除该行。数量是 1 至 999999 的整数，清单最多 50 个不同产品。

## 提交询价

`POST /api/inquiries`，请求头使用 `Content-Type: application/json`。推荐每次正式提交生成一个 `Idempotency-Key`，网络重试沿用同一个键。发送不同内容时使用新键。

```json
{
  "contact": {
    "name": "Buyer Name",
    "company": "Example Company",
    "email": "buyer@example.test",
    "phone": "",
    "message": "Please quote lead time and minimum order quantity."
  },
  "items": [
    { "productId": "替换为目录中的产品 ID", "quantity": 10 }
  ]
}
```

姓名、公司、邮箱和至少一个产品为必填。首次保存返回 HTTP 202 和 `{ inquiryId, notification }`。同一键提交同一请求返回 HTTP 200 和原询价编号。重复使用同一键提交不同内容返回 HTTP 409。提交时把清单的产品 ID 和数量传给接口，API 按数据库保存产品快照。提交结果不会自动清空清单。

`notification` 为 `queued`、`sending`、`sent`、`failed` 或 `disabled`。生产界面收到 `queued` 后可显示 “Inquiry received” 和编号。测试环境显示 `disabled` 时，询价仅保存到本地 SQLite。错误响应格式为 `{ error: { code, message } }`。

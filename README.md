# Bento · 便当

> 模块化便当格监控主题：分区圆角小组件、独立配色指标格、地区一键筛选、多卡 GPU 与深浅双色模式，适配 Komari 1.6.2+ / Modular bento-grid dashboard with compartmentalized metric cells, region filter, multi-GPU support & light/dark modes for Komari 1.6.2+.

![Preview](./preview.png)

## 特性 / Features

- 模块化便当格（Bento Grid）仪表盘，原生支持浅色 / 深色 / 跟随系统与一键平滑切换
- 首屏健康度大圆环、实时双向流量面积图、可点击筛选的地区旗帜卡与 5 项独立配色小组件
- 节点卡片内置三栏独立配色便当指标格（CPU / 内存 / 磁盘）、迷你带宽走势图与到期 / 流量配额标签
- 支持分组标签、地区筛选、`/` 快捷搜索、多维度排序与卡片 / 列表视图切换
- 便当式节点详情页：顶部胶囊切换栏、渐变环形仪表、多卡 GPU 面板、流量重置日期与多线路延迟卡片（适配 Komari 1.6.2+）

<details>
<summary>English Features</summary>

- Modular bento-grid dashboard with light, dark and system colour modes plus smooth one-click toggle
- Hero health ring, live bidirectional traffic area chart, clickable region filter pills and 5 pastel metric widgets
- Node cards with compartmentalized 3-column CPU/MEM/DISK metric cells, live sparklines and billing/quota badges
- Group pills, region filtering, `/` quick search, sorting and card/list view toggle
- Bento instance detail page with pill node switcher, gradient donut rings, multi-GPU tile, traffic cycle reset date and ping cards (Komari 1.6.2+)

</details>

## 安装 / Installation

1. 前往 [Releases](https://github.com/ruruamour/komari-theme-bento/releases/latest) 下载 `komari-bento.zip`（或直接在 Komari 主题市场一键安装）。
2. 在 Komari 后台 → **主题管理** → 上传并启用。

## 主题设置 / Theme Settings

| Key | 名称 / Label | 可选值 / Type | 默认值 / Default |
| --- | --- | --- | --- |
| `colorMode` | 颜色模式 / Color mode | `auto,light,dark` | `auto` |
| `defaultView` | 默认视图 / Default view | `grid,list` | `grid` |
| `showPrice` | 显示价格与到期标签 / Show price & expiry tags | `switch` | `true` |
| `greeting` | 显示问候语 / Show greeting | `switch` | `true` |

## 本地构建 / Build from Source

```bash
npm install
npm run build
# Output: komari-bento.zip
```

## License

[MIT](./LICENSE)

# 备料数据存储

IndexedDB 库名为 `stock-statistics`。库版本为 2，使用对象仓库 `data` 和主键 `stock-statistics:snapshot`。快照结构为 `{ revision: number, values: Record<string, string> }`，业务字段是 JSON 字符串。

| 新键 | 旧键 | 内容 |
| --- | --- | --- |
| `stock-statistics:records` | `stockStatisticsRecords` | 备料、货品、订单、库存流水、恢复快照和上次导出时间 |
| `stock-statistics:theme` | `stockStatisticsTheme` | 主题 |
| `stock-statistics:legacy-materials` | `data` | 旧版备料，仅在新版记录缺失时读取 |
| `stock-statistics:legacy-products` | `productData` | 旧版货品，仅在新版记录缺失时读取 |
| `stock-statistics:legacy-orders` | `orderData` | 旧版订单，仅在新版记录缺失时读取 |

备料字段 `untracked` 为布尔值，缺省或为 false 时按原规则记库存。为 true 时保留原库存数量，暂停补货和订单库存变动，单位成本仍参与配方成本计算。关闭开关后从保留的数量继续记库存。

货品字段 `platformFeeRate` 保存 0 到 100 的百分比数值，例如 `2` 表示 2%。旧货品缺省时使用 2%。新订单记录当时的费率至同名字段，更换货品或主动同步订单金额时更新费率。服务费按订单总售价乘以费率计算，按分取整后从净收入中扣除。缺少费率的历史订单按 0% 计算。JSON 备份包含货品和订单的费率字段。

## 迁移与备份

优先读取新快照。新快照不存在时，先从旧 IndexedDB 的 `snapshot` 迁移。没有旧快照时，才从同来源的 `localStorage` 读取表中的键。事务成功后只更新新键，旧键保留用于过渡。新版工具保存的数据以 IndexedDB 为准。迁移要求在原浏览器或 QuickOpen 的原 WebView 中打开同一站点。跨设备时使用工具页内的 JSON 导出与导入。

新版 QuickOpen 的整包备份（v4）包含本工具的 IndexedDB 数据，恢复到空库时可一并还原。目标已有不同记录时保留目标数据。旧版 QuickOpen 的 v3 备份只保存当时的 `localStorage`。

移除兼容前，需确认仍在用的旧版数据都有可用的迁移路径。保留 JSON 备份的导入兼容。

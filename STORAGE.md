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

打印备料通过 `printing: { filamentId, grams }` 引用一项打印耗材，`grams` 表示每份备料的正数克重。此类备料固定为 `untracked: true`。新增打印备料的 `num` 为 0，普通备料转为打印备料时保留原库存数量和备料 ID。转回普通备料并开启库存记录后，可继续使用保留的数量。单价成本为克重乘以公斤成本再除以 1000，供编辑时查看。单价定价为克重乘以每克打印定价，写入 `unitCost`，与普通备料的单价一起用于列表展示、货品配方和订单成本计算。配方用量仍表示每件货品使用的备料份数。

记录的 `data.printFilaments` 保存耗材配置，每项包含 `id`、`name`、`costPerKg` 和可选的 `pricePerGram`。缺少 `pricePerGram` 时，打印定价按每克成本乘以全局倍率 `data.printPriceMultiplier` 计算。倍率为正数，默认 3。读取旧记录、导入备份和保存配置时，按当前耗材配置重新计算打印备料的单价定价。已保存的订单金额沿用原有快照及手动同步行为。使用中的耗材配置可以编辑。

JSON 导出、导入和最近恢复备份都包含耗材配置、定价倍率及打印备料的克重。初始状态及缺少 `printFilaments` 的旧记录、旧备份使用空耗材列表。读取记录或导入备份时，过滤旧版自动添加且仍为原始配置、没有备料引用的 PETG 和 PLA。用户添加、修改或正在使用的耗材会保留。缺少 `printPriceMultiplier` 时使用 3。重置数据时清空耗材列表并恢复默认倍率。

货品字段 `platformFeeRate` 保存 0 到 100 的百分比数值，例如 `2` 表示 2%。旧货品缺省时使用 2%。新订单记录当时的费率至同名字段，更换货品或主动同步订单金额时更新费率。服务费按订单总售价乘以费率计算，按分取整后从净收入中扣除。缺少费率的历史订单按 0% 计算。JSON 备份包含货品和订单的费率字段。

订单字段 `printProfitPerUnit` 保存下单时每件货品的耗材利润，按配方累计各打印备料的「单价定价减单价成本」乘以用量，可为负数。更换货品或主动同步订单金额时更新此值，单独修改订单件数时沿用已保存的每件耗材利润。订单利润为售价减去总成本、运费和平台服务费。耗材收入为每件耗材利润乘以订单件数并按分取整。净收入为两者之和。缺少该字段的历史订单按原金额统计，主动同步后可生成此字段。JSON 备份保留该字段。

## 迁移与备份

优先读取新快照。新快照不存在时，先从旧 IndexedDB 的 `snapshot` 迁移。没有旧快照时，才从同来源的 `localStorage` 读取表中的键。事务成功后只更新新键，旧键保留用于过渡。新版工具保存的数据以 IndexedDB 为准。迁移要求在原浏览器或 QuickOpen 的原 WebView 中打开同一站点。跨设备时使用工具页内的 JSON 导出与导入。

新版 QuickOpen 的整包备份（v4）包含本工具的 IndexedDB 数据，恢复到空库时可一并还原。目标已有不同记录时保留目标数据。旧版 QuickOpen 的 v3 备份只保存当时的 `localStorage`。

移除兼容前，需确认仍在用的旧版数据都有可用的迁移路径。保留 JSON 备份的导入兼容。

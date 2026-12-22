# newapi-pricing

[![Sync Pricing & Deploy Pages](https://github.com/hedeqiang/newapi-pricing/actions/workflows/sync-and-deploy.yml/badge.svg)](https://github.com/hedeqiang/newapi-pricing/actions/workflows/sync-and-deploy.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-18181b.svg)](LICENSE)
[![Node.js](https://img.shields.io/badge/Node.js-22%2B-3f3f46.svg)](https://nodejs.org/)
[![Live Feed](https://img.shields.io/badge/Feed-Hourly%20Sync-16a34a.svg)](https://hedeqiang.github.io/newapi-pricing/)

高频同步的多源 LLM 价格数据源，专为 **New API** 计费同步打造（100% 兼容 `tiered_expr` 计费表达式格式，每小时自动同步发布）。

## 在线地址

| 用途 | 地址 |
| --- | --- |
| **在线预览面板** | https://hedeqiang.github.io/newapi-pricing/ |
| **New API 同步地址（推荐）** | `https://hedeqiang.github.io/newapi-pricing/api/ratio_config` |
| **BaseLLM 兼容地址** | `https://hedeqiang.github.io/newapi-pricing/api/newapi/ratio_config-v1-base.json` |
| **单厂商同步地址** | `https://hedeqiang.github.io/newapi-pricing/api/newapi/providers/<provider>/ratio_config-v1-base.json` |
| **标准结构化价格 JSON** | `https://hedeqiang.github.io/newapi-pricing/api/prices.json` |
| **构建清单 & 来源统计** | `https://hedeqiang.github.io/newapi-pricing/api/manifest.json` |

---

## 在 New API 中使用

New API 的「上游倍率同步」列表会自动读取**内置预设 + 所有配置了 Base URL 的渠道（含已禁用渠道）**。以下两种方式任选其一：

### 方式一：建一个禁用占位渠道（推荐，长期复用最省事）

1. 打开 New API 后台 → **渠道** → **添加渠道**：

   | 字段 | 填写内容 | 说明 |
   | --- | --- | --- |
   | **类型（Type）** | `OpenAI`（或任意类型） | 同步倍率不校验渠道类型 |
   | **名称（Name）** | `newapi-pricing` | 方便在同步列表里识别 |
   | **分组（Group）** | `default` | 保持默认即可 |
   | **模型（Models）** | `pricing-sync-only`（或留空） | 占位用，防止命中真实模型路由 |
   | **密钥（Key）** | `sk-pricing-sync-placeholder` | 表单必填占位符，拉取价格不会发送该 Key |
   | **代理 / Base URL** | `https://hedeqiang.github.io/newapi-pricing` | **核心字段**，末尾不要加 `/api/ratio_config` |

2. 保存后，在渠道列表里**立刻把该渠道设为「禁用」**（避免影响正常请求转发；禁用状态依然可以同步倍率）。
3. 进入 **系统设置 → 运营设置 / 倍率设置 → 同步上游倍率（选择渠道）**：
   - 勾选 **`newapi-pricing`** 这一行；
   - 将该行右侧的 **同步端点（Sync Endpoint）** 下拉框选为 **`ratio_config`**（自动请求 `/api/ratio_config`）；
   - 点击确定 → 查看差异 → 勾选并保存应用即可。

### 方式二：不建渠道，直接临时同步

1. 进入 **系统设置 → 运营设置 / 倍率设置 → 同步上游倍率（选择渠道）**。
2. 勾选列表中的 **`官方倍率预设`**（或任意一行）。
3. 将右侧 **同步端点（Sync Endpoint）** 改为 **`custom`（自定义）**，在输入框中直接粘贴完整 URL（以 `https://` 开头时会直接请求该地址）：
   ```
   https://hedeqiang.github.io/newapi-pricing/api/ratio_config
   ```
4. 点击确定 → 拉取差异 → 确认同步。

---

## 为什么自建？

传统单一上游的静态价格表（如每日构建一次）在新模型发布（例如 `claude-opus-5-6`、`claude-sonnet-5-6`）时经常滞后。本仓库采用 **多源融合 + 每小时自动构建 + 本地秒级 Override**：

1. **多源优先级融合**（从高到低）：
   1. `data/overrides.json`：本地手工覆盖，提交即发布，约 20 秒上线。
   2. `models.dev/api.json`：官方原生厂商基准价，过滤掉第三方聚合商 / 云转售渠道。
   3. `OpenRouter API`：补齐 `models.dev` 尚未收录的最新模型，并补全缺失的 `1h` 缓存写（`cc1h`）和上下文阶梯价格（`overrides`）。
   4. `LiteLLM`：兜底补齐主流官方直连模型。
2. **高频自动化**：GitHub Actions **每小时自动同步**，校验通过后自动发布到 GitHub Pages，也支持在 Actions 页面一键手动触发。
3. **100% 兼容 New API v1 表达式**：支持 `p`、`cr`、`cc`、`cc1h`、`cc12h`、`ai`、`c`、`ao`、上下文阶梯（`len <= ...`）、思考模式切换（`param("enable_thinking") == true`）、UTC 分时电价（`weekday/hour`）和按张计费（`fixed(...) * image_count`）。

---

## 手动新增或覆盖模型价格

遇到上游尚未收录或需要自定义价格的模型，直接编辑 [`data/overrides.json`](data/overrides.json) 并推送到 `main`，GitHub Actions 会自动测试、构建并部署：

```json
{
  "models": {
    "claude-opus-5-6": {
      "provider": "anthropic",
      "cost": {
        "input": 4,
        "output": 20,
        "cache_read": 0.2,
        "cache_write": 5,
        "cache_write_1h": 8
      }
    },
    "some-custom-model": {
      "provider": "custom",
      "billingExpr": "tier(\"standard\", p * 1 + c * 4)"
    },
    "unwanted-model": {
      "disabled": true
    }
  }
}
```

---

## 自托管 / Fork

1. Fork 本仓库。
2. 在仓库 **Settings → Pages → Build and deployment → Source** 选择 **GitHub Actions**。
3. 在 **Actions** 页面手动运行一次 `Sync Pricing & Deploy Pages`（之后每小时自动运行）。
4. 将上述地址中的 `hedeqiang` 替换为你的 GitHub 用户名即可使用。

---

## 本地开发

需要 Node.js 22+：

```bash
npm install
npm run typecheck
npm test
npm run build
npm run validate
```

使用本地 `.cache` 离线构建：

```bash
npm run build:offline
```

---

## License

[MIT](LICENSE) &copy; 2026 [hedeqiang](https://github.com/hedeqiang)

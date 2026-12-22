# newapi-pricing

高频同步的多源 LLM 价格数据源，专为 **NewAPI** 计费同步打造（100% 兼容 `ratio_config-v1-base.json` 的 `tiered_expr` 计费表达式格式）。

- **在线面板**：`https://hedeqiang.github.io/newapi-pricing/`
- **NewAPI 同步地址（推荐，配合渠道同步端点直接选 `ratio_config`）**：
  ```
  https://hedeqiang.github.io/newapi-pricing/api/ratio_config
  ```
- **BaseLLM 兼容地址（Drop-in 替代 `ratio_config-v1-base.json`）**：
  ```
  https://hedeqiang.github.io/newapi-pricing/api/newapi/ratio_config-v1-base.json
  ```
- **单厂商接口**：
  ```
  https://hedeqiang.github.io/newapi-pricing/api/newapi/providers/<provider>/ratio_config-v1-base.json
  ```
- **标准结构化价格 JSON**：
  ```
  https://hedeqiang.github.io/newapi-pricing/api/prices.json
  ```
- **构建清单 & 来源统计**：
  ```
  https://hedeqiang.github.io/newapi-pricing/api/manifest.json
  ```

## 为什么自建？

传统单一上游的静态价格表（如每日构建一次）在新模型发布（例如 `claude-opus-5-6`、`claude-sonnet-5-6`）时经常滞后。本仓库采用 **多源融合 + 每小时自动构建 + 本地秒级 Override**：

1. **多源优先级融合**（从高到低）：
   1. `data/overrides.json`：本地手工覆盖，提交即发布，秒级生效。
   2. `models.dev/api.json`：官方原生厂商基准价，过滤掉第三方聚合商/云转售渠道。
   3. `OpenRouter API`：补齐 `models.dev` 尚未收录的最新模型，并补全缺失的 `1h` 缓存写（`cc1h`）和上下文阶梯价格（`overrides`）。
   4. `LiteLLM`：兜底补齐主流官方直连模型。
2. **高频自动化**：GitHub Actions **每小时自动同步**，校验通过后自动发布到 GitHub Pages，也支持在 Actions 页面一键手动触发。
3. **100% 兼容 NewAPI v1 表达式**：支持 `p`、`cr`、`cc`、`cc1h`、`cc12h`、`ai`、`c`、`ao`、上下文阶梯（`len <= ...`）、思考模式切换（`param("enable_thinking") == true`）、UTC 分时电价（`weekday/hour`）和按张计费（`fixed(...) * image_count`）。

## 手动新增或覆盖模型价格

编辑 [`data/overrides.json`](data/overrides.json) 并推送到 `main`，GitHub Actions 会在约 1 分钟内自动重新构建并发布：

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

## 本地开发

需要 Node.js 22+：

```bash
npm install
npm run typecheck
npm test
npm run build
npm run validate
```

使用本地缓存离线构建：

```bash
npm run build:offline
```

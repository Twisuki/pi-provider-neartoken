<div align="center">

# pi-provider-neartoken

用于 [NearToken](https://neartoken.cc) 的 Pi provider 扩展

[![npm version](https://img.shields.io/npm/v/pi-provider-neartoken)](https://www.npmjs.com/package/pi-provider-neartoken)
[![License](https://img.shields.io/github/license/Twisuki/pi-provider-neartoken)](./LICENSE)
[![Issues](https://img.shields.io/github/issues/Twisuki/pi-provider-neartoken)](https://github.com/Twisuki/pi-provider-neartoken/issues)

[English](./README.md) | [简体中文](./README_ZH.md)

</div>

## 安装

使用 [Pi](https://pi.dev) 安装：

```bash
pi install npm:pi-provider-neartoken
```

也可以直接从 GitHub 安装：

```bash
pi install git:github.com/Twisuki/pi-provider-neartoken
```

## 快速开始

启动 Pi，添加一个 provider，然后使用你的 NearToken API key 登录：

```text
/nt-provider-add demo
/login nt-demo
```

该 provider 会注册为 `nt-demo`。认证后会自动从 NearToken 获取可用模型，模型按 `<分组>::<模型>` 列出，使用 `/model` 选择。已添加的 provider 会在 Pi 启动时恢复。

也可以通过 `NEARTOKEN_API_KEY` 环境变量提供 API key。添加不同名称的 provider 即可使用多个账号。需要指向其他 NearToken 部署时，可在命令后附加站点地址：

```text
/nt-provider-add demo https://neartoken.cc
```

## 对接说明

- 目录来源：优先 `GET /api/dsh/device/pricing`（Bearer 同 API key），不可用时回落公开 `GET /api/pricing`。
- 分组路由：模型 id 为 `<分组>::<模型>`，请求时还原为裸模型名，并附带 `x-neartoken-group: #<分组编号>`。
- 线缆选择：站点声明的 `api_style` / `client_endpoints` 优先，否则按模型家族落到 Anthropic Messages、OpenAI Responses、OpenAI Chat Completions 或 Gemini generateContent。
- 模型元数据：上下文窗口、最大输出、输入模态、思考档位与费率均来自站点目录，不内置模型表。
- 会话亲和：chat / responses 请求体写 `prompt_cache_key`，anthropic 请求体写 `metadata.user_id`，并附带 `x-dsh-session-id`。

## 命令

| 命令                            | 说明                                            |
| ------------------------------- | ----------------------------------------------- |
| `/nt-provider-add [name] [url]` | 添加 NearToken provider（id 自动加 nt- 前缀）。 |
| `/nt-provider-list`             | 列出已添加的 NearToken provider 及其当前状态。  |
| `/nt-provider-remove <id>`      | 移除 NearToken provider。                       |

如有问题或建议，请提交 [GitHub issue](https://github.com/Twisuki/pi-provider-neartoken/issues)。

## 更新日志

[CHANGELOG.md](./CHANGELOG.md)

## 许可证

[MIT](./LICENSE)

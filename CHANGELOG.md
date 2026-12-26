# Changelog

All notable changes to this project are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [1.0.0] - 2026-12-27

### Added

- 注册 NearToken provider, 目录优先读取 `/api/dsh/device/pricing` (Bearer relay key), 失败时回落公开 `/api/pricing`.
- 按 (分组, 模型) 展开模型, 模型 id 为 `<group>::<model>`, 请求时还原裸模型名并发送 `x-neartoken-group: #<id>`.
- 按站点声明选择线缆: `api_style` / `client_endpoints` 优先, 否则按模型家族 (claude / gemini / gpt / chat).
- 从站点目录读取上下文窗口, 最大输出, 输入模态, 思考档位, 分组倍率与费率, 并映射到 Pi 模型元数据.
- 会话亲和键注入: chat / responses 写 `prompt_cache_key`, anthropic 写 `metadata.user_id`, 所有请求带 `x-dsh-session-id`.
- `/nt-provider-add`, `/nt-provider-list`, `/nt-provider-remove` 三个命令, 支持多 provider 多账号与自定义 baseUrl.
- Pi 启动时自动恢复已添加的 provider.
- `NEARTOKEN_API_KEY` 环境变量免登录.
- CI 与 npm 自动发版流程.

[Unreleased]: https://github.com/Twisuki/pi-provider-neartoken/compare/v1.0.0...HEAD
[1.0.0]: https://github.com/Twisuki/pi-provider-neartoken/releases/tag/v1.0.0

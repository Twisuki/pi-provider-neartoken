<div align="center">

# pi-provider-neartoken

Pi provider extension for [NearToken](https://neartoken.cc)

[![npm version](https://img.shields.io/npm/v/pi-provider-neartoken)](https://www.npmjs.com/package/pi-provider-neartoken)
[![License](https://img.shields.io/github/license/Twisuki/pi-provider-neartoken)](./LICENSE)
[![Issues](https://img.shields.io/github/issues/Twisuki/pi-provider-neartoken)](https://github.com/Twisuki/pi-provider-neartoken/issues)

[English](./README.md) | [简体中文](./README_ZH.md)

</div>

## Install

Install with [Pi](https://pi.dev):

```bash
pi install npm:pi-provider-neartoken
```

Or install directly from GitHub:

```bash
pi install git:github.com/Twisuki/pi-provider-neartoken
```

## Quick Start

Start Pi, add a provider, and log in with your NearToken API key:

```text
/nt-provider-add demo
/login nt-demo
```

The provider is registered as `nt-demo`. After authentication the available models are discovered from NearToken, listed as `<group>::<model>`, and selected with `/model`. Added providers are restored on Pi startup.

You can also supply the API key through `NEARTOKEN_API_KEY`. Add providers with different names to use multiple accounts. Pass a site URL after the name to target another NearToken deployment:

```text
/nt-provider-add demo https://neartoken.cc
```

## Integration

- Catalog source: `GET /api/dsh/device/pricing` with the relay key first, falling back to the public `GET /api/pricing`.
- Group routing: a model id is `<group>::<model>`; requests send the bare model name plus `x-neartoken-group: #<group id>`.
- Wire selection: the site's `api_style` / `client_endpoints` win, otherwise the model family selects Anthropic Messages, OpenAI Responses, OpenAI Chat Completions, or Gemini generateContent.
- Model metadata: context window, max output, input modalities, thinking levels, and rates all come from the site catalog; no built-in model table.
- Session affinity: chat / responses bodies carry `prompt_cache_key`, anthropic bodies carry `metadata.user_id`, and every request carries `x-dsh-session-id`.

## Commands

| Command                         | Description                                         |
| ------------------------------- | --------------------------------------------------- |
| `/nt-provider-add [name] [url]` | Add a NearToken provider (id is prefixed with nt-). |
| `/nt-provider-list`             | List added NearToken providers with their status.   |
| `/nt-provider-remove <id>`      | Remove a NearToken provider.                        |

For issues or suggestions, open a [GitHub issue](https://github.com/Twisuki/pi-provider-neartoken/issues).

## Changelog

[CHANGELOG.md](./CHANGELOG.md)

## License

[MIT](./LICENSE)

# EmailCaptain AI client setup

Canonical repository: [https://github.com/Jaferdecodesai/AqionEmailCaptainAI](https://github.com/Jaferdecodesai/AqionEmailCaptainAI)

The full client guide lives in [`docs/CLIENTS.md`](../../../docs/CLIENTS.md). This copy stays next to the Skill so agents can load it without leaving the skill directory.

Install once:

```bash
git clone https://github.com/Jaferdecodesai/AqionEmailCaptainAI.git
cd AqionEmailCaptainAI
python3 -m pip install -e .
```

Run the MCP server with `python3 -m emailcaptain_mcp` (stdio). Keep mailbox secrets in environment variables or a gitignored `emailcaptain.config.json`.

## Claude Desktop (free)

`~/Library/Application Support/Claude/claude_desktop_config.json` (macOS) or `%APPDATA%\Claude\claude_desktop_config.json` (Windows):

```json
{
  "mcpServers": {
    "emailcaptain": {
      "command": "python3",
      "args": ["-m", "emailcaptain_mcp"],
      "env": {
        "EMAILCAPTAIN_CONFIG": "/absolute/path/to/emailcaptain.config.json"
      }
    }
  }
}
```

## Cursor (free)

`~/.cursor/mcp.json` or `.cursor/mcp.json`:

```json
{
  "mcpServers": {
    "emailcaptain": {
      "command": "python3",
      "args": ["-m", "emailcaptain_mcp"]
    }
  }
}
```

Copy the skill to `.cursor/skills/emailcaptain-ai/SKILL.md`.

## VS Code / GitHub Copilot (free)

`.vscode/mcp.json`:

```json
{
  "servers": {
    "emailcaptain": {
      "type": "stdio",
      "command": "python3",
      "args": ["-m", "emailcaptain_mcp"]
    }
  }
}
```

## Windsurf

`~/.codeium/windsurf/mcp_config.json`:

```json
{
  "mcpServers": {
    "emailcaptain": {
      "command": "python3",
      "args": ["-m", "emailcaptain_mcp"]
    }
  }
}
```

## Gemini CLI

`~/.gemini/settings.json`:

```json
{
  "mcpServers": {
    "emailcaptain": {
      "command": "python3",
      "args": ["-m", "emailcaptain_mcp"]
    }
  }
}
```

## Grok Bot

Ask the bot:

> Add a custom MCP server called emailcaptain that runs: python3 -m emailcaptain_mcp
> Then load skills/emailcaptain-ai/SKILL.md.

## ChatGPT Free, Claude Free, Gemini Free (no MCP)

1. Run `python3 -m emailcaptain_mcp fetch` locally.
2. Paste the JSON plus the Skill instructions into the chat.
3. Paste the drafted reply back into `python3 -m emailcaptain_mcp save-draft ...`.

The human still reviews and sends from the mailbox Drafts folder.

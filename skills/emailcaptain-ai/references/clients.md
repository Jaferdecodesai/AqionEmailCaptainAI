# EmailCaptain AI client setup

Install once:

```bash
git clone https://github.com/Jaferdecodesai/EmailCapainAI.git
cd EmailCapainAI
python3 -m pip install -e .
```

Run the MCP server with `python -m emailcaptain_mcp` (stdio). Keep mailbox secrets in environment variables or a gitignored `emailcaptain.config.json`.

## Claude Desktop (free)

Edit `claude_desktop_config.json`:

- macOS: `~/Library/Application Support/Claude/claude_desktop_config.json`
- Windows: `%APPDATA%\Claude\claude_desktop_config.json`

```json
{
  "mcpServers": {
    "emailcaptain": {
      "command": "python",
      "args": ["-m", "emailcaptain_mcp"],
      "env": {
        "EMAILCAPTAIN_CONFIG": "/absolute/path/to/emailcaptain.config.json"
      }
    }
  }
}
```

Copy `skills/emailcaptain-ai/SKILL.md` into Claude's skills folder, or paste the skill body into a Project instruction.

## Cursor (free)

`~/.cursor/mcp.json` or project `.cursor/mcp.json`:

```json
{
  "mcpServers": {
    "emailcaptain": {
      "command": "python",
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
      "command": "python",
      "args": ["-m", "emailcaptain_mcp"]
    }
  }
}
```

Portable `.mcp.json` at the project root can use `mcpServers` instead of `servers`.

## Windsurf

`~/.codeium/windsurf/mcp_config.json` or `~/.config/devin/mcp_config.json`:

```json
{
  "mcpServers": {
    "emailcaptain": {
      "command": "python",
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
      "command": "python",
      "args": ["-m", "emailcaptain_mcp"]
    }
  }
}
```

## ChatGPT Free, Claude Free, Gemini Free (no MCP)

These web chats cannot launch a local stdio server. Use the CLI fallback in `SKILL.md`:

1. Run `python -m emailcaptain_mcp fetch` locally.
2. Paste the JSON plus the Skill instructions into the chat.
3. Paste the drafted reply back into `python -m emailcaptain_mcp save-draft ...`.

The human still reviews and sends from the mailbox Drafts folder.

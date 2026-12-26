# EmailCaptain AI client setup

Canonical repository: [https://github.com/Jaferdecodesai/AqionEmailCaptainAI](https://github.com/Jaferdecodesai/AqionEmailCaptainAI)

Install once:

```bash
git clone https://github.com/Jaferdecodesai/AqionEmailCaptainAI.git
cd AqionEmailCaptainAI
python3 -m pip install -e .
```

Run the MCP server with `python3 -m emailcaptain_mcp` (stdio). Keep mailbox secrets in environment variables or a gitignored `emailcaptain.config.json`. If `python3` is not on the AI tool's PATH, use the absolute interpreter path from `which python3`.

Load [`skills/emailcaptain-ai/SKILL.md`](../skills/emailcaptain-ai/SKILL.md) in every client that supports Agent Skills. For tools that only accept custom instructions, paste the Skill body.

## Claude Desktop (free)

Edit `claude_desktop_config.json`:

- macOS: `~/Library/Application Support/Claude/claude_desktop_config.json`
- Windows: `%APPDATA%\Claude\claude_desktop_config.json`
- Linux: `~/.config/Claude/claude_desktop_config.json`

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

Copy `skills/emailcaptain-ai/` into Claude's skills folder, or paste the Skill body into a Project instruction.

## Cursor (free)

`~/.cursor/mcp.json` or project `.cursor/mcp.json`:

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

Copy the skill to `.cursor/skills/emailcaptain-ai/SKILL.md`.

## VS Code / GitHub Copilot (free)

`.vscode/mcp.json`:

```json
{
  "servers": {
    "emailcaptain": {
      "type": "stdio",
      "command": "python3",
      "args": ["-m", "emailcaptain_mcp"],
      "env": {
        "EMAILCAPTAIN_CONFIG": "/absolute/path/to/emailcaptain.config.json"
      }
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
      "command": "python3",
      "args": ["-m", "emailcaptain_mcp"],
      "env": {
        "EMAILCAPTAIN_CONFIG": "/absolute/path/to/emailcaptain.config.json"
      }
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
      "args": ["-m", "emailcaptain_mcp"],
      "env": {
        "EMAILCAPTAIN_CONFIG": "/absolute/path/to/emailcaptain.config.json"
      }
    }
  }
}
```

## Grok Bot

Grok Bot has no MCP config file. Ask the bot in chat:

> Add a custom MCP server called emailcaptain that runs: python3 -m emailcaptain_mcp
> Set EMAILCAPTAIN_CONFIG to the absolute path of my gitignored emailcaptain.config.json.
> Then load the Skill at skills/emailcaptain-ai/SKILL.md.

Confirm the approval card. The stdio process runs on the machine Grok Bot is using for that connector. For a Local Connector on your own computer, add the same command there so mailbox credentials stay on that machine.

Also paste or attach `skills/emailcaptain-ai/SKILL.md` so triage follows the draft-only rules.

## ChatGPT Free, Claude Free, Gemini Free (no MCP)

These web chats cannot launch a local stdio server. Use the CLI fallback:

1. Run `python3 -m emailcaptain_mcp fetch` locally.
2. Paste the JSON plus the Skill instructions into the chat.
3. Ask the model to classify each message and draft replies for high-value mail.
4. Save each draft locally:

```bash
python3 -m emailcaptain_mcp save-draft --account gmail-personal --reply-to UID --body "Thanks for reaching out..."
```

The human still reviews and sends from the mailbox Drafts folder. Do not paste mailbox passwords into the chat.

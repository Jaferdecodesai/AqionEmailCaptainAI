from __future__ import annotations

import pytest
from mcp import Client

from emailcaptain_mcp.constants import FORBIDDEN_TOOL_TOKENS
from emailcaptain_mcp.server import mcp


@pytest.fixture
def anyio_backend() -> str:
    return "asyncio"


@pytest.mark.anyio
async def test_mcp_exposes_no_send_or_delete_tools() -> None:
    async with Client(mcp, raise_exceptions=True) as client:
        listed = await client.list_tools()
        tools = listed.tools if hasattr(listed, "tools") else listed
        names = [tool.name for tool in tools]
        assert "emailcaptain_save_draft" in names
        assert "emailcaptain_fetch_messages" in names
        for name in names:
            lowered = name.lower()
            for token in FORBIDDEN_TOOL_TOKENS:
                assert token not in lowered, f"forbidden tool exposed: {name}"


@pytest.mark.anyio
async def test_mcp_prompts_and_resources_exist() -> None:
    async with Client(mcp, raise_exceptions=True) as client:
        prompts = await client.list_prompts()
        prompt_items = prompts.prompts if hasattr(prompts, "prompts") else prompts
        prompt_names = {item.name for item in prompt_items}
        assert "emailcaptain_triage" in prompt_names
        assert "emailcaptain_draft_reply" in prompt_names

        resources = await client.list_resources()
        resource_items = resources.resources if hasattr(resources, "resources") else resources
        uris = {str(item.uri) for item in resource_items}
        assert "emailcaptain://rubric" in uris
        assert "emailcaptain://personas" in uris

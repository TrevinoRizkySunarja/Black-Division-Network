import pytest

from blackdivision.core.tools import Tool, ToolNotAllowed, ToolRegistry, UnknownTool


def registry() -> ToolRegistry:
    reg = ToolRegistry()

    async def kb_search(query: str):
        return [query]

    async def propose_action(**kwargs):
        return kwargs

    reg.register(Tool("kb_search", "Search the knowledge base", {"type": "object", "properties": {"query": {"type": "string"}}}, kb_search))
    reg.register(Tool("propose_action", "Queue an action for owner approval", {"type": "object"}, propose_action))
    reg.grant("predictor", "kb_search")
    reg.grant("commander", "kb_search", "propose_action")
    return reg


async def test_granted_tool_runs():
    assert await registry().call("predictor", "kb_search", query="open") == ["open"]


async def test_predictor_cannot_call_propose_action():
    with pytest.raises(ToolNotAllowed):
        await registry().call("predictor", "propose_action", type="kb_suggestion")


async def test_unknown_tool_raises():
    with pytest.raises(UnknownTool):
        await registry().call("commander", "delete_everything")


def test_describe_lists_only_granted_tools():
    names = [t["name"] for t in registry().describe("predictor")]
    assert names == ["kb_search"]


def test_grant_rejects_unknown_tool_names():
    with pytest.raises(UnknownTool):
        registry().grant("tracker", "does_not_exist")

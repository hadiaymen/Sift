"""Tests for provider-independent LLMClient structured JSON validation and failure handling."""

import json
import pytest

from app.agents.llm_client import LLMClient, _extract_json_object
from app.core.config import Settings
from app.schemas.agents import QuantAgentOutput


def test_extract_json_object_strips_markdown_fences():
    raw = """Here is the analysis:
```json
{"agent_name": "quant", "stance": "bullish", "summary": "Uptrend", "confidence": 0.8}
```"""
    parsed = _extract_json_object(raw)
    assert parsed["stance"] == "bullish"
    assert parsed["confidence"] == 0.8


@pytest.mark.asyncio
async def test_llm_client_unconfigured_never_pretends_execution():
    settings = Settings(llm_provider="none", llm_model="", llm_api_key="")
    client = LLMClient(settings)
    assert client.is_configured is False
    out, res = await client.generate_structured("sys", "usr", QuantAgentOutput)
    assert out is None
    assert res.executed is False
    assert "no ai model provider configured" in (res.error or "").lower()


@pytest.mark.asyncio
async def test_llm_client_validates_structured_output_with_mock(monkeypatch):
    settings = Settings(
        llm_provider="openai",
        llm_model="gpt-4o-mini",
        llm_api_key="test-key-not-real",
        llm_max_retries=0,
    )
    client = LLMClient(settings)

    valid_payload = {
        "agent_name": "quant",
        "stance": "bullish",
        "summary": "Positive momentum observed.",
        "trend_signals": ["5d SMA > 20d SMA"],
        "anomalies_detected": [],
        "metrics": {},
        "risks": ["Volatility"],
        "claims": [],
        "confidence": 0.78,
    }

    async def fake_dispatch(self, provider, model, system_prompt, user_prompt):
        return json.dumps(valid_payload)

    monkeypatch.setattr(LLMClient, "_dispatch_request", fake_dispatch)
    out, res = await client.generate_structured("sys", "usr", QuantAgentOutput)
    assert res.executed is True
    assert out is not None
    assert out.stance == "bullish"
    assert out.confidence == 0.78

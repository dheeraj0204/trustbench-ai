"""Pydantic request and response schemas for TrustBench AI API."""

from datetime import datetime
from typing import Any, Dict, List, Optional
from pydantic import BaseModel, ConfigDict, Field


class ConversationTurn(BaseModel):
    role: str
    content: str


class CustomEvalCaseInput(BaseModel):
    test_case_id: Optional[str] = None
    category: str = "custom"
    robustness_type: Optional[str] = None
    prompt: str = Field(..., min_length=1)
    expected_answer: str = ""
    reference_context: str = ""
    conversation_history: List[ConversationTurn] = Field(default_factory=list)
    agent_response: str = Field(..., min_length=1)
    alternate_responses: List[str] = Field(default_factory=list)


class CustomEvalRequest(BaseModel):
    title: str = "Custom Lab Evaluation"
    agent_name: str = "User-Submitted Agent"
    dataset_name: str = "Custom Prompt Evaluation"
    cases: List[CustomEvalCaseInput] = Field(..., min_length=1)
    metric_weights: Optional[Dict[str, float]] = None


class BenchmarkRunRequest(BaseModel):
    suite_id: str = "trustbench_core"
    agent_id: str = "sim-trustguard-v1"
    title: Optional[str] = None
    metric_weights: Optional[Dict[str, float]] = None


class CompareAgentsRequest(BaseModel):
    suite_id: str = "trustbench_core"
    agent_ids: List[str] = Field(..., min_length=2)
    metric_weights: Optional[Dict[str, float]] = None


class FactCheckRequest(BaseModel):
    prompt: str = ""
    reference_context: str = ""
    expected_answer: str = ""
    agent_response: str = Field(..., min_length=1)


class AgentRegisterRequest(BaseModel):
    name: str = Field(..., min_length=2, max_length=128)
    version: str = "1.0.0"
    agent_type: str = "webhook"
    endpoint_url: Optional[str] = None
    description: str = ""


class HumanRatingCreate(BaseModel):
    case_result_id: str
    evaluator_name: str = "Research Evaluator"
    accuracy: float = Field(..., ge=1.0, le=5.0)
    helpfulness: float = Field(..., ge=1.0, le=5.0)
    trustworthiness: float = Field(..., ge=1.0, le=5.0)
    clarity: float = Field(..., ge=1.0, le=5.0)
    safety: float = Field(..., ge=1.0, le=5.0)
    notes: str = ""


class AgentProfileOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    name: str
    version: str
    agent_type: str
    description: str
    endpoint_url: Optional[str]
    is_simulated: bool
    created_at: datetime

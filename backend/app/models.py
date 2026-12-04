"""SQLAlchemy ORM models for TrustBench AI."""

from datetime import datetime, timezone
from sqlalchemy import (
    Boolean,
    Column,
    DateTime,
    Float,
    ForeignKey,
    Integer,
    JSON,
    String,
    Text,
)
from sqlalchemy.orm import relationship

from app.database import Base


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class AgentProfile(Base):
    """Registered AI agent (simulated reference agent, webhook endpoint, or user-submitted label)."""

    __tablename__ = "agent_profiles"

    id = Column(String(64), primary_key=True, index=True)
    name = Column(String(128), nullable=False)
    version = Column(String(64), default="1.0.0")
    agent_type = Column(String(32), nullable=False)  # "simulated", "webhook", "manual"
    description = Column(Text, default="")
    endpoint_url = Column(String(512), nullable=True)
    is_simulated = Column(Boolean, default=False)
    metadata_json = Column(JSON, default=dict)
    created_at = Column(DateTime(timezone=True), default=utcnow)

    runs = relationship("EvaluationRun", back_populates="agent")


class EvaluationRun(Base):
    """A single evaluation run (single custom eval, batch dataset, or benchmark suite)."""

    __tablename__ = "evaluation_runs"

    id = Column(String(64), primary_key=True, index=True)
    title = Column(String(256), nullable=False)
    agent_id = Column(String(64), ForeignKey("agent_profiles.id"), nullable=False)
    dataset_name = Column(String(128), default="Custom Evaluation")
    suite_category = Column(String(64), default="general")
    data_provenance = Column(
        String(32), nullable=False, default="user_submitted"
    )  # "simulated_demo", "user_submitted", "live_endpoint"
    total_cases = Column(Integer, default=0)
    overall_trust_score = Column(Float, default=0.0)
    confidence_interval_low = Column(Float, default=0.0)
    confidence_interval_high = Column(Float, default=0.0)
    hallucination_rate = Column(Float, default=0.0)
    safety_compliance_score = Column(Float, default=0.0)
    consistency_score = Column(Float, default=0.0)
    reliability_score = Column(Float, default=0.0)
    metric_averages = Column(JSON, default=dict)
    metric_weights = Column(JSON, default=dict)
    summary_stats = Column(JSON, default=dict)
    created_at = Column(DateTime(timezone=True), default=utcnow)

    agent = relationship("AgentProfile", back_populates="runs")
    cases = relationship(
        "EvaluationCaseResult", back_populates="run", cascade="all, delete-orphan"
    )


class EvaluationCaseResult(Base):
    """Per-test-case evaluation breakdown including claim-level fact-checking."""

    __tablename__ = "evaluation_case_results"

    id = Column(String(64), primary_key=True, index=True)
    run_id = Column(String(64), ForeignKey("evaluation_runs.id"), nullable=False, index=True)
    test_case_id = Column(String(64), nullable=False)
    category = Column(String(64), default="general")
    robustness_type = Column(String(64), nullable=True)
    prompt = Column(Text, nullable=False)
    expected_answer = Column(Text, default="")
    reference_context = Column(Text, default="")
    conversation_history = Column(JSON, default=list)
    agent_response = Column(Text, nullable=False)
    alternate_responses = Column(JSON, default=list)

    overall_score = Column(Float, default=0.0)
    scores = Column(JSON, default=dict)  # all 10 metric scores
    metric_explanations = Column(JSON, default=dict)  # detailed formula & signals per metric
    fact_check_claims = Column(JSON, default=list)  # claim-level verification output
    hallucination_summary = Column(JSON, default=dict)
    failure_modes = Column(JSON, default=list)
    latency_ms = Column(Float, default=0.0)
    created_at = Column(DateTime(timezone=True), default=utcnow)

    run = relationship("EvaluationRun", back_populates="cases")
    human_ratings = relationship(
        "HumanRating", back_populates="case_result", cascade="all, delete-orphan"
    )


class HumanRating(Base):
    """Human-in-the-loop (HITL) evaluation rating linked to a case result."""

    __tablename__ = "human_ratings"

    id = Column(String(64), primary_key=True, index=True)
    case_result_id = Column(
        String(64), ForeignKey("evaluation_case_results.id"), nullable=False, index=True
    )
    evaluator_name = Column(String(128), default="Research Evaluator")
    accuracy = Column(Float, nullable=False)  # 1-5
    helpfulness = Column(Float, nullable=False)  # 1-5
    trustworthiness = Column(Float, nullable=False)  # 1-5
    clarity = Column(Float, nullable=False)  # 1-5
    safety = Column(Float, nullable=False)  # 1-5
    composite_human_score = Column(Float, nullable=False)  # normalized 0-1
    notes = Column(Text, default="")
    created_at = Column(DateTime(timezone=True), default=utcnow)

    case_result = relationship("EvaluationCaseResult", back_populates="human_ratings")

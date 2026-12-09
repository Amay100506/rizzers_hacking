import uuid
from datetime import datetime, timezone

from sqlalchemy import Boolean, DateTime, ForeignKey, Integer, JSON, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base


def utc_now() -> datetime:
    return datetime.now(timezone.utc)


def new_id() -> str:
    return str(uuid.uuid4())


class Project(Base):
    __tablename__ = "projects"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_id)
    title: Mapped[str] = mapped_column(String(200), nullable=False)
    client_name: Mapped[str | None] = mapped_column(String(160), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utc_now, onupdate=utc_now
    )

    versions: Mapped[list["BriefVersion"]] = relationship(
        "BriefVersion",
        back_populates="project",
        cascade="all, delete-orphan",
        order_by="BriefVersion.version_number.desc()",
    )


class BriefVersion(Base):
    __tablename__ = "brief_versions"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_id)
    project_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("projects.id", ondelete="CASCADE"), nullable=False, index=True
    )
    version_number: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    status: Mapped[str] = mapped_column(String(32), nullable=False, default="draft")
    raw_request: Mapped[str] = mapped_column(Text, nullable=False)
    summary: Mapped[str] = mapped_column(Text, nullable=False, default="")
    engine_used: Mapped[str] = mapped_column(String(120), nullable=False, default="deterministic")

    pipeline_trace_json: Mapped[dict] = mapped_column(JSON, nullable=False, default=dict)
    vague_terms_json: Mapped[list] = mapped_column(JSON, nullable=False, default=list)
    conflicts_json: Mapped[list] = mapped_column(JSON, nullable=False, default=list)
    brief_data_json: Mapped[dict] = mapped_column(JSON, nullable=False, default=dict)
    checklist_json: Mapped[list] = mapped_column(JSON, nullable=False, default=list)

    approved_by: Mapped[str | None] = mapped_column(String(120), nullable=True)
    approved_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utc_now, onupdate=utc_now
    )

    project: Mapped["Project"] = relationship("Project", back_populates="versions")
    requirements: Mapped[list["RequirementItem"]] = relationship(
        "RequirementItem",
        back_populates="version",
        cascade="all, delete-orphan",
        order_by="RequirementItem.order_index.asc()",
    )
    questions: Mapped[list["ClarificationQuestion"]] = relationship(
        "ClarificationQuestion",
        back_populates="version",
        cascade="all, delete-orphan",
        order_by="ClarificationQuestion.order_index.asc()",
    )


class RequirementItem(Base):
    __tablename__ = "requirement_items"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_id)
    version_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("brief_versions.id", ondelete="CASCADE"), nullable=False, index=True
    )
    category: Mapped[str] = mapped_column(String(40), nullable=False)
    status: Mapped[str] = mapped_column(String(24), nullable=False)
    title: Mapped[str] = mapped_column(String(240), nullable=False)
    description: Mapped[str] = mapped_column(Text, nullable=False, default="")
    evidence_quote: Mapped[str | None] = mapped_column(Text, nullable=True)
    evidence_start: Mapped[int | None] = mapped_column(Integer, nullable=True)
    evidence_end: Mapped[int | None] = mapped_column(Integer, nullable=True)
    evidence_verified: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    downgraded_reason: Mapped[str | None] = mapped_column(Text, nullable=True)
    is_ai_suggestion: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    user_edited: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    resolved_answer: Mapped[str | None] = mapped_column(Text, nullable=True)
    order_index: Mapped[int] = mapped_column(Integer, nullable=False, default=0)

    version: Mapped["BriefVersion"] = relationship("BriefVersion", back_populates="requirements")


class ClarificationQuestion(Base):
    __tablename__ = "clarification_questions"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_id)
    version_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("brief_versions.id", ondelete="CASCADE"), nullable=False, index=True
    )
    priority: Mapped[str] = mapped_column(String(20), nullable=False, default="medium")
    category: Mapped[str] = mapped_column(String(40), nullable=False, default="general")
    question: Mapped[str] = mapped_column(Text, nullable=False)
    rationale: Mapped[str] = mapped_column(Text, nullable=False, default="")
    related_quote: Mapped[str | None] = mapped_column(Text, nullable=True)
    related_requirement_id: Mapped[str | None] = mapped_column(String(36), nullable=True)
    suggested_answers_json: Mapped[list] = mapped_column(JSON, nullable=False, default=list)
    client_answer: Mapped[str | None] = mapped_column(Text, nullable=True)
    is_resolved: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    order_index: Mapped[int] = mapped_column(Integer, nullable=False, default=0)

    version: Mapped["BriefVersion"] = relationship("BriefVersion", back_populates="questions")


class AuditEvent(Base):
    __tablename__ = "audit_events"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_id)
    project_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("projects.id", ondelete="CASCADE"), nullable=False, index=True
    )
    version_id: Mapped[str | None] = mapped_column(String(36), nullable=True)
    action: Mapped[str] = mapped_column(String(64), nullable=False)
    actor: Mapped[str] = mapped_column(String(40), nullable=False, default="human")
    details_json: Mapped[dict] = mapped_column(JSON, nullable=False, default=dict)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now)

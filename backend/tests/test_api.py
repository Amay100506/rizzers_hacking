"""Full FastAPI integration tests covering analysis, editing, answering, approval & Scope Guard diff."""

import os
import tempfile
from fastapi.testclient import TestClient

# Configure isolated SQLite test DB before importing app
_tmp_db = tempfile.NamedTemporaryFile(suffix=".db", delete=False)
_tmp_db.close()
os.environ["DATABASE_URL"] = f"sqlite:///{_tmp_db.name}"
os.environ["AI_PROVIDER"] = "deterministic"

from app.database import Base, engine  # noqa: E402
from app.main import app  # noqa: E402


def setup_module(_module):
    Base.metadata.create_all(bind=engine)


def teardown_module(_module):
    engine.dispose()
    if os.path.exists(_tmp_db.name):
        os.remove(_tmp_db.name)


def test_end_to_end_project_lifecycle():
    with TestClient(app) as client:
        # 1. Health & samples
        health = client.get("/api/health")
        assert health.status_code == 200
        assert health.json()["status"] == "ok"

        samples = client.get("/api/samples")
        assert samples.status_code == 200
        assert len(samples.json()["samples"]) >= 3

        # 2. Analyze v1
        resp = client.post(
            "/api/analyze",
            json={
                "project_title": "Test Shop",
                "client_name": "Acme Co",
                "raw_request": "Build a modern e-commerce website quickly with payments.",
            },
        )
        assert resp.status_code == 200
        v1 = resp.json()
        project_id = v1["project_id"]
        v1_id = v1["id"]
        assert v1["version_number"] == 1
        assert v1["status"] == "draft"
        assert v1["brief_data"]["timeline_and_deadlines"] == "To be confirmed"
        initial_score = v1["pipeline_trace"]["readiness"]["score"]

        # 3. Answer a timeline question and verify Brief + Readiness update live
        timeline_q = next(
            (q for q in v1["questions"] if q["category"] == "timeline"),
            v1["questions"][0],
        )
        ans_resp = client.post(
            f"/api/versions/{v1_id}/questions/{timeline_q['id']}/answer",
            json={
                "client_answer": "June 30, 2027",
                "mark_resolved": True,
                "apply_to_brief": True,
            },
        )
        assert ans_resp.status_code == 200
        updated_v1 = ans_resp.json()
        assert any(q["is_resolved"] for q in updated_v1["questions"])
        assert updated_v1["pipeline_trace"]["readiness"]["score"] > initial_score

        # 3b. Engine test endpoint validation
        eng_test = client.post(
            "/api/engine/test",
            json={"provider": "openai_compat", "openai_compat_base_url": ""},
        )
        assert eng_test.status_code == 200
        assert eng_test.json()["ok"] is False

        # 4. Approve v1 (immutable snapshot)
        approve_resp = client.post(
            f"/api/versions/{v1_id}/approve",
            json={"approved_by": "Amay Kumar"},
        )
        assert approve_resp.status_code == 200
        assert approve_resp.json()["status"] == "approved"

        # Trying to mutate approved v1 must return 409 Conflict
        mut_resp = client.patch(
            f"/api/versions/{v1_id}/brief",
            json={"brief_data": updated_v1["brief_data"]},
        )
        assert mut_resp.status_code == 409

        # 5. Analyze follow-up request -> v2 and compute Scope Guard Diff
        v2_resp = client.post(
            "/api/analyze",
            json={
                "project_id": project_id,
                "raw_request": (
                    "Build a modern e-commerce website quickly with payments, "
                    "plus add a mobile app and analytics dashboard."
                ),
            },
        )
        assert v2_resp.status_code == 200
        v2 = v2_resp.json()
        assert v2["version_number"] == 2

        diff_resp = client.get(
            f"/api/projects/{project_id}/diff",
            params={"base_version_id": v1_id, "compare_version_id": v2["id"]},
        )
        assert diff_resp.status_code == 200
        diff = diff_resp.json()
        assert diff["scope_creep_risk_count"] >= 1
        assert len(diff["impacted_brief_sections"]) >= 1

        # 6. Audit trail & export checks
        audit_resp = client.get(f"/api/projects/{project_id}/audit")
        assert audit_resp.status_code == 200
        actions = [e["action"] for e in audit_resp.json()["events"]]
        assert "analyzed" in actions
        assert "question_answered" in actions
        assert "version_approved" in actions

        qa_export = client.get(f"/api/versions/{v1_id}/export", params={"format": "qa_checklist"})
        assert qa_export.status_code == 200
        assert "QA Acceptance Checklist" in qa_export.json()["content"]

        email_export = client.get(f"/api/versions/{v1_id}/export", params={"format": "client_email", "tone": "formal"})
        assert email_export.status_code == 200
        assert "Scope Clarifications" in email_export.json()["content"]

        chat_export = client.get(f"/api/versions/{v1_id}/export", params={"format": "client_chat"})
        assert chat_export.status_code == 200
        assert "Quick questions for" in chat_export.json()["content"]

        plain_export = client.get(f"/api/versions/{v1_id}/export", params={"format": "plain"})
        assert plain_export.status_code == 200
        assert "Timeline" in plain_export.json()["content"]

        eml = b"From: Sarah <sarah@acme.io>\r\nSubject: Patient Portal Redesign\r\n\r\nBuild a 4-page patient portal by June 1, 2027."
        up = client.post("/api/parse-upload", files={"file": ("portal.eml", eml, "message/rfc822")})
        assert up.status_code == 200
        assert up.json()["project_title"] == "Patient Portal Redesign"
        assert up.json()["client_name"] == "Sarah"
        assert "4-page patient portal" in up.json()["raw_request"]


def test_supabase_database_url_normalization():
    from app.config import Settings

    s1 = Settings(database_url="postgres://user:pass@aws-0-ap-south-1.pooler.supabase.com:6543/postgres")
    s2 = Settings(database_url="postgresql://user:pass@db.xyz.supabase.co:5432/postgres")
    assert s1.normalized_database_url.startswith("postgresql+psycopg://")
    assert s2.normalized_database_url.startswith("postgresql+psycopg://")


def test_apply_client_reply_resolves_multiple_gaps_at_once():
    with TestClient(app) as client:
        resp = client.post(
            "/api/analyze",
            json={
                "project_title": "Reply Test Shop",
                "raw_request": "Build a modern e-commerce website quickly with payments and user accounts.",
            },
        )
        assert resp.status_code == 200
        v1 = resp.json()
        initial_score = v1["pipeline_trace"]["readiness"]["score"]

        reply_resp = client.post(
            f"/api/versions/{v1['id']}/apply-reply",
            json={
                "reply_text": (
                    "We need 5 pages: Home, Shop, Product, Cart, and Account. "
                    "Launch by July 20, 2027. Budget is $5,000. "
                    "Use Stripe for payments and Google login. We will provide all copy and images. "
                    "Include 2 rounds of revision."
                )
            },
        )
        assert reply_resp.status_code == 200
        updated = reply_resp.json()
        assert updated["pipeline_trace"]["readiness"]["score"] > initial_score
        assert "July 20, 2027" in updated["brief_data"]["timeline_and_deadlines"]
        assert "$5,000" in updated["brief_data"]["budget_and_pricing"]
        assert "2 rounds of revision" in updated["brief_data"]["definition_of_done"]
        assert any(q["is_resolved"] for q in updated["questions"])


def test_parse_upload_supports_docx_files():
    import io
    import docx

    doc = docx.Document()
    doc.core_properties.title = "Vendor RFP"
    doc.core_properties.author = "Elena Vance"
    doc.add_paragraph("Build a B2B inventory portal with barcode scanning.")
    buf = io.BytesIO()
    doc.save(buf)
    buf.seek(0)

    with TestClient(app) as client:
        resp = client.post(
            "/api/parse-upload",
            files={
                "file": (
                    "rfp.docx",
                    buf.getvalue(),
                    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
                )
            },
        )
        assert resp.status_code == 200
        data = resp.json()
        assert data["project_title"] == "Vendor RFP"
        assert data["client_name"] == "Elena Vance"
        assert "B2B inventory portal" in data["raw_request"]

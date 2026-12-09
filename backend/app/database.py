from sqlalchemy import create_engine, inspect, text
from sqlalchemy.orm import declarative_base, sessionmaker

from app.config import get_settings

settings = get_settings()
db_url = settings.normalized_database_url

connect_args: dict = {}
if db_url.startswith("sqlite"):
    connect_args = {"check_same_thread": False}
elif "supabase" in db_url or "pooler.supabase.com" in db_url:
    # Disable psycopg3 server-side prepared statements for Supabase PgBouncer pooler compatibility
    connect_args = {"prepare_threshold": None}
    if "sslmode=" not in db_url:
        connect_args["sslmode"] = "require"

engine = create_engine(
    db_url,
    connect_args=connect_args,
    pool_pre_ping=True,
)

SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
Base = declarative_base()


def ensure_schema_columns() -> None:
    """Safely add additive columns on existing SQLite/Postgres tables without wiping user data."""
    inspector = inspect(engine)
    if "clarification_questions" in inspector.get_table_names():
        cols = {c["name"] for c in inspector.get_columns("clarification_questions")}
        if "suggested_answers_json" not in cols:
            with engine.begin() as conn:
                conn.execute(
                    text(
                        "ALTER TABLE clarification_questions ADD COLUMN suggested_answers_json JSON DEFAULT '[]' NOT NULL"
                    )
                )


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()

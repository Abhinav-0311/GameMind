"""Durable PostgreSQL execution queue for design-agent graph operations."""

from __future__ import annotations

from datetime import datetime, timedelta, timezone
import logging
from threading import Event, Thread
from typing import Callable
from uuid import UUID

from sqlalchemy.orm import Session, sessionmaker

from app.config import settings
from app.design_agent.contracts import ResumeDecision
from app.design_agent.provider_factory import build_design_agent_provider
from app.design_agent.workflow import DesignAgentWorkflow
from app.models.design_agent import DesignAgentJob, DesignAgentRun
from app.models.user import ProjectMembership, User
from app.services.gemini_credentials import read_gemini_key


logger = logging.getLogger("gamemind.design_agent_jobs")


class DesignAgentJobService:
    def __init__(
        self,
        session_factory: sessionmaker,
        workflow_factory: Callable[[sessionmaker], DesignAgentWorkflow] | None = None,
    ):
        self.session_factory = session_factory
        self.workflow_factory = workflow_factory

    @staticmethod
    def enqueue_start(db: Session, run: DesignAgentRun) -> DesignAgentJob:
        job = DesignAgentJob(
            run_id=run.id,
            game_project_id=run.game_project_id,
            operation="start",
            idempotency_key=f"start:{run.id}",
            max_attempts=settings.DESIGN_AGENT_JOB_MAX_ATTEMPTS,
        )
        run.status = "queued"
        db.add(job)
        return job

    @staticmethod
    def enqueue_resume(
        db: Session,
        run: DesignAgentRun,
        decision: ResumeDecision,
        artifact_id: UUID,
    ) -> DesignAgentJob:
        correction = decision.decision == 'request_correction'
        if correction:
            from app.design_agent.finding_reviews import content_digest
            scope = content_digest({'action': decision.decision, 'artifact_id': str(artifact_id),
                                    'target_paths': decision.target_paths, 'request_id': str(decision.correction_request_id)})
        job = DesignAgentJob(
            run_id=run.id,
            game_project_id=run.game_project_id,
            operation="resume",
            payload=decision.model_dump(mode="json"),
            idempotency_key=(f'correction:{run.id}:{scope}' if correction else
                f"resume:{run.id}:{artifact_id}:{run.revision_count}:{(run.model_config or {}).get('consecutive_revision_failures', 0)}"),
            max_attempts=1 if correction else settings.DESIGN_AGENT_JOB_MAX_ATTEMPTS,
        )
        run.status = "review_queued"
        db.add(job)
        return job

    def claim_next(self, worker_id: str) -> UUID | None:
        now = datetime.now(timezone.utc)
        lease_cutoff = now - timedelta(seconds=settings.DESIGN_AGENT_JOB_LEASE_SECONDS)
        with self.session_factory() as db:
            # A lost paid retry has an uncertain outcome; never replay it automatically.
            expired = db.query(DesignAgentJob).filter(DesignAgentJob.operation == "retry_critique",
                DesignAgentJob.status == "running", DesignAgentJob.locked_at < lease_cutoff).with_for_update(skip_locked=True).all()
            for lost in expired:
                lost.status, lost.locked_by, lost.locked_at = "failed", None, None
                lost.completed_at = now
                lost.last_error = "Critique retry worker lease expired; outcome unknown. No automatic replay."
                run = db.get(DesignAgentRun, lost.run_id)
                if run and run.status in {"running", "review_queued"}:
                    run.status, run.last_error = "failed", lost.last_error
            reclaimed = db.query(DesignAgentJob).filter(
                DesignAgentJob.status == "running",
                DesignAgentJob.operation != "retry_critique",
                DesignAgentJob.locked_at < lease_cutoff,
            ).update(
                {
                    DesignAgentJob.status: "pending",
                    DesignAgentJob.locked_at: None,
                    DesignAgentJob.locked_by: None,
                },
                synchronize_session=False,
            )
            if reclaimed:
                db.flush()

            job = db.query(DesignAgentJob).filter(
                DesignAgentJob.status == "pending",
                DesignAgentJob.available_at <= now,
            ).order_by(DesignAgentJob.created_at).with_for_update(skip_locked=True).first()
            if job is None:
                db.commit()
                return None
            job.status = "running"
            job.attempts += 1
            job.locked_at = now
            job.locked_by = worker_id
            db.commit()
            return job.id

    def execute(self, job_id: UUID) -> None:
        with self.session_factory() as db:
            job = db.get(DesignAgentJob, job_id)
            if job is None or job.status != "running":
                return
            run = db.get(DesignAgentRun, job.run_id)
            if run is None:
                job.status = "failed"
                job.last_error = "Design-agent run no longer exists."
                job.completed_at = datetime.now(timezone.utc)
                db.commit()
                return
            operation = job.operation
            payload = dict(job.payload or {})
            run_id = run.id
            worker_id = job.locked_by
            byok = (run.model_config or {}).get("gemini_byok") is True
        heartbeat_stop = Event()
        heartbeat = Thread(
            target=self._heartbeat,
            args=(job_id, worker_id, heartbeat_stop),
            daemon=True,
        )
        heartbeat.start()
        resumed = None
        provider = None
        gemini_key = None
        try:
            if self.workflow_factory:
                workflow = self.workflow_factory(self.session_factory)
            else:
                if byok and (operation != "resume" or payload.get("decision") != "approve"):
                    gemini_key = self._gemini_key_for_run(run_id)
                if byok:
                    if settings.GEMINI_BYOK_ENCRYPTION_KEY is None:
                        raise ValueError("Gemini BYOK is disabled.")
                    provider = build_design_agent_provider(gemini_key=gemini_key)
                elif settings.GEMINI_BYOK_ENCRYPTION_KEY is not None:
                    provider = build_design_agent_provider(settings.model_copy(update={"GEMINI_BYOK_ENCRYPTION_KEY": None}))
                else:
                    provider = build_design_agent_provider()
                workflow = DesignAgentWorkflow(
                    database_url=settings.DATABASE_URL, session_factory=self.session_factory, provider=provider
                )
            if operation == "start":
                with self.session_factory() as db:
                    run = db.get(DesignAgentRun, run_id)
                    workflow.start(run)
            elif operation == "resume":
                resumed = workflow.resume(run_id, ResumeDecision.model_validate(payload))
            elif operation == "retry_critique":
                workflow.retry_critique(run_id, UUID(payload["artifact_id"]), UUID(payload["failed_execution_id"]), job_id, worker_id)
            else:
                raise ValueError(f"Unsupported design-agent job operation: {operation}")
        except Exception as error:
            message = str(error)
            if gemini_key:
                message = message.replace(gemini_key, "[redacted]")
            self._record_failure(job_id, worker_id, message)
            return
        finally:
            heartbeat_stop.set()
            heartbeat.join(timeout=2)
            if byok and provider is not None:
                provider.llm_provider.close()

        with self.session_factory() as db:
            job = db.query(DesignAgentJob).filter(
                DesignAgentJob.id == job_id,
                DesignAgentJob.status == "running",
                DesignAgentJob.locked_by == worker_id,
            ).first()
            if job is None:
                logger.warning("Design-agent job %s completed after its lease was lost", job_id)
                return
            rejected_revision = isinstance(resumed, dict) and resumed.get("revision_failed")
            rejected_finalization = isinstance(resumed, dict) and resumed.get("finalization_failed")
            job.status = "failed" if rejected_revision or rejected_finalization else "succeeded"
            if rejected_revision:
                job.last_error = "Revision failed; no new draft or revision slot consumed. Previous draft retained for human review. No automatic retry."
            if rejected_finalization:
                job.last_error = db.get(DesignAgentRun, run_id).last_error
            job.locked_at = None
            job.locked_by = None
            job.completed_at = datetime.now(timezone.utc)
            db.commit()
        logger.info("Design-agent job %s %s", job_id, "finalization rejected" if rejected_finalization
                    else "revision rejected" if rejected_revision else "succeeded")

    def _heartbeat(self, job_id: UUID, worker_id: str | None, stop: Event) -> None:
        interval = max(5.0, settings.DESIGN_AGENT_JOB_LEASE_SECONDS / 3)
        while not stop.wait(interval):
            with self.session_factory() as db:
                job = db.get(DesignAgentJob, job_id)
                if job is None or job.status != "running" or job.locked_by != worker_id:
                    return
                job.locked_at = datetime.now(timezone.utc)
                db.commit()

    def _gemini_key_for_run(self, run_id: UUID) -> str:
        with self.session_factory() as db:
            run = db.get(DesignAgentRun, run_id)
            owner = db.get(User, run.created_by_user_id) if run and run.created_by_user_id else None
            membership = db.query(ProjectMembership).filter_by(
                user_id=owner.id, game_project_id=run.game_project_id
            ).first() if owner else None
            if not owner or not owner.is_active or not membership or membership.role not in {"owner", "editor"}:
                raise ValueError("The Gemini account no longer has access to this workspace.")
            if settings.require_email_verification and not owner.email_verified:
                raise ValueError("The Gemini account needs a verified email.")
            return read_gemini_key(owner)

    def _record_failure(self, job_id: UUID, worker_id: str | None, error: str) -> None:
        with self.session_factory() as db:
            job = db.query(DesignAgentJob).filter(
                DesignAgentJob.id == job_id,
                DesignAgentJob.status == "running",
                DesignAgentJob.locked_by == worker_id,
            ).first()
            if job is None:
                logger.warning("Design-agent job %s failed after its lease was lost", job_id)
                return
            run = db.get(DesignAgentRun, job.run_id)
            job.last_error = error[:4000]
            job.locked_at = None
            job.locked_by = None
            # A failed critique leaves a saved draft at a critique-only checkpoint.
            # Replaying the start would spend quota generating a draft we already have.
            critique_failed = job.operation == "start" and run is not None and run.current_node == "critique"
            if job.attempts < job.max_attempts and not critique_failed:
                job.status = "pending"
                job.available_at = datetime.now(timezone.utc) + timedelta(
                    seconds=min(30, 2 ** job.attempts)
                )
                if run:
                    run.status = "queued" if job.operation == "start" else "review_queued"
            else:
                job.status = "failed"
                job.completed_at = datetime.now(timezone.utc)
                if run:
                    run.status = "failed"
                    run.last_error = error[:4000]
            db.commit()
        logger.warning("Design-agent job %s failed: %s", job_id, error)

    def process_one(self, worker_id: str) -> bool:
        job_id = self.claim_next(worker_id)
        if job_id is None:
            return False
        logger.info("Design-agent worker %s claimed job %s", worker_id, job_id)
        self.execute(job_id)
        return True

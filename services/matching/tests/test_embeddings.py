from __future__ import annotations

from datetime import UTC, datetime
from types import SimpleNamespace

import pytest

from app import service
from app.embeddings import SkillSimilarity, ensure_profile_fit
from app.scoring import score_candidate
from app.types import ApplicantProfile, JobCriteria


class _MissingEmbeddingsCursor:
    def __init__(self, connection: _MissingEmbeddingsConnection) -> None:
        self.connection = connection

    async def __aenter__(self) -> _MissingEmbeddingsCursor:
        return self

    async def __aexit__(self, *_args) -> None:
        return None

    async def execute(self, query: str, *_args) -> None:
        if " ".join(query.split()) != "SELECT to_regclass('embeddings')":
            raise AssertionError(f"Unexpected query for a missing embeddings table: {query}")
        self.connection.table_checks += 1

    async def fetchone(self) -> tuple[None]:
        return (None,)


class _MissingEmbeddingsConnection:
    def __init__(self) -> None:
        self.table_checks = 0

    def cursor(self, *_args, **_kwargs) -> _MissingEmbeddingsCursor:
        return _MissingEmbeddingsCursor(self)

    def transaction(self) -> _AsyncContext:
        return _AsyncContext()


class _AsyncContext:
    def __init__(self, value=None) -> None:
        self.value = value

    async def __aenter__(self):
        return self.value

    async def __aexit__(self, *_args) -> None:
        return None


class _Pool:
    def __init__(self, connection: _MissingEmbeddingsConnection) -> None:
        self._connection = connection

    def connection(self) -> _AsyncContext:
        return _AsyncContext(self._connection)


class _ProfileCache:
    async def get_many(self, versions: dict[str, datetime]):
        return {}, list(versions)

    async def set_many(self, *_args) -> None:
        return None


@pytest.mark.asyncio
async def test_missing_embeddings_table_returns_unavailable(perfect_applicant):
    connection = _MissingEmbeddingsConnection()

    skills = await SkillSimilarity.load(connection, {"JAVASCRIPT"})
    fit = await ensure_profile_fit(
        connection,
        "00000000-0000-0000-0000-000000000001",
        "Frontend Developer",
        [perfect_applicant],
    )

    assert not skills.available
    assert not fit.available
    assert fit.similarity(perfect_applicant.applicant_id) is None
    assert connection.table_checks == 2


@pytest.mark.asyncio
async def test_semantic_run_completes_exact_only_without_embeddings(
    monkeypatch, frontend_job: JobCriteria, perfect_applicant: ApplicantProfile
):
    connection = _MissingEmbeddingsConnection()
    cache = _ProfileCache()
    saved_results = {}
    version = datetime(2026, 12, 2, tzinfo=UTC)

    async def create_run(_connection, _job_id, _trigger):
        return "run-1"

    async def load_job_criteria(_connection, _job_id):
        return frontend_job

    async def load_candidate_pool(_connection, _job_id):
        return [
            {
                "applicant_id": perfect_applicant.applicant_id,
                "profile_version": version,
            }
        ]

    async def load_full_profiles(_connection, applicant_ids):
        return {perfect_applicant.applicant_id: perfect_applicant}

    async def save_run_result(_connection, run_id, job_id, matches, candidate_count):
        saved_results.update(
            run_id=run_id,
            job_id=job_id,
            matches=matches,
            candidate_count=candidate_count,
        )

    monkeypatch.setattr(service, "create_run", create_run)
    monkeypatch.setattr(service, "load_job_criteria", load_job_criteria)
    monkeypatch.setattr(service, "load_candidate_pool", load_candidate_pool)
    monkeypatch.setattr(service, "load_full_profiles", load_full_profiles)
    monkeypatch.setattr(service, "save_run_result", save_run_result)
    monkeypatch.setattr(service, "get_profile_cache", lambda: cache)
    monkeypatch.setattr(service, "get_settings", lambda: SimpleNamespace(semantic_enabled=True))

    report = await service.run_job_match(_Pool(connection), frontend_job.job_id, "MANUAL")

    expected = score_candidate(frontend_job, perfect_applicant, semantic=None, fit=None)
    assert report.status == "COMPLETED"
    assert report.candidate_count == 1
    assert report.eligible_count == 1
    assert report.matches[0].score == expected.score
    assert report.matches[0].factors[-1].reason == "Profile fit: no embeddings yet (neutral)"
    assert saved_results["matches"] == report.matches
    assert connection.table_checks == 2

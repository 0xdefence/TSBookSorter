"""The pipeline_runs ledger: what work is already done, per document and stage."""

import json
from uuid import UUID

import psycopg


def is_complete(
    conn: psycopg.Connection, document_id: UUID, stage: str, input_hash: str
) -> bool:
    """True only when a run for this exact input finished with status 'complete'."""
    with conn.cursor() as cur:
        cur.execute(
            "select status from pipeline_runs "
            "where document_id = %s and stage = %s and input_hash = %s",
            (document_id, stage, input_hash),
        )
        row = cur.fetchone()
    return row is not None and row[0] == "complete"


def start_run(
    conn: psycopg.Connection, document_id: UUID, stage: str, input_hash: str
) -> UUID:
    """Open (or re-open) the run row for this document/stage/input. Idempotent."""
    with conn.cursor() as cur:
        cur.execute(
            "insert into pipeline_runs (document_id, stage, input_hash, status) "
            "values (%s, %s, %s, 'running') "
            "on conflict (document_id, stage, input_hash) do update "
            "set status = 'running', started_at = now(), "
            "    finished_at = null, error = null "
            "returning id",
            (document_id, stage, input_hash),
        )
        return cur.fetchone()[0]


def finish_run(
    conn: psycopg.Connection,
    run_id: UUID,
    status: str,
    error: dict | None = None,
    tokens_in: int | None = None,
    tokens_out: int | None = None,
) -> None:
    """Close a run. status must be 'complete', 'failed' or 'partial'."""
    if status not in {"complete", "failed", "partial"}:
        raise ValueError(f"invalid run status: {status}")

    with conn.cursor() as cur:
        cur.execute(
            "update pipeline_runs set status = %s, finished_at = now(), "
            "error = %s, tokens_in = %s, tokens_out = %s where id = %s",
            (
                status,
                json.dumps(error) if error is not None else None,
                tokens_in,
                tokens_out,
                run_id,
            ),
        )

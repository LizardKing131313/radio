from __future__ import annotations

import json
import os
import sqlite3
import subprocess
import sys
from pathlib import Path

import pytest


def _run_cli(tmp_path: Path, *args: str) -> subprocess.CompletedProcess[str]:
    env = os.environ.copy()
    env["PYTHONPATH"] = str(Path(__file__).resolve().parents[2])
    env["RADIO_DATABASE_DSN"] = f"sqlite:///{tmp_path / 'probe.db'}"
    script = """
import importlib.abc
import runpy
import sys

blocked = ('manager.prefetch', 'manager.playback', 'manager.search',
           'manager.retention', 'manager.hls', 'yt_dlp')
if sys.argv[1] == 'health':
    blocked += ('manager.track_queue', 'sqlalchemy')
class BlockUnused(importlib.abc.MetaPathFinder):
    def find_spec(self, fullname, path=None, target=None):
        if fullname.startswith(blocked):
            raise AssertionError('Probe imported unrelated dependency: ' + fullname)
sys.meta_path.insert(0, BlockUnused())
sys.argv[0] = 'manager'
runpy.run_module('manager', run_name='__main__')
"""
    return subprocess.run(
        [sys.executable, "-c", script, *args],
        cwd=tmp_path,
        env=env,
        capture_output=True,
        text=True,
        timeout=20,
    )


@pytest.mark.parametrize("component", ["search", "prefetch", "queue-player"])
@pytest.mark.parametrize("state", ["fresh", "stale", "missing"])
def test_health_cli_is_lightweight(tmp_path: Path, component: str, state: str) -> None:
    runtime = tmp_path / "runtime"
    (tmp_path / "data").mkdir()
    (tmp_path / "data/config.yaml").write_text(
        json.dumps({"paths": {"runtime_info_dir": str(runtime)}}), encoding="utf-8"
    )
    heartbeat = runtime / "health" / f"{component}.json"
    if state != "missing":
        heartbeat.parent.mkdir(parents=True)
        heartbeat.write_text("{}", encoding="utf-8")
        if state == "stale":
            os.utime(heartbeat, (1, 1))

    result = _run_cli(tmp_path, "health", "--component", component, "--max-age", "120")
    assert "Probe imported unrelated" not in result.stderr, result.stderr
    assert result.returncode == (0 if state == "fresh" else 1), result.stderr


def test_db_check_cli_does_not_import_workers(tmp_path: Path) -> None:
    with sqlite3.connect(tmp_path / "probe.db") as connection:
        connection.execute("CREATE TABLE tracks (id INTEGER PRIMARY KEY)")
    result = _run_cli(tmp_path, "db-check")
    assert result.returncode == 0, result.stderr

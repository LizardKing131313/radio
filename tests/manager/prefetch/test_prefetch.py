from __future__ import annotations

import asyncio
import os
from collections.abc import Iterator
from pathlib import Path
from types import SimpleNamespace

import pytest
from pydantic import SecretStr

from manager.config import AppConfig
from manager.prefetch.prefetch import PrefetchWorker
from manager.track_queue.models import Track
from manager.track_queue.orm import Base


@pytest.fixture
def worker(tmp_path: Path) -> Iterator[PrefetchWorker]:
    cfg = AppConfig()
    cfg.database.dsn_raw = SecretStr(f"sqlite+pysqlite:///{tmp_path / 'prefetch.db'}")
    cfg.paths.cache_cold = tmp_path / "cold"
    cfg.paths.cache_hot = tmp_path / "hot"
    cfg.paths.cache_blacklist = tmp_path / "blacklist" / "state.json"
    cfg.prefetch.hot_max_items = 2

    prefetch = PrefetchWorker(config=cfg)
    Base.metadata.create_all(prefetch.database.engine)
    prefetch._ensure_dirs()
    try:
        yield prefetch
    finally:
        prefetch.database.close()


@pytest.mark.asyncio
async def test_hot_cache_moves_files_without_cold_duplicates(
    worker: PrefetchWorker,
) -> None:
    track_ids = {
        youtube_id: worker.tracks.upsert(youtube_id, f"Track {youtube_id}", 120)
        for youtube_id in ("track_a", "track_b", "track_c", "track_d")
    }
    for index, youtube_id in enumerate(("track_a", "track_b", "track_c"), start=1):
        path = _write_audio(worker.config.paths.cache_cold / f"{youtube_id}.opus", index)
        worker.tracks.update_track_audio(
            track_id=track_ids[youtube_id],
            audio_path=str(path),
        )

    await worker._refresh_hot_cache()

    assert _names(worker.config.paths.cache_hot) == {"track_b.opus", "track_c.opus"}
    assert _names(worker.config.paths.cache_cold) == {"track_a.opus"}
    assert _names(worker.config.paths.cache_hot).isdisjoint(_names(worker.config.paths.cache_cold))
    assert worker.tracks.get(track_ids["track_b"]).cache_state == "hot"
    assert "/hot/" in worker.tracks.get(track_ids["track_b"]).audio_path.replace("\\", "/")
    assert worker.tracks.get(track_ids["track_a"]).cache_state == "cold"

    hot_b = worker.config.paths.cache_hot / "track_b.opus"
    hot_c = worker.config.paths.cache_hot / "track_c.opus"
    worker.tracks.ban(track_ids["track_c"])
    os.utime(hot_c, (10, 10))
    os.utime(hot_b, (20, 20))
    cold_d = _write_audio(worker.config.paths.cache_cold / "track_d.opus", 30)
    worker.tracks.update_track_audio(track_id=track_ids["track_d"], audio_path=str(cold_d))

    hot_d = await worker._promote_to_hot(cold_d)
    worker.tracks.update_track_cached(
        track_id=track_ids["track_d"],
        cache_state="hot",
        audio_path=str(hot_d),
    )

    assert _names(worker.config.paths.cache_hot) == {"track_b.opus", "track_d.opus"}
    assert _names(worker.config.paths.cache_cold) == {"track_a.opus", "track_c.opus"}
    assert _names(worker.config.paths.cache_hot).isdisjoint(_names(worker.config.paths.cache_cold))
    assert worker.tracks.get(track_ids["track_c"]).cache_state == "cold"
    assert "/cold/" in worker.tracks.get(track_ids["track_c"]).audio_path.replace("\\", "/")
    assert worker.tracks.get(track_ids["track_d"]).cache_state == "hot"

    duplicate_cold_b = _write_audio(worker.config.paths.cache_cold / "track_b.opus", 40)
    worker.tracks.update_track_audio(
        track_id=track_ids["track_b"],
        audio_path=str(duplicate_cold_b),
    )

    await worker._refresh_hot_cache()

    assert not duplicate_cold_b.exists()
    assert worker.tracks.get(track_ids["track_b"]).cache_state == "hot"
    assert "/hot/" in worker.tracks.get(track_ids["track_b"]).audio_path.replace("\\", "/")
    assert _names(worker.config.paths.cache_hot).isdisjoint(_names(worker.config.paths.cache_cold))


@pytest.mark.asyncio
async def test_process_track_uses_existing_hot_file(worker: PrefetchWorker) -> None:
    track_id = worker.tracks.upsert("track_hot", "Hot Track", 120)
    hot_path = _write_audio(worker.config.paths.cache_hot / "track_hot.opus", 1)

    await worker._process_track(
        Track(
            id=track_id,
            youtube_id="track_hot",
            title="Hot Track",
            duration_sec=120,
            url="https://youtu.be/track_hot",
        )
    )

    track = worker.tracks.get(track_id)
    assert track.cache_state == "hot"
    assert track.audio_path == str(hot_path)
    assert not (worker.config.paths.cache_cold / "track_hot.opus").exists()


@pytest.mark.asyncio
async def test_cold_quota_preserves_audio_referenced_by_active_catalog(
    worker: PrefetchWorker,
) -> None:
    track_id = worker.tracks.upsert("protected", "Protected", 120)
    protected = _write_audio(worker.config.paths.cache_cold / "protected.opus", 1)
    orphan = _write_audio(worker.config.paths.cache_cold / "orphan.opus", 2)
    worker.tracks.update_track_audio(track_id=track_id, audio_path=str(protected))
    worker.config.prefetch.cold_quota_bytes = protected.stat().st_size

    await worker._enforce_cold_quota()

    assert protected.exists()
    assert not orphan.exists()


@pytest.mark.asyncio
async def test_download_uses_staging_outside_liquidsoap_playlists(
    worker: PrefetchWorker,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    track_id = worker.tracks.upsert("track_new", "New Track", 120)

    async def fake_download(track: Track, out_path: Path) -> bool:
        assert track.youtube_id == "track_new"
        assert out_path.parent == worker._staging_dir()
        _write_audio(out_path, 1)
        (out_path.parent / f"{track.youtube_id}.opus.tmp").write_text(
            "partial",
            encoding="utf-8",
        )
        return True

    async def fake_measure_lufs(path: Path) -> float:
        assert path.parent == worker._staging_dir()
        return -12.5

    monkeypatch.setattr(worker, "_download_opus", fake_download)
    monkeypatch.setattr(worker, "_measure_lufs", fake_measure_lufs)

    await worker._process_track(
        Track(
            id=track_id,
            youtube_id="track_new",
            title="New Track",
            duration_sec=120,
            url="https://youtu.be/track_new",
        )
    )

    track = worker.tracks.get(track_id)
    assert track.cache_state == "hot"
    assert track.loudness_lufs == -12.5
    assert track.audio_path == str(worker.config.paths.cache_hot / "track_new.opus")
    assert _names(worker.config.paths.cache_hot) == {"track_new.opus"}
    assert _names(worker.config.paths.cache_cold) == set()
    assert _tmp_names(worker.config.paths.cache_hot) == set()
    assert _tmp_names(worker.config.paths.cache_cold) == set()
    assert _tmp_names(worker._staging_dir()) == {"track_new.opus.tmp"}

    await worker._cleanup_staging_cache()

    assert _tmp_names(worker._staging_dir()) == set()


@pytest.mark.asyncio
async def test_download_command_uses_node_runtime_and_download_options(
    worker: PrefetchWorker,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    captured: dict[str, object] = {}
    out_path = worker._staging_dir() / "track_runtime.opus"

    async def fake_proc_exec(*args: str, timeout: int | None = None) -> tuple[int, str, str]:
        captured["args"] = args
        captured["timeout"] = timeout
        _write_audio(out_path, 1)
        return 0, "", ""

    monkeypatch.setattr("manager.prefetch.prefetch.proc_exec", fake_proc_exec)

    result = await worker._download_opus(
        Track(
            id=1,
            youtube_id="track_runtime",
            title="Runtime Track",
            duration_sec=120,
            url="https://youtu.be/track_runtime",
        ),
        out_path,
    )

    args = captured["args"]
    assert result is True
    assert isinstance(args, tuple)
    assert "--no-playlist" in args
    assert "--extract-audio" in args
    assert args[args.index("--audio-format") + 1] == "opus"
    assert args[args.index("--max-filesize") + 1] == str(worker.config.prefetch.download_max_bytes)
    assert args[args.index("--js-runtimes") + 1] == "node"
    assert captured["timeout"] == worker.config.prefetch.download_timeout_sec


def _write_audio(path: Path, mtime: int) -> Path:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text("audio", encoding="utf-8")
    os.utime(path, (mtime, mtime))
    return path


@pytest.mark.asyncio
async def test_capacity_defers_without_blacklisting_and_resumes(
    worker: PrefetchWorker, monkeypatch: pytest.MonkeyPatch
) -> None:
    worker.config.prefetch.min_free_disk_bytes = 200
    worker.config.prefetch.download_max_bytes = 64
    worker.config.prefetch.cold_quota_bytes = 1024
    worker.config.prefetch.hot_max_items = 0
    free = 327
    monkeypatch.setattr(
        "manager.prefetch.prefetch.shutil.disk_usage", lambda _: SimpleNamespace(free=free)
    )
    calls: list[str] = []

    async def download(track: Track, out_path: Path) -> bool:
        calls.append(track.youtube_id)
        _write_audio(out_path, 1)
        return True

    async def measure(path: Path) -> None:
        return None

    monkeypatch.setattr(worker, "_download_opus", download)
    monkeypatch.setattr(worker, "_measure_lufs", measure)
    track_id = worker.tracks.upsert("deferred", "Deferred", 120)
    await worker._process_track(worker.tracks.get(track_id))
    assert calls == []
    assert worker.tracks.get(track_id).fail_count == 0
    assert worker.blacklist.data == {}
    free = 328
    await worker._process_track(worker.tracks.get(track_id))
    assert calls == ["deferred"]
    assert (worker.config.paths.cache_cold / "deferred.opus").exists()


@pytest.mark.asyncio
async def test_full_protected_cache_preserves_audio_and_cache_hits(
    worker: PrefetchWorker, monkeypatch: pytest.MonkeyPatch
) -> None:
    worker.config.prefetch.min_free_disk_bytes = 0
    worker.config.prefetch.download_max_bytes = 1
    existing_id = worker.tracks.upsert("existing", "Existing", 120)
    existing = _write_audio(worker.config.paths.cache_hot / "existing.opus", 1)
    worker.config.prefetch.cold_quota_bytes = existing.stat().st_size

    async def no_download(track: Track, out_path: Path) -> bool:
        pytest.fail("A full protected cache must not start a new download")

    monkeypatch.setattr(worker, "_download_opus", no_download)
    new_id = worker.tracks.upsert("new", "New", 120)
    await worker._process_track(worker.tracks.get(new_id))
    await worker._process_track(worker.tracks.get(existing_id))
    assert existing.read_text(encoding="utf-8") == "audio"
    assert worker.tracks.get(existing_id).audio_path == str(existing)
    assert worker.tracks.get(new_id).fail_count == 0
    assert worker.blacklist.data == {}


@pytest.mark.asyncio
async def test_concurrent_downloads_reserve_before_yielding(
    worker: PrefetchWorker, monkeypatch: pytest.MonkeyPatch
) -> None:
    worker.config.prefetch.min_free_disk_bytes = 0
    worker.config.prefetch.download_max_bytes = 4
    worker.config.prefetch.cold_quota_bytes = 8
    worker.config.prefetch.hot_max_items = 0
    entered, finish = asyncio.Event(), asyncio.Event()
    calls: list[str] = []

    async def download(track: Track, out_path: Path) -> bool:
        calls.append(track.youtube_id)
        entered.set()
        await finish.wait()
        out_path.parent.mkdir(parents=True, exist_ok=True)
        out_path.write_bytes(b"a")
        return True

    async def measure(path: Path) -> None:
        return None

    monkeypatch.setattr(worker, "_download_opus", download)
    monkeypatch.setattr(worker, "_measure_lufs", measure)
    ids = [worker.tracks.upsert(name, name, 120) for name in ("one", "two")]
    first = asyncio.create_task(worker._process_track(worker.tracks.get(ids[0])))
    await asyncio.wait_for(entered.wait(), timeout=2)
    try:
        await worker._process_track(worker.tracks.get(ids[1]))
        assert calls == ["one"]
    finally:
        finish.set()
        await first
    assert (worker.config.paths.cache_cold / "one.opus").exists()
    assert worker.tracks.get(ids[1]).fail_count == 0


@pytest.mark.asyncio
@pytest.mark.parametrize("cancel", [False, True])
async def test_download_reservation_is_released_after_error_or_cancel(
    worker: PrefetchWorker, monkeypatch: pytest.MonkeyPatch, cancel: bool
) -> None:
    worker.config.prefetch.min_free_disk_bytes = 0
    worker.config.prefetch.download_max_bytes = 4
    worker.config.prefetch.cold_quota_bytes = 8
    worker.config.prefetch.hot_max_items = 0
    entered = asyncio.Event()

    async def download(track: Track, out_path: Path) -> bool:
        if track.youtube_id == "first":
            entered.set()
            if cancel:
                await asyncio.Event().wait()
            raise OSError("download failed")
        out_path.parent.mkdir(parents=True, exist_ok=True)
        out_path.write_bytes(b"a")
        return True

    async def measure(path: Path) -> None:
        return None

    monkeypatch.setattr(worker, "_download_opus", download)
    monkeypatch.setattr(worker, "_measure_lufs", measure)
    first_id = worker.tracks.upsert("first", "First", 120)
    task = asyncio.create_task(worker._process_track(worker.tracks.get(first_id)))
    await asyncio.wait_for(entered.wait(), timeout=2)
    if cancel:
        task.cancel()
        with pytest.raises(asyncio.CancelledError):
            await task
    else:
        await task
    second_id = worker.tracks.upsert("second", "Second", 120)
    await worker._process_track(worker.tracks.get(second_id))
    assert (worker.config.paths.cache_cold / "second.opus").exists()


@pytest.mark.asyncio
async def test_oversized_new_staging_output_is_rejected(
    worker: PrefetchWorker, monkeypatch: pytest.MonkeyPatch
) -> None:
    worker.config.prefetch.download_max_bytes = 4
    path = worker._staging_dir() / "oversize.opus"

    async def fake_proc_exec(*args: str, timeout: int | None = None) -> tuple[int, str, str]:
        path.write_bytes(b"12345")
        return 0, "", ""

    monkeypatch.setattr("manager.prefetch.prefetch.proc_exec", fake_proc_exec)
    assert not await worker._download_opus(
        Track(1, "oversize", "Oversize", 120, "https://youtu.be/oversize"), path
    )
    assert not path.exists()


@pytest.mark.asyncio
async def test_storage_stat_failure_defers_without_track_failure(
    worker: PrefetchWorker, monkeypatch: pytest.MonkeyPatch
) -> None:
    def unavailable(path: Path) -> None:
        raise OSError("filesystem unavailable")

    monkeypatch.setattr("manager.prefetch.prefetch.shutil.disk_usage", unavailable)
    track_id = worker.tracks.upsert("defer_stat", "Defer", 120)
    await worker._process_track(worker.tracks.get(track_id))
    assert worker.tracks.get(track_id).fail_count == 0
    assert worker.blacklist.data == {}


def _names(path: Path) -> set[str]:
    return {item.name for item in path.glob("*.opus")}


def _tmp_names(path: Path) -> set[str]:
    return {item.name for item in path.glob("*.tmp")}

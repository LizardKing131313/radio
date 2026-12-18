"""Тонкая точка входа для контейнерных команд.

Kubernetes владеет жизненным циклом процессов. Здесь только сопоставление
CLI-команды с конкретным воркером/процессом, который должен жить в контейнере.
"""

from __future__ import annotations

import argparse
import asyncio
import sys
import time

from manager.config import get_settings
from manager.health import check_component
from manager.logger import configure_logging


def run(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(prog="radio-manager")
    parser.add_argument(
        "command",
        choices=[
            "db-check",
            "health",
            "search",
            "prefetch",
            "queue-player",
            "ffmpeg-hls",
            "retention",
        ],
    )
    parser.add_argument(
        "--delete",
        action="store_true",
        help="Apply retention deletions; without it retention is a dry-run.",
    )
    parser.add_argument(
        "--component", choices=["search", "prefetch", "queue-player", "liquidsoap", "ffmpeg"]
    )
    parser.add_argument("--max-age", type=int, default=120)
    args = parser.parse_args(argv)

    configure_logging()

    try:
        if args.command == "db-check":
            from manager.track_queue.db import check_database_schema

            return check_database_schema()
        if args.command == "health":
            if args.component is None:
                parser.error("health requires --component")
            return (
                0
                if check_component(get_settings(), args.component, args.max_age, now=time.time())
                else 1
            )
        if args.command == "search":
            from manager.search.search_service import run_search_loop

            asyncio.run(run_search_loop())
            return 0
        if args.command == "prefetch":
            from manager.prefetch.prefetch import PrefetchWorker

            asyncio.run(PrefetchWorker().run_forever())
            return 0
        if args.command == "queue-player":
            from manager.playback.queue_player import QueuePlayer

            asyncio.run(QueuePlayer().run_forever())
            return 0
        if args.command == "ffmpeg-hls":
            from manager.hls import exec_ffmpeg_hls

            return exec_ffmpeg_hls()
        if args.command == "retention":
            from manager.retention import run_retention

            return run_retention(dry_run=not args.delete)
    except (KeyboardInterrupt, SystemExit):
        return 0
    return 2


if __name__ == "__main__":
    raise SystemExit(run(sys.argv[1:]))

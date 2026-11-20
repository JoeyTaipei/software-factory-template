"""The parallel-run guard (tests/xdist_guard.py): `shared_external` tests never
run under pytest-xdist. Copy to `tests/test_xdist_guard.py`.

Every run here is a dummy project in tmp_path, so no test reaches the outside
system; the last test checks this repo's own wiring, in process.
"""

import os
import subprocess
import sys
from pathlib import Path

GUARD_DIR = Path(__file__).resolve().parent
GUARD_MESSAGE = "shared_external tests must never run under pytest-xdist"


def run_pytest(*args: str, cwd: Path) -> subprocess.CompletedProcess[str]:
    env = {k: v for k, v in os.environ.items() if not k.startswith("PYTEST_")}
    env["PYTHONPATH"] = str(GUARD_DIR)
    return subprocess.run(
        [sys.executable, "-m", "pytest", "-p", "no:cacheprovider", "-p", "xdist_guard", *args],
        cwd=cwd,
        env=env,
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",  # Windows would decode as cp1252 and crash on UTF-8 output
        timeout=300,
    )


def dummy_project(tmp_path: Path) -> Path:
    (tmp_path / "pytest.ini").write_text("[pytest]\naddopts = --strict-markers\n", encoding="utf-8")
    (tmp_path / "test_dummy.py").write_text(
        "import pytest\n\n\n"
        "@pytest.mark.shared_external\n"
        "def test_marked():\n    pass\n\n\n"
        "def test_plain():\n    pass\n",
        encoding="utf-8",
    )
    return tmp_path


def test_a_marked_test_in_an_xdist_worker_fails_loudly(tmp_path):
    result = run_pytest("-m", "shared_external", "-n", "2", cwd=dummy_project(tmp_path))

    out = result.stdout + result.stderr
    assert result.returncode != 0
    assert GUARD_MESSAGE in out
    assert "1 passed" not in out


def test_a_marked_test_with_workers_requested_is_refused_at_collection(tmp_path):
    result = run_pytest("-m", "shared_external", "--collect-only", "-q", "-n", "2", cwd=dummy_project(tmp_path))

    assert result.returncode != 0
    assert GUARD_MESSAGE in result.stdout + result.stderr


def test_a_parallel_run_with_marked_tests_deselected_passes(tmp_path):
    result = run_pytest("-m", "not shared_external", "-n", "2", cwd=dummy_project(tmp_path))

    out = result.stdout + result.stderr
    assert result.returncode == 0, out
    assert "1 passed" in out
    assert GUARD_MESSAGE not in out


def test_a_serial_run_of_marked_tests_passes(tmp_path):
    result = run_pytest("-m", "shared_external", cwd=dummy_project(tmp_path))

    assert result.returncode == 0, result.stdout + result.stderr


def guard_hooks(config, name: str) -> list:
    caller = getattr(config.pluginmanager.hook, name)
    return [impl.function for impl in caller.get_hookimpls() if impl.function.__module__ == "xdist_guard"]


def test_the_repo_conftest_registers_both_guard_hooks(request):
    # The tests above load the guard with `-p xdist_guard`; this one checks that
    # the repo's own conftest (`pytest_plugins = ("xdist_guard",)`) loads it.
    assert guard_hooks(request.config, "pytest_collection_modifyitems")
    assert guard_hooks(request.config, "pytest_runtest_setup")

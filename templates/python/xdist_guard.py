"""Tests that drive a real shared external system never run in parallel.

Copy to `tests/xdist_guard.py` in a Python project that runs its offline tests
with pytest-xdist (`-n`) and has tests that touch one shared outside system
(a test site, one account, one sandbox). Mark those tests `shared_external`
and register the plugin in `tests/conftest.py`:

    pytest_plugins = ("xdist_guard",)

with `tests` on the import path (`[tool.pytest.ini_options] pythonpath = ["tests"]`).
Then copy `test_xdist_guard.py` next to it: its last test proves the repo's
own conftest really loads both hooks. (PO Agent, 19-20 Nov 2026: the guard
passed every dummy-project test but was not registered in the repo; a
second-model review caught it.)

Two hooks keep marked tests out of any parallel run:

- in an xdist worker (however started: `-n`, `--tx`, PYTEST_ADDOPTS): every
  selected marked test fails in setup, before any fixture runs, so nothing
  logs in. A collection error there would be lost in xdist's crash report.
- in the main process with `-n` or `--tx` set: a usage error once collection
  and `-m` are done. (xdist switches itself off under `--collect-only`, so
  `--collect-only -n 2` alone proves nothing about workers.)
"""

import pytest

MARKER = "shared_external"
MESSAGE = (
    f"{MARKER} tests must never run under pytest-xdist (-n): they drive one "
    "shared outside system, one test at a time. Run them without -n."
)


def _worker(config: pytest.Config) -> bool:
    return hasattr(config, "workerinput")


def _parallel_requested(config: pytest.Config) -> bool:
    return bool(
        config.getoption("numprocesses", default=None)
        or config.getoption("tx", default=None)
    )


def pytest_configure(config: pytest.Config) -> None:
    config.addinivalue_line(
        "markers", f"{MARKER}: drives a real shared outside system; never run in parallel"
    )


@pytest.hookimpl(trylast=True)
def pytest_collection_modifyitems(config: pytest.Config, items) -> None:
    # trylast: after `-m` has deselected, so only selected tests count.
    if _worker(config) or not _parallel_requested(config):
        return
    marked = [item for item in items if item.get_closest_marker(MARKER)]
    if marked:
        raise pytest.UsageError(f"{MESSAGE} Selected: {len(marked)} {MARKER} tests.")


@pytest.hookimpl(tryfirst=True)
def pytest_runtest_setup(item: pytest.Item) -> None:
    if _worker(item.config) and item.get_closest_marker(MARKER):
        pytest.fail(MESSAGE, pytrace=False)

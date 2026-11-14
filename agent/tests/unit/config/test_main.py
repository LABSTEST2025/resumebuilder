"""Invariants of the branchless launcher."""

import ast
from pathlib import Path

MAIN = Path(__file__).resolve().parents[3] / "main.py"


def _source() -> str:
    return MAIN.read_text(encoding="utf-8")


def _tree() -> ast.Module:
    return ast.parse(_source())


def test_main_has_no_conditional_branch() -> None:
    assert not [node for node in ast.walk(_tree()) if isinstance(node, ast.If)]


def test_main_has_no_default_values() -> None:
    for node in ast.walk(_tree()):
        if isinstance(node, ast.arguments):
            assert not node.defaults
            assert not node.kw_defaults


def test_main_binds_to_loopback() -> None:
    assert 'host="127.0.0.1"' in _source()


def test_main_applies_privacy_defaults_before_other_imports() -> None:
    source = _source()
    call = source.index("apply_privacy_defaults(os.environ)")
    assert call < source.index("import logging")
    assert call < source.index("import uvicorn")
    assert call < source.index("from dotenv import load_dotenv")
    assert call < source.index("from resume_agent.api.app import create_app")


def test_main_loads_dotenv_without_override() -> None:
    source = _source()
    assert "load_dotenv" in source
    assert "override=False" in source


def test_main_runs_uvicorn() -> None:
    source = _source()
    assert "uvicorn.run(" in source
    assert "port=settings.agent_port" in source

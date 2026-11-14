"""Invariants of the branchless launcher, checked on the syntax tree."""

import ast
from pathlib import Path

MAIN = Path(__file__).resolve().parents[3] / "main.py"

# Modules whose import must happen after the privacy defaults are applied.
IMPORTS_AFTER_PRIVACY_DEFAULTS = {
    "logging",
    "uvicorn",
    "dotenv",
    "resume_agent.api.app",
}


def _tree() -> ast.Module:
    return ast.parse(MAIN.read_text(encoding="utf-8"))


def _dotted_name(node: ast.expr) -> str | None:
    """Return ``pkg.module.attr`` for a Name/Attribute chain, else ``None``."""
    if isinstance(node, ast.Name):
        return node.id
    if isinstance(node, ast.Attribute):
        base = _dotted_name(node.value)
        return node.attr if base is None else f"{base}.{node.attr}"
    return None


def _top_level_call(tree: ast.Module, dotted_name: str) -> ast.Call:
    """Return the single top-level expression call named ``dotted_name``."""
    calls = [
        statement.value
        for statement in tree.body
        if isinstance(statement, ast.Expr)
        and isinstance(statement.value, ast.Call)
        and _dotted_name(statement.value.func) == dotted_name
    ]
    assert len(calls) == 1, f"expected one top-level {dotted_name}() call, found {len(calls)}"
    return calls[0]


def _keyword(call: ast.Call, name: str) -> ast.keyword:
    """Return the keyword argument ``name`` of ``call``."""
    keywords = [keyword for keyword in call.keywords if keyword.arg == name]
    assert len(keywords) == 1, f"expected one {name}= keyword, found {len(keywords)}"
    return keywords[0]


def _import_lines(tree: ast.Module) -> list[tuple[str, int]]:
    """Return ``(module, line)`` for every import statement in the module."""
    imports: list[tuple[str, int]] = []
    for node in ast.walk(tree):
        if isinstance(node, ast.Import):
            imports.extend((alias.name, node.lineno) for alias in node.names)
        elif isinstance(node, ast.ImportFrom) and node.module is not None:
            imports.append((node.module, node.lineno))
    return imports


def test_main_has_no_conditional_branch() -> None:
    assert not [node for node in ast.walk(_tree()) if isinstance(node, ast.If)]


def test_main_has_no_default_values() -> None:
    for node in ast.walk(_tree()):
        if isinstance(node, ast.arguments):
            assert not node.defaults
            assert not node.kw_defaults


def test_main_binds_uvicorn_to_loopback() -> None:
    call = _top_level_call(_tree(), "uvicorn.run")
    host = _keyword(call, "host").value
    assert isinstance(host, ast.Constant)
    assert host.value == "127.0.0.1"


def test_main_runs_uvicorn_on_the_configured_port() -> None:
    call = _top_level_call(_tree(), "uvicorn.run")
    assert _dotted_name(_keyword(call, "port").value) == "settings.agent_port"


def test_main_applies_privacy_defaults_before_other_imports() -> None:
    tree = _tree()
    call = _top_level_call(tree, "apply_privacy_defaults")
    relevant_imports = [
        (module, line)
        for module, line in _import_lines(tree)
        if module in IMPORTS_AFTER_PRIVACY_DEFAULTS
    ]
    assert {module for module, _ in relevant_imports} == IMPORTS_AFTER_PRIVACY_DEFAULTS
    for module, line in relevant_imports:
        assert call.lineno < line, (
            f"apply_privacy_defaults() must run before `import {module}` "
            f"(line {line}), found line {call.lineno}"
        )


def test_main_loads_dotenv_without_override() -> None:
    call = _top_level_call(_tree(), "load_dotenv")
    override = _keyword(call, "override").value
    assert isinstance(override, ast.Constant)
    assert override.value is False

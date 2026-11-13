.PHONY: check check-final check-ts check-py check-imports check-dup check-secrets e2e py-integration
check: check-ts check-py check-imports check-dup check-secrets
check-ts:
	npx eslint . --max-warnings=0
	npx tsc --noEmit
	npx vitest run --coverage
check-py:
	cd agent && uv run --frozen ruff format --check .
	cd agent && uv run --frozen ruff check .
	cd agent && uv run --frozen mypy
	cd agent && uv run --frozen pytest -m "not integration" --cov=resume_agent --cov-config=.coveragerc --cov-fail-under=80
check-imports:
	npx depcruise src --config .dependency-cruiser.cjs
	cd agent && uv run --frozen lint-imports
check-dup:
	npx jscpd
check-secrets:
	node scripts/check-no-secrets.mjs
check-final: check py-integration e2e
py-integration:
	cd agent && uv run --frozen pytest -m integration --no-cov
e2e:
	NEXT_TELEMETRY_DISABLED=1 npx next build
	npx playwright test

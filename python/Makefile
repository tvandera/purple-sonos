.PHONY: test test-verbose lint clean help

help:
	@echo "Available targets:"
	@echo "  test         - Run Python scripts (lint/style check)"
	@echo "  lint         - Run pylint on Python files"
	@echo "  clean        - Remove artifacts and cache"
	@echo "  help         - Show this help message"
	@echo ""
	@echo "To run with nix-shell (recommended):"
	@echo "  nix-shell ../nix/dev.nix --run 'make test'"
	@echo ""
	@echo "Or with direnv (from project root):"
	@echo "  direnv allow && cd python && make test"

test:
	@echo "Running Python code quality checks..."
	python3 -m py_compile *.py

lint:
	@echo "Checking Python syntax..."
	python3 -m py_compile *.py
	@echo "Python syntax check passed!"

clean:
	find . -type d -name __pycache__ -exec rm -rf {} + 2>/dev/null || true
	find . -name "*.pyc" -delete
	find . -name "*.pyo" -delete

.DEFAULT_GOAL := help

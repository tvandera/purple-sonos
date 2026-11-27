.PHONY: test test-verbose clean help

help:
	@echo "Available targets:"
	@echo "  test         - Run all Node.js tests"
	@echo "  test-verbose - Run all tests with verbose output"
	@echo "  clean        - Remove test artifacts"
	@echo "  help         - Show this help message"
	@echo ""
	@echo "To run with nix-shell (recommended):"
	@echo "  nix-shell ../nix/dev.nix --run 'make test'"
	@echo ""
	@echo "Or with direnv (from project root):"
	@echo "  direnv allow && cd tests && make test"

test:
	node --test '*.test.cjs'

test-verbose:
	node --test --verbose '*.test.cjs'

clean:
	find . -name "*.log" -delete

.DEFAULT_GOAL := help

# Purple Sonos - Testing Guide

This project contains multiple test suites for Perl, Python, and JavaScript components. Makefiles have been added to each directory to simplify running tests.

## Quick Start

### Using nix-shell (Recommended)

The easiest way to run all tests is with nix-shell, which automatically provides all dependencies:

```bash
cd /path/to/purple-sonos
nix-shell nix/dev.nix --run 'make test'
```

This will run:
- ✅ All Perl tests (Perl testing framework)
- ✅ Python syntax validation
- ✅ All JavaScript/Node.js tests

### Using direnv (Alternative)

If you prefer direnv, you can enable it once and then run make commands normally:

```bash
cd /path/to/purple-sonos
direnv allow
cd perl && make test    # Perl tests
cd ../python && make test   # Python tests
cd ../tests && make test    # JavaScript tests
```

## Test Suites

### Perl Tests (`perl/`)

**Location:** `perl/t/`  
**Test Files:** `.t` files using Perl's Test::Harness framework  
**Current Status:** ✅ 8 test files, 44 tests (all passing)

```bash
# From project root with nix-shell
nix-shell nix/dev.nix --run 'make test-perl'

# From perl/ directory
cd perl
make test                # Run tests (requires nix-shell or direnv)
make test-verbose        # Run with verbose output
make test-dev            # Run with progress display
make help                # Show available targets
```

### Python Scripts (`python/`)

**Location:** `python/`  
**Files:** `cli.py`, `tui.py`  
**Current Status:** ✅ Syntax validation passing

```bash
# From project root with nix-shell
nix-shell nix/dev.nix --run 'make test-python'

# From python/ directory
cd python
make test                # Run syntax check
make lint                # Run Python linter
make help                # Show available targets
```

### JavaScript Tests (`tests/`)

**Location:** `tests/`  
**Test Files:** `.test.cjs` files using Node.js built-in test framework  
**Current Status:** ⚠️ 56 tests (48 passing, 8 failing with pre-existing issues)

```bash
# From project root with nix-shell
nix-shell nix/dev.nix --run 'make test-javascript'

# From tests/ directory
cd tests
make test                # Run all Node.js tests
make test-verbose        # Run with verbose output
make help                # Show available targets
```

## Available Make Targets

### Root Level Makefile

```bash
make test              # Run all tests
make test-perl         # Run Perl tests only
make test-python       # Run Python tests only
make test-javascript   # Run JavaScript tests only
make clean             # Clean all test artifacts
make help              # Show this help message
```

### Perl Directory Makefile

```bash
cd perl
make test              # Run all tests
make test-verbose      # Run with verbose output
make test-dev          # Run with development display
make clean             # Remove test artifacts
make help              # Show available targets
```

### Python Directory Makefile

```bash
cd python
make test              # Run syntax validation
make lint              # Run Python linter
make clean             # Remove artifacts and cache
make help              # Show available targets
```

### Tests Directory Makefile

```bash
cd tests
make test              # Run all Node.js tests
make test-verbose      # Run with verbose output
make clean             # Remove test artifacts
make help              # Show available targets
```

## Dependencies

All dependencies are managed through the nix environment defined in `nix/dev.nix`:

- **Perl:** Test::Harness, Carton, all required CPAN packages
- **Python:** Python 3.x with standard library
- **JavaScript/Node.js:** Node.js 24.19.0+

Dependencies are automatically available when using `nix-shell nix/dev.nix --run`.

## Troubleshooting

### "node: command not found"

You need to run tests within the nix-shell environment:
```bash
nix-shell nix/dev.nix --run 'make test'
```

### "carton: command not found" or "prove: command not found"

Same as above - ensure you're in the nix-shell environment.

### Perl tests fail with "Can't locate module"

Dependencies are missing. Ensure you're in the nix-shell:
```bash
nix-shell nix/dev.nix --run 'cd perl && make test'
```

If using direnv, verify it's enabled:
```bash
direnv status  # Should show "Status: allowed"
```

### JavaScript tests have failures

There are pre-existing issues with some JavaScript tests (8 failures out of 56 tests). These are not related to the Makefile setup.

## Integration with CI/CD

GitHub Actions workflows may use different testing approaches. See `.github/workflows/` for CI configuration.

## Development Workflow

Typical workflow when developing:

```bash
# Enter the nix shell environment (one-time per session)
cd /path/to/purple-sonos
nix-shell nix/dev.nix

# Now all tools are available, run tests as needed
cd perl && make test
cd ../python && make test
cd ../tests && make test

# Or from root
cd .. && make test
```

Or using nix-shell directly for single commands:

```bash
nix-shell nix/dev.nix --run 'make test'
```

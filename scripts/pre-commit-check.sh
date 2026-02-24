#!/bin/bash
#
# Pre-commit Verification Script
# 
# This script runs before each commit to ensure code quality:
# 1. TypeScript type checking
# 2. Linting with Biome
# 3. Build verification
#

set -e  # Exit on first error

echo "🔍 Running pre-commit checks..."
echo ""

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

# Track if any check fails
FAILED=0

# Function to print section headers
print_header() {
    echo ""
    echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
    echo "  $1"
    echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
}

# Function to print success
print_success() {
    echo -e "${GREEN}✓${NC} $1"
}

# Function to print error
print_error() {
    echo -e "${RED}✗${NC} $1"
}

# Function to print warning
print_warning() {
    echo -e "${YELLOW}⚠${NC} $1"
}

# Check 1: TypeScript Type Checking
print_header "1. TypeScript Type Checking"
if bun run typecheck 2>&1; then
    print_success "Type checking passed"
else
    print_error "Type checking failed"
    FAILED=1
fi

# Check 2: Linting
print_header "2. Linting with Biome"
if bun run lint 2>&1; then
    print_success "Linting passed"
else
    print_error "Linting failed"
    print_warning "Run 'bun run lint:fix' to auto-fix issues"
    FAILED=1
fi

# Check 3: Backend Build
print_header "3. Backend Build Verification"
if bun build src/app/enhanced-app.ts --outdir=dist --target=bun 2>&1 | grep -q "error"; then
    print_error "Backend build failed"
    FAILED=1
else
    print_success "Backend build passed"
fi

# Check 4: Frontend Build (if web directory exists and has package.json)
if [ -f "web/package.json" ]; then
    print_header "4. Frontend Build Verification"
    cd web
    if npm run build 2>&1 | grep -q "error"; then
        print_error "Frontend build failed"
        FAILED=1
    else
        print_success "Frontend build passed"
    fi
    cd ..
fi

# Summary
echo ""
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
if [ $FAILED -eq 0 ]; then
    echo -e "${GREEN}✓ All checks passed!${NC}"
    echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
    exit 0
else
    echo -e "${RED}✗ Some checks failed${NC}"
    echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
    echo ""
    echo "Please fix the errors above before committing."
    echo ""
    echo "Quick fixes:"
    echo "  bun run lint:fix    # Auto-fix linting issues"
    echo "  bun run format      # Format code"
    echo "  bun run typecheck   # Check types again"
    echo ""
    exit 1
fi

#!/bin/bash
#
# Install git hooks
# Run this script after cloning the repository
#

set -e

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
HOOKS_DIR="$REPO_ROOT/.git/hooks"

echo "🔧 Installing git hooks..."

# Create hooks directory if it doesn't exist
mkdir -p "$HOOKS_DIR"

# Install pre-commit hook
if [ -f "$REPO_ROOT/scripts/pre-commit-check.sh" ]; then
    cat > "$HOOKS_DIR/pre-commit" << 'EOF'
#!/bin/bash
#
# Git pre-commit hook
# Automatically runs verification checks before each commit
#

# Get the directory where this script is located
HOOK_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$HOOK_DIR/../.." && pwd)"

# Run the pre-commit check script
"$REPO_ROOT/scripts/pre-commit-check.sh"

# Exit with the same status as the check script
exit $?
EOF
    chmod +x "$HOOKS_DIR/pre-commit"
    echo "✓ pre-commit hook installed"
else
    echo "✗ pre-commit-check.sh not found"
    exit 1
fi

# Install post-merge hook (for updating dependencies after pull)
cat > "$HOOKS_DIR/post-merge" << 'EOF'
#!/bin/bash
#
# Post-merge hook
# Runs after git pull or merge
#

echo "🔄 Running post-merge checks..."

# Check if package.json changed
if git diff-tree -r --name-only --no-commit-id ORIG_HEAD HEAD | grep -q "package.json"; then
    echo "📦 package.json changed, running bun install..."
    bun install
fi

# Check if web/package.json changed
if git diff-tree -r --name-only --no-commit-id ORIG_HEAD HEAD | grep -q "web/package.json"; then
    echo "📦 web/package.json changed, running npm install in web..."
    cd web && npm install && cd ..
fi

echo "✓ Post-merge checks complete"
EOF
chmod +x "$HOOKS_DIR/post-merge"
echo "✓ post-merge hook installed"

echo ""
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo "  Git hooks installed successfully!"
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo ""
echo "The following checks will run before each commit:"
echo "  1. TypeScript type checking"
echo "  2. Linting with Biome"
echo "  3. Backend build verification"
echo "  4. Frontend build verification"
echo ""
echo "To bypass hooks temporarily (not recommended):"
echo "  git commit --no-verify"
echo ""

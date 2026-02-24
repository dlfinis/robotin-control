# Agent Development Guide

This document contains guidelines and workflows for AI agents working on the RoboRAG project.

## Development Workflow

### 1. Before Making Changes

Always start by understanding the current state:
```bash
# Check current git status
git status

# Review recent changes
git log --oneline -5
```

### 2. Making Code Changes

When modifying code, follow this sequence:

```bash
# 1. Make your changes
# Edit files using StrReplaceFile, WriteFile, etc.

# 2. Run type checking
bun run typecheck

# 3. Run linting
bun run lint

# 4. Fix any linting issues
bun run lint:fix

# 5. Verify build
bun build src/app/enhanced-app.ts --outdir=dist --target=bun

# 6. Test functionality
# Start server and test endpoints
```

### 3. Pre-Commit Verification

**IMPORTANT**: All commits must pass the pre-commit checks.

The pre-commit hook automatically runs:
1. TypeScript type checking (`bun run typecheck`)
2. Linting with Biome (`bun run lint`)
3. Backend build verification
4. Frontend build verification (if applicable)

To run checks manually:
```bash
bun run check
# or
./scripts/pre-commit-check.sh
```

To bypass hooks in emergencies (not recommended):
```bash
git commit --no-verify
```

### 4. Git Hooks Installation

After cloning the repository, install git hooks:

```bash
bun run install-hooks
# or
./scripts/install-hooks.sh
```

This installs:
- **pre-commit**: Runs verification checks before each commit
- **post-merge**: Handles dependency updates after git pull

### 5. Code Style Guidelines

#### TypeScript
- Use strict TypeScript settings
- Explicit return types on public functions
- Avoid `any` - use `unknown` with type guards

#### Imports
- Use `@/` alias for project imports
- Group imports: external → internal → types

#### Error Handling
- Always handle Promise rejections
- Use structured logging with the logger utility
- Provide meaningful error messages

### 6. Testing Changes

Before committing, always:

1. **Type Check**: `bun run typecheck`
2. **Lint**: `bun run lint`
3. **Build**: `bun run build` (or manual bun build)
4. **Test**: Start server and verify functionality
5. **Verify**: Check logs for errors

### 7. Project Structure

```
src/
├── app/                    # Application entry points
│   ├── enhanced-app.ts     # Main backend server
│   └── simple-app.ts       # Simplified version
├── core/                   # Core business logic
│   ├── embeddings/         # Vector embeddings
│   ├── llm/               # LLM providers
│   ├── repositories/      # Data access layer
│   ├── settings/          # Configuration
│   ├── storage/           # Storage services
│   └── utils/             # Utilities
├── models/                # Type definitions
└── config/                # Configuration

web/                      # Frontend (Vue.js)
├── src/
│   ├── components/        # Vue components
│   ├── stores/           # Pinia stores
│   ├── views/            # Page views
│   └── services/         # API services
```

### 8. Database Migrations

When modifying database schema:

1. Create migration SQL in `/migrations/`
2. Run migration manually: `sqlite3 data/robotin.db < migrations/XXX.sql`
3. Update `MetadataStore` initialization if needed
4. Document changes in commit message

### 9. Common Issues

#### Build Errors
```bash
# Clear dist and rebuild
rm -rf dist/
bun build src/app/enhanced-app.ts --outdir=dist --target=bun
```

#### Lint Errors
```bash
# Auto-fix most issues
bun run lint:fix

# Format code
bun run format
```

#### Type Errors
```bash
# Check types
bun run typecheck

# Watch mode for development
bun run dev:watch
```

### 10. Commit Messages

Follow conventional commits:

```
feat: add new feature
fix: correct bug
refactor: restructure code
docs: update documentation
test: add tests
chore: maintenance tasks
```

Example:
```
feat: add personality selector to chat interface

- Add PersonalitySelector component
- Integrate with settings store
- Update Query.vue with selector button
```

## Quick Reference

| Task | Command |
|------|---------|
| Start dev server | `bun run dev` |
| Type check | `bun run typecheck` |
| Lint | `bun run lint` |
| Lint fix | `bun run lint:fix` |
| Format | `bun run format` |
| Run checks | `bun run check` |
| Install hooks | `bun run install-hooks` |
| Build frontend | `bun run build` |
| Run tests | `bun test` |

## Emergency Contacts

If the pre-commit hook is blocking and you're certain the code is correct:

```bash
# Skip verification (use sparingly!)
git commit --no-verify -m "your message"
```

But prefer fixing the underlying issue instead.

# Contributing Guide

## Code of Conduct

Be respectful, professional, and constructive in all discussions, reviews, and issue threads. Keep feedback focused on the work, avoid personal attacks, and help create a welcoming environment for contributors of all backgrounds.

## How to Report a Bug

When reporting a bug, include a short description of the issue, the steps to reproduce it, the expected result, and the actual result. If possible, add screenshots, console errors, browser details, and any relevant files or code snippets that help explain the problem.

## Local Development Setup

1. Install Node.js (v20+) and pnpm (v10+).
2. From the `Frontend` folder, install dependencies with `pnpm install`.
3. Start the development server with `pnpm dev`.
4. Run `pnpm build` before submitting changes to confirm the project compiles.
5. Run `pnpm lint` to check code quality before opening a pull request.

## Branching Strategy & Git Workflow

This project is built collaboratively by a team. We maintain a streamlined branch structure without a `dev` branch:

### 1. Branch Hierarchy
- **`main`**: Production-ready branch. Code here reflects the live production environment. Direct commits are forbidden. Only accepts release PRs from `staging`.
- **`staging`**: Staging / pre-production integration branch (*nhánh tích hợp tiền sản xuất*). All team members integrate their feature branches here for joint testing and QA. Direct commits are forbidden.
- **`features/<task-id>`**: Working branches created from `staging` to implement a specific task (e.g., `features/TASK-102`). For bug fixes, use `fixes/<task-id>` (e.g., `fixes/TASK-118`).

### 2. Workflow Steps
1. **Sync with staging**: Always start by pulling the latest code from `staging`:
   ```bash
   git checkout staging
   git pull origin staging
   ```
2. **Create your feature branch**:
   ```bash
   git checkout -b features/<task-id>
   # Example: git checkout -b features/TASK-102
   ```
3. **Commit your work**: Follow the commit convention using `<scope>` (see below).
4. **Push and create a PR**: Push your branch and open a Pull Request targeting the **`staging`** branch.
5. **Promotion to production**: Once changes are validated together on `staging`, a release PR merges `staging` into `main`.

---

## Commit Format (Scope-Based)

Commits must use **`<scope>`** (not task-id). Scopes describe the module, component, or area being modified:

`<type>(<scope>): <short summary>`

### Allowed Types:
- `feat`: A new feature
- `fix`: A bug fix
- `refactor`: Code change that neither fixes a bug nor adds a feature
- `style`: Changes that do not affect code logic (formatting, white-space)
- `perf`: Code change that improves performance
- `chore`: Maintenance tasks, dependencies, tooling configuration
- `docs`: Documentation updates only
- `test`: Adding or updating test cases

### Common Scopes:
- `router`, `layout`, `auth`, `api`, `ui`, `deps`, `config`, etc.

### Examples:
- `feat(router): configure default application routes`
- `fix(layout): correct sidebar padding on mobile screens`
- `chore(deps): update tailwindcss and vite configuration`

Keep individual commits small, focused, and descriptive.

---

## Pull Request (PR) Convention (Task-ID Based)

Unlike commits, **Pull Request titles require the `<TASK-ID>`** to link work directly to project tracking boards.

### 1. PR Title Format
Follow this format for all PR titles:

`<type>(<TASK-ID>): <short description in imperative mood>`

**Examples:**
- `feat(TASK-102): add user profile settings page`
- `fix(TASK-118): resolve router redirect loop on 404`
- `chore(TASK-125): update nginx template and pnpm lockfile`

### 2. PR Target Branch Rule
- **Feature / Fix PRs** must always target **`staging`**.
- Only final release PRs target **`main`** from **`staging`**.

### 3. PR Description Template
Every PR must include a clear summary using this structure:

```markdown
### Description
Briefly explain the motivation, context, and what changed.

### Related Task / Issue
Closes #<issue_number> or links to TASK-<id>.

### Type of Change
- [ ] Bug fix
- [ ] New feature
- [ ] Refactoring / Chore
- [ ] Documentation update

### How Has This Been Tested?
Steps or scenarios to verify the changes manually:
1. Go to route `/...`
2. Click on `...`
3. Verify that `...`

### Checklist
- [ ] My code follows the code style and conventions of this project.
- [ ] I have run `pnpm lint` and resolved all warnings/errors.
- [ ] I have run `pnpm build` and verified the build succeeds without issues.
- [ ] I have verified the changes in the browser.
```

### 4. PR Guidelines & Review Policy
- **Target `staging`**: Double check the base branch of the PR is set to `staging`.
- **Atomic PRs**: Keep pull requests focused on a single responsibility (*tính nguyên tử - một PR chỉ nên giải quyết một mục tiêu duy nhất*).
- **Pre-flight Checks**: Ensure both `pnpm lint` and `pnpm build` pass locally prior to submitting the PR.
- **Review & Approval**: Every PR requires at least one peer review approval before merging into `staging`.
- **Merge Strategy**: Use **Squash and Merge** (or **Rebase and Merge**) to keep the git history clean and linear.

---

## Code Style and Testing Requirements

- Follow the existing TypeScript and React patterns in the project.
- Use clear, descriptive names, keep components small, and place reusable code in the appropriate directory.
- Format code consistently before committing, and make sure linting passes with `pnpm lint`.
- For any UI or behavior change, verify the app with `pnpm build` and test the affected flow manually in the browser.
- If you add automated tests in the future, include them with the change and keep them passing before merging.

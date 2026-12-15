# Project root is discovered, with an explicit override

A project canvas binds to a project root. Default discovery walks up from the agent working directory to the git root; if there is no git repository, the working directory is the project root. Builders may override the root (config or tool argument) when a monorepo package or nested app should own its own canvas. Each git worktree is a distinct working tree and therefore a distinct project.

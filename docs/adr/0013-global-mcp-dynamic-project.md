# One global MCP server; project binding is dynamic

Builders should register AGL Design once in the agent harness (e.g. Warp Settings → MCP), not copy config into every repo. Warp (and similar hosts) spawn a global stdio MCP from a fixed cwd (often the home directory), so the design harness cannot trust process cwd alone.

Project canvas selection is therefore dynamic: the agent calls `use_design_project` (or passes `cwd` / `projectRoot` on tools) with the absolute path of the working tree for that session. The MCP process may serve many projects over its lifetime; each project still gets an isolated project canvas and `.agl-design/` store.

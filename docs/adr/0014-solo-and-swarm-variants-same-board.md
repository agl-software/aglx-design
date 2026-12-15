# Solo multi-variant and multi-agent swarm share one board

Builders either want one agent to propose several directions, or several agents (sometimes different models) to propose independent directions. Both need the same judgment surface: a side-by-side board, not separate canvases or chat-only diffs.

AGL Design keeps one project canvas. Variants group by a shared `set`. Optional `author` and `model` label tiles. Optional `judgeSessionId` lets swarm children publish while the orchestrator awaits Pick/Approve. Fan-in is `await_design_set` then `await_judgment`. The runtime does not spawn agents; agent harnesses (e.g. Warp orchestration) do. The design harness only converges their artifacts onto one board.

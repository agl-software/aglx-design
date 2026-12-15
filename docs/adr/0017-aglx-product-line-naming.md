# AGLX product-line naming; design stands alone

AGL Design is renamed **AGLX Design** as one product in the AGLX line (alongside a software factory, an agent sandbox, and a scoping agent), published by AGL Software. Every user-facing and internal name follows one form so builders see a single identity:

- npm package `@aglx/design`; CLI and MCP server name `aglx-design`
- project store `.aglx-design/` (supersedes `.agl-design/` in ADR 0009 and 0013); an existing `.agl-design/` is moved in place on first open
- env vars `AGLX_DESIGN_*`; artifact helper `window.aglx` (`window.agl` kept as an alias for artifacts written earlier)
- repository `agl-software/aglx-design`

The store writes its own `.gitignore` (`*`) because it holds the server token and must stay out of version control in any repo, whatever that repo's ignore rules say.

AGLX Design stays fully useful without any other AGLX product. Integrations with the factory, sandbox, or scoping agent are optional bridges, in the same spirit as ADR 0003.

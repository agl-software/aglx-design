# Security

## Reporting a vulnerability

Please **do not open a public issue** for security problems. Report them privately through GitHub: **Security → Report a vulnerability** on [agl-software/aglx-design](https://github.com/agl-software/aglx-design/security/advisories/new).

You'll get an acknowledgement within a few days. AGLX Design is maintained by a small team, so fixes are best-effort, but security reports are prioritized over everything else.

## Supported versions

Only the latest `0.x` release receives fixes.

## Security model

AGLX Design runs a local HTTP server per project and renders HTML written by coding agents. The intended protections are:

- **Loopback only.** The canvas server binds to `127.0.0.1`; it is not reachable from other machines.
- **Token-gated API.** State, events, focus, and judgment endpoints require a per-project random token (stored in `.aglx-design/server.json`). The canvas URL carries it as `?token=…`.
- **Sandboxed artifacts.** Artifact HTML is served with a restrictive Content-Security-Policy: `sandbox` without same-origin access, `default-src 'none'`, inline styles and scripts only, and images limited to `data:`, `blob:`, and `https:`. Artifacts therefore can't call the API or make fetch/XHR requests. Form fields are renamed so browsers don't offer real credentials to mockups.
- **Artifact views are not token-gated.** `/artifact/<id>/view` is readable by anything on the local machine that knows the artifact's random id; don't put secrets in design artifacts.
- **Store stays out of git.** `.aglx-design/` writes its own `.gitignore` so the token and artifacts aren't committed by accident.

Things that are **out of scope** by design: other local processes running as your user (they can read the token file), and agents you have already allowed to run code on your machine.

Reports that break any of the protections above (e.g. an artifact reaching the API, the token, or the network; the server being reachable off-host) are exactly what we want to hear about.

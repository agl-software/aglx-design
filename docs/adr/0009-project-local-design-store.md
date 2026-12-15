# Design artifacts persist in the project under .agl-design/

Canvas state survives design-server restarts by writing to a project-local design store at `.agl-design/` in the project root. That keeps artifacts with the project they belong to, rather than only in memory or a machine-global cache. The store is gitignored by default; keeping a chosen artifact in version control is a later, deliberate act—not the default.

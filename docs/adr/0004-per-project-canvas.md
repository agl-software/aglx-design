# One project canvas per project, not a machine-wide singleton

Builders often run design work across several repositories at once. A single machine-wide canvas would mix unrelated projects’ artifacts and sessions in one UI and one process lifetime. AGL Design binds canvas, local design server, and artifact ownership to a project so each repo’s design work stays independent. Multiple agent harnesses (e.g. Warp and Claude Code) on the *same* project still share that project’s canvas; they do not get separate canvases per harness.

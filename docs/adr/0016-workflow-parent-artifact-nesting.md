# Deliverable steps nest under the picked variant via parentArtifactId

A deliverable (one thing being designed, such as a sign-up flow) often has several steps or states, and each step has its own variants. Later steps must be designed to match the variant picked in the step before, so the deliverable reads as one consistent design rather than unrelated screens.

An artifact may set `parentArtifactId` to the id of the variant it follows. Its `set` is then a step of that variant's deliverable rather than a new deliverable. The rail shows each deliverable's steps in order along the picked path (any depth); the board groups top-level sets only. Missing parents fall back to top-level placement so orphaned metadata never hides work.

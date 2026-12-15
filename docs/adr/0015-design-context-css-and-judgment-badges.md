# Design context CSS and persistent judgment badges

Disposable HTML artifacts cannot import a repo’s component graph, but builders still want on-brand previews and a board that remembers picks after the agent drains the judgment queue.

v0.2 adds an optional `.agl-design/context.css` file injected into every artifact iframe (tokens only—no runtime component mount). Judgments also stamp `lastJudgment` on the artifact metadata so the canvas can badge Pick/Reject/Note after queue drain. CLI `reset` clears design data without rotating the server token.

---
'@link-assistant/hive-mind-control-center': patch
---

Group auto-fix reports by the failure's own normalized error message instead of only by signature, so different errors no longer share one issue. Identical messages with different task context still share a report. Post-mortem placeholders such as `(none)` are ignored, and Codex authentication failures keep their actionable `codex login` message.

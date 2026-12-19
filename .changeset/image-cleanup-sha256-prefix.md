---
'@link-assistant/hive-mind-control-center': patch
---

Normalize `sha256:`-prefixed image IDs during local Hive Mind image cleanup, keep images referenced by running containers, and run stale-tag cleanup for plain as well as dind variants.

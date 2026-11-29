# Release pipeline

This document contains two diagrams and a local image.

```mermaid
flowchart LR
    A[Draft] --> B[Review]
    B --> C[Publish]
```

```mermaid
sequenceDiagram
    Author->>Reviewer: Request review
    Reviewer-->>Author: Approve
```

![Sample mark](assets/sample%20mark.svg)

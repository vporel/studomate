# PDF export

`drawing/` draws each program (grafcet, ladder) **directly from the schema** into an IR of
primitives (`DrawOp[]` → `Scene`, defined in `src/ui/lib/drawing/`), without mounting React Flow.
Two backends in `src/ui/lib/drawing/backends/`: `jspdf-backend.ts` (vector primitives via jsPDF,
used by `JsPdfExporter.drawSection`) and `svg-backend.ts` (`<svg>` string, for test snapshots).
`usePdfExport` assembles the scenes; `JsPdfExporter` adds a cover page and titles. Rendering is
vector-based and synchronous: no rasterization, no editor capture.

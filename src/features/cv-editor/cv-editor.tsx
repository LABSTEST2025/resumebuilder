/**
 * Provisional entry point owned by the `cv-editor` task. The shell only knows
 * this export; the feature replaces the implementation in its own folder.
 */
export function CvEditor() {
  return (
    <section
      aria-label="Éditeur du CV"
      className="min-w-0 flex-1 overflow-auto border-r border-line bg-paper p-4"
    >
      <p className="text-sm text-ink-muted">Éditeur du CV</p>
    </section>
  );
}

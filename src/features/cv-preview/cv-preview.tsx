/**
 * Provisional entry point owned by the `cv-preview-pdf` task. The shell only
 * knows this export; the feature replaces the implementation in its own folder.
 */
export function CvPreview() {
  return (
    <section aria-label="Aperçu A4" className="min-w-0 flex-1 overflow-auto bg-desk p-4">
      <p className="text-sm text-ink-muted">Aperçu A4</p>
    </section>
  );
}

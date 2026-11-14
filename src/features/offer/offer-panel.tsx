/**
 * Provisional entry point owned by the `offer-ui` task. The shell only knows
 * this export; the feature replaces the implementation in its own folder.
 */
export function OfferPanel() {
  return (
    <section aria-label="Offre" className="h-full overflow-auto bg-paper p-4">
      <p className="text-sm text-ink-muted">Offre</p>
    </section>
  );
}

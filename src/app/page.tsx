import { AssistantPanel } from "@/features/assistant";

export default function HomePage() {
  return (
    <div className="flex min-h-screen bg-desk">
      <main className="min-w-0 flex-1 overflow-auto p-8">
        <h1 className="text-3xl font-semibold">Atelier CV</h1>
        <p className="mt-2">Éditeur de CV, analyse d&apos;offre et assistant IA.</p>
      </main>
      <AssistantPanel />
    </div>
  );
}

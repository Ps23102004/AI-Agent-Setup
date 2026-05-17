import { Header } from "@/components/header";
import { Dashboard } from "@/components/dashboard";
import { loadConfig } from "@/lib/config";

// The config is read on the server and passed to the client tree as plain JSON.
export default function Page() {
  const config = loadConfig();

  return (
    <main className="min-h-screen pb-12">
      <Header config={config} />
      <Dashboard config={config} />
    </main>
  );
}

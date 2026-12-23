import { useState } from "react";
import { Download } from "lucide-react";

export function HtmlExport({
  workspace,
  id,
}: {
  workspace: string;
  id: string;
}) {
  const [error, setError] = useState("");
  const [busy, wait] = useState(false);
  async function download() {
    wait(true);
    setError("");
    try {
      const response = await fetch("/api/v1/exports/" + id, {
        headers: { "X-Workspace": workspace },
      });
      if (!response.ok)
        throw Error(
          "Export unavailable. Check the publication and your access.",
        );
      const link = document.createElement("a");
      link.href = URL.createObjectURL(await response.blob());
      link.download = "atlas-" + id + ".html";
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 5000);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      wait(false);
    }
  }
  return (
    <>
      <button onClick={download} disabled={busy}>
        <Download size={16} />
        Download HTML
      </button>
      {error && <span role="alert">{error}</span>}
    </>
  );
}

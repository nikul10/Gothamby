import { useState } from "react";
import { Modal } from "../panels";
import { header, survey, type Survey } from "./survey";
export function ImportSurvey({
  close,
  apply,
}: {
  close: () => void;
  apply: (s: Survey, offset: number) => void;
}) {
  const [error, fail] = useState("");
  const [busy, pending] = useState(false);
  return (
    <Modal title="Load survey layers" close={close}>
      <form
        className="fr-form"
        onSubmit={async (e) => {
          e.preventDefault();
          const data = new FormData(e.currentTarget);
          pending(true);
          fail("");
          try {
            const read = async (name: string) => {
              const file = data.get(name) as File;
              if (file.size > 2 * 1024 * 1024)
                throw Error("Select files up to 2 MiB each.");
              return file.text();
            };
            const scene = survey(await read("track"), await read("features"));
            apply(scene, Number(data.get("delay")));
          } catch (err) {
            fail(
              err instanceof SyntaxError
                ? "Invalid GeoJSON."
                : (err as Error).message,
            );
            pending(false);
          }
        }}
      >
        <p>
          Use fictional data. Files stay in this browser tab. Loading replaces
          both layers. The sample video is removed when importing a survey.
        </p>
        <label>
          Flight CSV
          <input type="file" name="track" accept=".csv" />
        </label>
        <code>{header}</code>
        <p>
          Start at 0 seconds and increase to at most 14,400. Use 2–20,000 rows,
          relative height −500 to 3,000 m and battery from 0 to 100.
        </p>
        <label>
          GeoJSON map
          <input type="file" name="features" accept=".json,.geojson" />
        </label>
        <p>
          Optional WGS84 points, lines or single-ring polygons. Include name and
          height_m for site labels and 3D buildings. Local grid only, within 30
          km.
        </p>
        <label>
          Video starts at flight second
          <input
            name="delay"
            type="number"
            min="-14400"
            max="14400"
            step=".01"
            defaultValue={0}
          />
        </label>
        <div className="row wrap">
          <a href="/example-flight.csv" download>
            Example CSV
          </a>
          <a href="/example-site.geojson" download>
            Example GeoJSON
          </a>
        </div>
        {error && <p role="alert">{error}</p>}
        <button className="agency-primary" disabled={busy}>
          Apply layers
        </button>
      </form>
    </Modal>
  );
}

// Regenerate the silent 30 second synthetic training flight using the same local geometry as the viewer.
import { chromium } from "@playwright/test";
import ts from "typescript";
import { readFileSync, existsSync } from "node:fs";
import { spawn } from "node:child_process";
import { once } from "node:events";
const browser = await chromium.launch({
  executablePath: existsSync("/usr/bin/chromium")
    ? "/usr/bin/chromium"
    : undefined,
});
try {
  const page = await browser.newPage();
  for (const name of ["survey", "render"]) {
    const script = ts
      .transpile(readFileSync("app/frontend/field/" + name + ".ts", "utf8"), {
        target: ts.ScriptTarget.ES2022,
        module: ts.ModuleKind.ESNext,
      })
      .replace(/^export /gm, "");
    await page.addScriptTag({ content: script });
  }
  const out = spawn(
    "ffmpeg",
    [
      "-v",
      "error",
      "-y",
      "-f",
      "image2pipe",
      "-framerate",
      "15",
      "-i",
      "pipe:0",
      "-an",
      "-c:v",
      "libx264",
      "-g",
      "8",
      "-crf",
      "23",
      "-pix_fmt",
      "yuv420p",
      "-movflags",
      "+faststart",
      "public/training-flight-v1.mp4",
    ],
    { stdio: ["pipe", "inherit", "inherit"] },
  );
  const done = once(out, "close");
  for (let i = 0; i < 450; i++) {
    const image = await page.evaluate((i) => {
      const t = i / 15,
        scene = campus(),
        fix = sample(scene.track, t);
      const canvas = document.createElement("canvas");
      canvas.width = 768;
      canvas.height = 432;
      const ctx = canvas.getContext("2d");
      const segment = t < 11 ? 0 : t < 21 ? 1 : 2;
      paint(
        ctx,
        768,
        432,
        scene,
        {
          ...initial,
          tilt: [27, 5, 36][segment],
          yaw: [-15, 74, 135][segment] + t * 0.5,
          zoom: [2.1, 2.6, 2.2][segment],
          cx: fix.x,
          cy: fix.y,
        },
        true,
      );
      if (t > 15 && t < 17) {
        ctx.fillStyle = "rgba(0,0,0,0.91)";
        ctx.fillRect(0, 0, 768, 432);
      }
      return canvas.toDataURL("image/jpeg", 0.91).split(",")[1];
    }, i);
    if (!out.stdin.write(Buffer.from(image, "base64")))
      await once(out.stdin, "drain");
  }
  out.stdin.end();
  if ((await done)[0] !== 0) throw Error("Video encode failed");
} finally {
  await browser.close();
}

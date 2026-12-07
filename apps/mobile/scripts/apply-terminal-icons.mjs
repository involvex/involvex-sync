import sharp from "sharp";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const outDir = path.resolve(__dirname, "../assets");
const desktopIcons = path.resolve(__dirname, "../../desktop/src-tauri/icons");
const genDir =
  "C:/Users/lukas/.grok/agent-host-daemon/projects/D-repos-involvex-involvex-sync/assets";

const srcMain = path.join(genDir, "invx-icon-main.jpg");
const srcFg = path.join(genDir, "invx-icon-foreground.jpg");
const srcMono = path.join(genDir, "invx-icon-mono.jpg");

async function writePng(input, dest, size = 1024) {
  await sharp(input).resize(size, size, { fit: "cover" }).png().toFile(dest);
  console.log("wrote", dest);
}

/**
 * Adaptive foreground: keep neon green strokes; flip near-white fill to
 * transparent so android-icon-background (#000) shows through on launchers.
 */
async function writeForeground(input, dest, size = 1024) {
  const { data, info } = await sharp(input)
    .resize(size, size, { fit: "cover" })
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  for (let i = 0; i < data.length; i += 4) {
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    const lum = (r + g + b) / 3;
    const nearWhite =
      lum > 180 && Math.abs(r - g) < 50 && Math.abs(g - b) < 50;
    const greenStroke = g > 120 && g > r * 1.15 && g > b * 1.15;
    if (nearWhite && !greenStroke) {
      data[i] = 0;
      data[i + 1] = 0;
      data[i + 2] = 0;
      data[i + 3] = 0;
    }
  }

  await sharp(data, {
    raw: { width: info.width, height: info.height, channels: 4 },
  })
    .png()
    .toFile(dest);
  console.log("wrote", dest);
}

/** Keep bright/green pixels as white; dark → transparent. */
async function writeMonochrome(input, dest) {
  const { data, info } = await sharp(input)
    .resize(1024, 1024, { fit: "cover" })
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  for (let i = 0; i < data.length; i += 4) {
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    const lum = (r + g + b) / 3;
    const greenStroke = g > 120 && g > r * 1.15 && g > b * 1.15;
    if (lum < 90 && !greenStroke) {
      data[i] = 0;
      data[i + 1] = 0;
      data[i + 2] = 0;
      data[i + 3] = 0;
    } else {
      data[i] = 255;
      data[i + 1] = 255;
      data[i + 2] = 255;
      data[i + 3] = 255;
    }
  }

  await sharp(data, {
    raw: { width: info.width, height: info.height, channels: 4 },
  })
    .png()
    .toFile(dest);
  console.log("wrote", dest);
}

async function writeBackground(dest) {
  const lines = [];
  for (let i = 0; i <= 32; i++) {
    const p = i * 32;
    lines.push(
      `<line x1="0" y1="${p}" x2="1024" y2="${p}" />`,
      `<line x1="${p}" y1="0" x2="${p}" y2="1024" />`,
    );
  }
  const svg =
    Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024">
  <rect width="1024" height="1024" fill="#000000"/>
  <g stroke="#00331a" stroke-width="1" fill="none">${lines.join("")}</g>
</svg>`);
  await sharp(svg).png().toFile(dest);
  console.log("wrote", dest);
}

await writePng(srcMain, path.join(outDir, "icon.png"));
await writePng(srcMain, path.join(outDir, "splash-icon.png"));
await writePng(srcMain, path.join(outDir, "favicon.png"), 48);
await writeForeground(srcFg, path.join(outDir, "android-icon-foreground.png"));
await writeBackground(path.join(outDir, "android-icon-background.png"));
await writeMonochrome(
  srcMono,
  path.join(outDir, "android-icon-monochrome.png"),
);

// Desktop Tauri icons from the same mark
await writePng(srcMain, path.join(desktopIcons, "icon.png"), 512);
await writePng(srcMain, path.join(desktopIcons, "32x32.png"), 32);
await writePng(srcMain, path.join(desktopIcons, "128x128.png"), 128);
await writePng(srcMain, path.join(desktopIcons, "128x128@2x.png"), 256);
await writePng(srcMain, path.join(desktopIcons, "Square30x30Logo.png"), 30);
await writePng(srcMain, path.join(desktopIcons, "Square44x44Logo.png"), 44);
await writePng(srcMain, path.join(desktopIcons, "Square71x71Logo.png"), 71);
await writePng(srcMain, path.join(desktopIcons, "Square89x89Logo.png"), 89);
await writePng(srcMain, path.join(desktopIcons, "Square107x107Logo.png"), 107);
await writePng(srcMain, path.join(desktopIcons, "Square142x142Logo.png"), 142);
await writePng(srcMain, path.join(desktopIcons, "Square150x150Logo.png"), 150);
await writePng(srcMain, path.join(desktopIcons, "Square284x284Logo.png"), 284);
await writePng(srcMain, path.join(desktopIcons, "Square310x310Logo.png"), 310);
await writePng(srcMain, path.join(desktopIcons, "StoreLogo.png"), 50);

console.log("done");

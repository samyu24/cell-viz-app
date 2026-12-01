import { Jimp } from 'jimp';

async function run() {
  try {
    const img = new Jimp({ width: 10, height: 10, color: 0xFF0000FF });
    console.log("Jimp constructor success.");
    console.log("Width:", img.bitmap?.width);
    console.log("Height:", img.bitmap?.height);
    console.log("Data exists:", !!img.bitmap?.data);
  } catch (e: any) {
    console.error("Failed:", e.message);
  }
}
run();

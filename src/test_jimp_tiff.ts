import { Jimp } from 'jimp';

async function run() {
  try {
    const url = 'https://filesamples.com/samples/image/tiff/sample_640%C3%97426.tiff';
    console.log("Fetching sample TIFF image...");
    const res = await fetch(url);
    const arrayBuffer = await res.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);
    
    console.log("Decoding TIFF image with Jimp.read...");
    const img = await Jimp.read(buffer);
    console.log("Success! TIFF dimensions:", img.bitmap.width, "x", img.bitmap.height);
  } catch (e: any) {
    console.error("Failed decoding TIFF:", e.message || e);
  }
}
run();

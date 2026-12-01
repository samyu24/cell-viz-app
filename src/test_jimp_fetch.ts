import { Jimp } from 'jimp';

async function run() {
  try {
    const url = 'https://images.unsplash.com/photo-1579154204601-01588f351e67?auto=format&fit=crop&w=800&q=80';
    console.log("Fetching image from Unsplash...");
    const res = await fetch(url);
    const arrayBuffer = await res.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);
    
    console.log("Decoding image with Jimp.read...");
    const img = await Jimp.read(buffer);
    console.log("Success! Image dimensions:", img.bitmap.width, "x", img.bitmap.height);
    console.log("img.bitmap.data type:", typeof img.bitmap.data, "length:", img.bitmap.data?.length);
  } catch (e: any) {
    console.error("Failed:", e.message);
  }
}
run();

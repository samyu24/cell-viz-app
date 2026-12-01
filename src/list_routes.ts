import fs from 'fs';

const content = fs.readFileSync('server.ts', 'utf8');
content.split('\n').forEach((line, i) => {
  if (line.includes('app.post(') || line.includes('app.get(') || line.includes('app.use(')) {
    console.log(`${i + 1}: ${line.trim()}`);
  }
});

// Generate display-sized derivatives; keep the reference originals intact.
const fs = require('node:fs/promises');
const path = require('node:path');
const sharp = require('sharp');
const root = path.resolve(__dirname, '../public/thu-demo/maison');
(async () => {
  await fs.mkdir(path.join(root, 'optimized'), {recursive: true});
  let js = await fs.readFile(path.join(root, 'maison-reference.js'), 'utf8');
  let css = await fs.readFile(path.join(root, 'maison-reference.css'), 'utf8');
  let before = 0, after = 0, count = 0;
  for (const name of await fs.readdir(path.join(root, 'media'))) {
    if (!/\.(png|jpe?g|webp)$/i.test(name)) continue;
    const source = path.join(root, 'media', name);
    const metadata = await sharp(source).metadata();
    const dimension = metadata.hasAlpha ? 1024 : 1536;
    const outputName = name + '.webp';
    const output = path.join(root, 'optimized', outputName);
    await sharp(source).rotate().resize({width:dimension,height:dimension,fit:'inside',withoutEnlargement:true}).webp({quality:82,alphaQuality:90,effort:4}).toFile(output);
    const oldPath = './media/' + name;
    const newPath = './optimized/' + outputName;
    js = js.replaceAll(oldPath, newPath);
    css = css.replaceAll(oldPath, newPath);
    before += (await fs.stat(source)).size;
    after += (await fs.stat(output)).size;
    count++;
  }
  await fs.writeFile(path.join(root, 'maison-reference.js'), js);
  await fs.writeFile(path.join(root, 'maison-reference.css'), css);
  console.log(JSON.stringify({images:count,originalBytes:before,optimizedBytes:after,savingPercent:Math.round((1-after/before)*100)}));
})().catch(error => {console.error(error);process.exitCode=1;});

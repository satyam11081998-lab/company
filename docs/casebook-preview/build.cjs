// Run from any directory after installing the frontend dependencies.
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
const React = require('react');
const dom = require('react-dom/server');
const lucide = require('lucide-react');

const root = path.resolve(__dirname, '../..');
const local = file => path.join(__dirname, file);
const read = file => fs.readFileSync(local(file), 'utf8');
const out = local('dist/index.html');
const photos = {
  'indigo.jpg': 'https://images.livemint.com/img/2022/05/04/1600x900/IndiGo_1651664933473_1651664933667.jpg',
  'station.jpg': 'https://st2.indiarailinfo.com/kjfdsuiemjvcya4/0/6/5/9/5026659/0/76b9d72eec2e4552816c554f7e14766e131251.jpg'
};

function asset(file, localPhotos) {
  if (Object.hasOwn(photos, file) && !localPhotos) return photos[file];
  const ext = path.extname(file);
  const type = { '.jpg':'image/jpeg', '.png':'image/png', '.ttf':'font/ttf', '.woff2':'font/woff2' }[ext];
  if (!type) throw Error('Unknown file type for ' + file);
  const folder = {
    '.jpg': localPhotos,
    '.png': __dirname,
    '.ttf': path.join(root, 'public/fonts'),
    '.woff2': path.join(root, 'components/home/fonts')
  }[ext];
  return 'data:' + type + ';base64,' + fs.readFileSync(path.join(folder,file)).toString('base64');
}

// Use the app's primer list instead of maintaining a second list. The input is a
// versioned TypeScript data file. Only read literal titles and slugs from it.
function primers() {
  const tree = read('../../lib/casebook/tree.ts');
  const slots = /title:\s*'([^']+)',\s*kind:\s*'page',\s*slug:\s*'(industry-primers\/[-a-z0-9]+)'/g;
  const pages = Array.from(tree.matchAll(slots), ([, title, slug]) => {
    const name = title.replace(/^\d+\s*[·•]\s*/, '').replaceAll('&','&amp;')
      .replaceAll('"','&quot;').replaceAll('<','&lt;');
    return ['/learn/casebook/' + slug, null, name];
  });
  if (!pages.length || pages.length !== (tree.match(/slug:\s*'industry-primers\//g) || []).length) {
    throw Error('Check the primer list against the current casebook tree');
  }
  return pages;
}

function renderIcons(source) {
  const names = new Set();
  for (const [, name] of source.matchAll(/(?:data-icon=|icon\()['"](\w+)['"]/g)) names.add(name);
  for (const [, name] of source.matchAll(/\[(?:["']\/[^"']+["']|null),\s*["'](\w+)["'],\s*["']/g)) names.add(name);
  for (const name of ['Play','Pause','Sun','Moon','PanelLeftOpen','PanelLeftClose']) names.add(name);
  return Object.fromEntries([...names].map(name => {
    if (!lucide[name]) throw Error('Unknown icon ' + name);
    const icon = React.createElement(lucide[name], {size:20, strokeWidth:1.7, 'aria-hidden':true});
    return [name, dom.renderToStaticMarkup(icon)];
  }));
}

// Keep the preview in sync with the app's canvas drawing without mounting React.
function irisDrawing() {
  const code = read('../../components/iris/iris-mark.tsx');
  const start = code.indexOf('const TAU');
  const end = code.indexOf('export default');
  if (start < 0 || end <= start) throw Error('Check the Iris drawing in iris-mark.tsx');
  return ts.transpileModule(code.slice(start,end), {compilerOptions:{target:ts.ScriptTarget.ES2020}}).outputText;
}

function build(localPhotos) {
  const html = read('template.html');
  const styles = ['dashboard','progress','constellation','daily'].map(n => read(n + '.css')).join('\n');
  const ui = ['dashboard','navigation','daily','progress','constellation','start'].map(n => read(n + '.js')).join('\n');
  const data = { previewIcons:renderIcons(html + ui), industryPrimers:primers() };
  const program = 'const {previewIcons, industryPrimers} = ' + JSON.stringify(data).replaceAll('<','\\u003c') +
    ';\n' + irisDrawing() + '\n' + ui;
  new vm.Script(program, {filename:'casebook.js'});
  const page = html.replace('/*theme*/', () => styles).replace('/*program*/', () => program)
    .replace(/asset:([-\w.]+)/g, (_,file) => asset(file,localPhotos));
  fs.mkdirSync(path.dirname(out), {recursive:true});
  fs.writeFileSync(out,page);
  return page;
}
module.exports = { build, out, primers };
if (require.main === module) {
  build(process.env.CASEBOOK_PHOTO_DIR);
  console.log('Built ' + out);
}

// Check route coverage and source coordinates against the current TypeScript.
const fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict'), ts = require('typescript');
let count=0, coordinates=0;
function scan(dir) {
  for (const entry of fs.readdirSync(dir,{withFileTypes:true})) {
    const file=path.posix.join(dir,entry.name);
    if (entry.isDirectory()) {scan(file);continue;}
    if (entry.name!=='route.ts' || file==='app/api/incidents/route.ts') continue;
    const source=fs.readFileSync(file,'utf8');
    const tree=ts.createSourceFile(file,source,ts.ScriptTarget.Latest,true);
    assert.doesNotMatch(source,/export (?:async )?function (?:GET|PATCH|POST|PUT|DELETE|OPTIONS|HEAD)\b/,file);
    const matches=[...source.matchAll(/export const (GET|POST|PATCH|DELETE|PUT|HEAD|OPTIONS) = withIncident\('([^']+)', '([^']+)'/g)];
    assert.ok(matches.length,file);
    for(const [,method,route,verb] of matches) {
      assert.equal(method,verb,file);
      assert.equal('app'+route+'/route.ts',file);
      count++;
    }
    function visit(node) {
      if(ts.isCallExpression(node) && node.expression.getText(tree)==='atFailure'){
        assert.equal(Number(node.arguments[1].getText(tree)),tree.getLineAndCharacterOfPosition(node.getStart()).line+1,file);
        coordinates++;
      }
      ts.forEachChild(node,visit);
    }
    visit(tree);
  }
}
scan('app/api');
console.log('Verified '+count+' API handlers and '+coordinates+' source locations. Incident intake excluded to prevent recursion.');

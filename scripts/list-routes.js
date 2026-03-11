const fs = require('fs');
const path = require('path');
const { glob } = require('glob');

const srcPath = path.join(__dirname, '../src');

async function findControllers() {
    const controllerFiles = await glob(path.join(srcPath, '**/*.controller.ts').replace(/\\/g, '/'));
    return controllerFiles;
}

function extractRoutes(filePath) {
    const content = fs.readFileSync(filePath, 'utf-8');
    const controllerRegex = /@Controller\((?:'([^']*)'|"([^"]*)"|)\)/;
    const methodRegex = /@(Get|Post|Put|Patch|Delete)\((?:'([^']*)'|"([^"]*)"|)\)/g;

    const controllerMatch = content.match(controllerRegex);
    const controllerPath = controllerMatch ? (controllerMatch[1] || controllerMatch[2] || '') : '';

    const routes = [];
    let match;
    while ((match = methodRegex.exec(content)) !== null) {
        const method = match[1].toUpperCase();
        const routePath = match[2] || match[3] || '';
        const fullPath = ('/api/' + controllerPath + '/' + routePath).replace(/\/+/g, '/').replace(/\/$/, '');
        routes.push({ method, path: fullPath || '/api', file: path.basename(filePath) });
    }
    return routes;
}

async function main() {
    const controllerFiles = await findControllers();
    let allRoutes = [];
    for (const file of controllerFiles) {
        const routes = extractRoutes(file);
        allRoutes = allRoutes.concat(routes);
    }
    // Filter out duplicates
    const uniqueRoutes = allRoutes.filter((v, i, a) => a.findIndex(t => (t.path === v.path && t.method === v.method)) === i);
    console.log(JSON.stringify(uniqueRoutes, null, 2));
}

main().catch(console.error); 
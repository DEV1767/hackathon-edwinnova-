import app from '../app.js';

function collectRoutes(stack, prefix = '') {
  const routes = [];

  for (const layer of stack ?? []) {
    if (layer.route) {
      const methods = Object.keys(layer.route.methods)
        .map((method) => method.toUpperCase())
        .join(',');
      const path = layer.route.path;
      routes.push(`${prefix}${path} [${methods}]`);
      continue;
    }

    if (layer.name === 'router' && layer.handle?.stack) {
      routes.push(...collectRoutes(layer.handle.stack, prefix));
    }
  }

  return routes;
}

const stack = app.router?.stack ?? app._router?.stack ?? [];
const routes = collectRoutes(stack).sort();

console.log(routes.join('\n'));

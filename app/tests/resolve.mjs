// Lets `node --test` load app modules that import through the `@/` path alias.
import { registerHooks } from 'node:module';
import { pathToFileURL } from 'node:url';

const src = pathToFileURL(new URL('../src/', import.meta.url).pathname).href;
registerHooks({
  resolve(specifier, context, next) {
    if (specifier.startsWith('@/')) return next(src + specifier.slice(2) + '.ts', context);
    // App code imports siblings without an extension (Metro resolves them); Node needs `.ts`.
    if (specifier.startsWith('.') && !/\.\w+$/.test(specifier) && context.parentURL?.startsWith(src)) {
      return next(specifier + '.ts', context);
    }
    return next(specifier, context);
  },
});

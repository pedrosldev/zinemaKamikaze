// @ts-check
import { defineConfig, envField } from 'astro/config';
import cloudflare from '@astrojs/cloudflare';
import node from '@astrojs/node';

// Producción: Cloudflare Workers. Desarrollo: Node, para poder hablar con el
// MySQL local (XAMPP). El adaptador de Cloudflare en `astro dev` levanta
// workerd, que no tiene acceso al MySQL por TCP.
const isDev = process.env.NODE_ENV === 'development';

export default defineConfig({
  output: "server",
  adapter: isDev
    ? node({ mode: 'standalone' })
    : cloudflare({
      imageService: 'passthrough',
      prerenderEnvironment: 'node',
    }),
  env: {
    schema: {
      // Secreto de servidor: se resuelve en runtime y nunca se inlinea en el
      // bundle de producción. En desarrollo Astro lo carga desde .env.
      ADMIN_PASSWORD: envField.string({
        context: "server",
        access: "secret",
        optional: true,
      }),
    },
  },
  security: {
    // Bloquea envíos cross-site con content-types "simples" (CSRF).
    // Las APIs usan application/json, así que no se ven afectadas.
    checkOrigin: true,
  },
  server: {
    port: 4321,
  },
});

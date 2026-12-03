# Zinema Kamikaze

**Tú pulsas. El azar elige. Yo trago y escribo.**

[zinemakamikaze.com](https://zinemakamikaze.com)

![Portada de Zinema Kamikaze](docs/portada.jpg)

Zinema Kamikaze es una web de críticas de cine con una regla sencilla: no eliges la película. Cuando se abre la taquilla, la primera persona que pulsa se lleva el pase y el azar selecciona un título de un catálogo de más de 10.000 películas. Después viene la crítica, sin filtro y sin derecho a réplica.

## Cómo funciona

- **Taquilla abierta = un pase activo.** Abrir la taquilla crea el pase de la ronda y desactiva los anteriores.
- **Modo normal:** el primer clic consume el pase y registra la película al instante.
- **Triple elección:** la web ofrece tres títulos y la persona elige uno; el pase se consume al confirmar.
- **Catálogo:** el pase se guarda en la sesión del navegador y la persona busca la película por su cuenta.
- **Después de la selección:** la película queda pendiente de crítica y aparece en la portada hasta que se publica.

## Stack

- **Astro 7** en modo SSR.
- **TypeScript** en servidor y cliente.
- **MySQL** en local y **TiDB Cloud** en producción.
- **Cloudflare Workers + Pages** para el despliegue.
- **CSS y JavaScript sin framework** en la interfaz.
- **`node:test`** para las pruebas.

## Estructura

```text
src/pages        Rutas SSR y endpoints de API
src/components   Portada, taquilla, catálogo y panel de administración
src/scripts      Lógica de cliente (selector, comentarios, admin)
src/lib          Acceso a datos, autenticación, tickets y utilidades
migrations/      Migraciones SQL
tests/           Autenticación, tickets, rate limit y ciclo de tokens
public/          Assets estáticos
```

## Desarrollo local

Requisitos: **Node 22.23+**, **pnpm 12+** y un **MySQL** local (por ejemplo, XAMPP).

1. Instala las dependencias:

   ```bash
   pnpm install
   ```

2. Crea el archivo de entorno y ajusta las credenciales:

   ```bash
   cp .env.example .env
   ```

3. Crea la base de datos `zinemakamikaze` en MySQL y aplica las migraciones:

   ```bash
   pnpm migrate
   ```

4. Arranca el servidor de desarrollo:

   ```bash
   pnpm dev
   ```

5. Abre [http://localhost:4321](http://localhost:4321).

`pnpm dev` usa el adaptador de Node para poder hablar con el MySQL local. `pnpm build` usa el adaptador de Cloudflare, que es el que se despliega.

## Variables de entorno

| Variable | Uso |
|---|---|
| `DB_HOST`, `DB_USER`, `DB_PASSWORD`, `DB_NAME`, `DB_PORT` | Conexión al MySQL local |
| `TIDB_DATABASE_URL` | Conexión a TiDB Cloud en producción; si existe, tiene prioridad |
| `ADMIN_PASSWORD` | Firma la sesión de administración y los tickets de selección |
| `DATABASE_URL`, `DB_SSL` | Migraciones contra TiDB |
| `TEST_DATABASE_URL` | Solo para `pnpm test:db`; debe ser distinta de la base de producción |

`ADMIN_PASSWORD` es un secreto de servidor: no se inlinea en el bundle. Rotarlo invalida las sesiones y los tickets abiertos.

## Scripts

| Comando | Qué hace |
|---|---|
| `pnpm dev` | Desarrollo con el adaptador de Node |
| `pnpm build` | Build de producción con el adaptador de Cloudflare |
| `pnpm preview` | Previsualiza el build |
| `pnpm migrate` | Aplica las migraciones en local |
| `pnpm migrate:prod` | Aplica las migraciones en producción |
| `pnpm test` | Tests que no necesitan base de datos |
| `pnpm test:db` | Tests contra un MySQL real |
| `pnpm smoke` | Smoke test de endpoints |
| `pnpm backup` | Backup de TiDB |

## Tests

```bash
pnpm test      # no toca la base de datos
pnpm test:db   # ciclo de vida de tokens contra MySQL
```

`pnpm test:db` exige `TEST_DATABASE_URL` o una base local configurada por `DB_*`. Si detecta que apunta a la misma base que producción, aborta: los tests desactivan los tokens activos.

## Despliegue

- Build: `pnpm build`. El resultado queda en `dist/`.
- Secretos en Cloudflare: `TIDB_DATABASE_URL` y `ADMIN_PASSWORD`.
- `post-build.js` elimina `.dev.vars`, los source maps y `wrangler.json` del artefacto.
- Antes de desplegar cambios de esquema, ejecuta `pnpm migrate:prod`.

El rate limiting de la aplicación es en memoria y por isolate: sirve como primera barrera, pero en producción conviene añadir una regla de rate limiting en Cloudflare (por IP y por ruta).

## Seguridad

- Sesión de administración firmada con HMAC; la cookie no contiene la contraseña.
- Tickets de selección firmados y con caducidad de 15 minutos.
- `register-review` solo acepta sesión de administración.
- Validación de tipos, longitudes y existencia de películas en los endpoints públicos.
- Rate limiting en login, selección y comentarios.
- Cabeceras de seguridad (HSTS, `X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy` y `Permissions-Policy`).

## Créditos

This product uses the TMDB API but is not endorsed or certified by TMDB.

## Licencia

El código de este proyecto se distribuye bajo la [licencia MIT](LICENSE).

Las fuentes incluidas en `public/fonts/` tienen sus propias licencias: Alfa Slab One es SIL Open Font License 1.1 (`OFL-alfa-slab-one.txt`) y Special Elite es Apache License 2.0 (`LICENSE-special-elite.txt`).

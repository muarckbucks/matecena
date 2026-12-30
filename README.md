# matecena · edición San Valentín

Web de compatibilidad para estudiantes de la facultad. React + Vite en GitHub Pages, con Supabase detrás.

## Desarrollo

```sh
npm ci
npm run backend     # backend de pruebas, sin Docker ni Supabase (usuario: jefa / password)
npm run dev:local   # en otra terminal
npm run test:db     # cálculo, validación y permisos
npm run test:e2e    # recorridos en el navegador (antes: npx playwright install chromium-headless-shell)
```

El backend de pruebas ejecuta las migraciones reales en un Postgres embebido e imita el login y `admin-users`.

## Puesta en marcha

1. Crea un proyecto en Supabase, en una región de la UE.
2. En **Authentication**, deja activado el registro con correo, **desactiva «Confirm email»** y pon 8 como longitud mínima de contraseña. Los correos son internos (`usuario@users.matecena.es`) y no se envía ninguno.
3. Sube la base de datos y la función:
   ```sh
   npx supabase login
   npx supabase link --project-ref TU-PROYECTO
   npx supabase db push --remote
   npx supabase functions deploy admin-users
   ```
4. En GitHub, **Settings → Secrets and variables → Actions → Variables**: `VITE_SUPABASE_URL` y `VITE_SUPABASE_KEY` (la clave pública, nunca la `service_role` ni la secreta).
5. En **Settings → Pages**: origen «GitHub Actions» y dominio `matecena.es`. Cada push a `main` pasa las pruebas y publica.
6. Regístrate en la web y hazte superadmin desde el editor SQL de Supabase:
   ```sql
   insert into public.roles (user_id, role)
   select id, 'superadmin' from auth.users where email = 'TU-USUARIO@users.matecena.es';
   ```

`keepalive.yml` consulta la base de datos cuatro veces al día para que Supabase no pause el proyecto gratuito. Aun así, compruébalo antes del evento y revisa los límites de registros por IP: en la wifi de la facultad mucha gente comparte la misma.

## Dónde está cada cosa

- `supabase/migrations/`: tablas, permisos, cálculo de compatibilidad (`private.pair_score`) y funciones que usa la web. El navegador no puede leer ninguna tabla.
- `src/i18n/`: textos en castellano y valenciano. Si falta uno en un idioma, no compila.
- `src/pages/`, `src/components/`: interfaz.

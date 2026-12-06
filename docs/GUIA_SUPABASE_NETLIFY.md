# Guía: poner la app en línea con Supabase y Netlify

Esta guía se hace **una sola vez**. Toma unos 30–40 minutos. Al final, tu mamá y tu hermano entran a la app desde el celular con su correo.

**Qué hace cada servicio:**
- **Supabase** es la base de datos y el sistema de usuarios. Ahí se guardan los pilotos, los cobros y los pagos.
- **Netlify** publica la página web, que se actualiza sola cada vez que cambia el código en GitHub.

---

## Parte 1 · Supabase

### 1.1 Crear el proyecto
1. Entra a <https://supabase.com/dashboard> y toca **New project**.
2. Llena los datos:
   - **Name:** `dr-racing`
   - **Database password:** genera una contraseña y guárdala en un lugar seguro. Casi no se usa, pero no se puede recuperar.
   - **Region:** la más cercana, por ejemplo *East US*.
3. Toca **Create new project** y espera unos 2 minutos a que se cree.

### 1.2 Crear las tablas (pegar el SQL)
1. En el menú izquierdo abre **SQL Editor** y toca **New query**.
2. Abre el archivo [`supabase/instalar.sql`](../supabase/instalar.sql) de este repositorio. Copia **todo** su contenido y pégalo en el editor.
3. Toca **Run**. Debe decir *Success. No rows returned*.
   - Si te sale un error que dice *already exists*, es que ya lo habías corrido antes. No lo repitas.
4. Para revisar que funcionó, abre **Table Editor**. Deben aparecer las tablas `pilots`, `accounts`, `charges`, `payments`, etc.
5. Revisa la tarea automática de mensualidades. Abre **Integrations → Cron** en el menú izquierdo (ya no está dentro de *Database*). Debe aparecer `generar-mensualidades`. También puedes revisarlo en el SQL Editor:
   ```sql
   select jobid, jobname, schedule, active from cron.job;
   ```
   Si no aparece, revisa que **pg_cron** esté activado en **Database → Extensions** y luego corre esto en el SQL Editor:
   ```sql
   select cron.schedule('generar-mensualidades', '5 12 * * *', 'select public.generate_monthly_charges()');
   ```
   `5 12 * * *` está en hora UTC y equivale a las 6:05 a.m. de Costa Rica, todos los días. Para ver si ya corrió:
   ```sql
   select status, return_message, start_time from cron.job_run_details order by start_time desc limit 5;
   ```

### 1.3 Dar acceso a los primeros administradores
Nadie puede entrar a la app sin invitación. Las dos primeras invitaciones se crean a mano. Después, tu mamá invita a los demás desde la app, en **Más → Usuarios y accesos**.

En **SQL Editor → New query**, pega esto con los correos reales y toca **Run**:

```sql
insert into public.invitations (email, full_name, role) values
  ('correo-de-mama@ejemplo.com',    'Nombre de tu mamá',    'admin'),
  ('correo-de-hermano@ejemplo.com', 'Nombre de tu hermano', 'admin');
```

### 1.4 Configurar el inicio de sesión por correo
1. Abre **Authentication → Sign In / Providers**. Revisa que **Email** esté activado. Las contraseñas no se usan: se entra con un enlace o un código que llega al correo.
2. Abre **Authentication → URL Configuration**:
   - **Site URL:** por ahora `http://localhost:5173`. Lo cambias en el paso 2.4, cuando tengas la dirección de Netlify.
   - **Redirect URLs:** agrega `http://localhost:5173/**` y, más adelante, `https://TU-SITIO.netlify.app/**`.
3. Abre **Authentication → Emails → Templates**. En las plantillas **Magic Link** y **Confirm signup**, reemplaza el contenido por esto:

   ```html
   <h2>Entrar a DR Racing</h2>
   <p>Su código para entrar es: <strong style="font-size:24px">{{ .Token }}</strong></p>
   <p>O toque este enlace: <a href="{{ .ConfirmationURL }}">Entrar a la app</a></p>
   ```

   **Por qué importa:** cuando la app está instalada en el celular, el enlace del correo se abre en el navegador y no dentro de la app. Con el código de 6 dígitos se entra directamente desde la app instalada.

### 1.5 Correo de la app
El servicio de correo que trae Supabase **solo envía a los miembros de tu equipo en Supabase**, y como máximo unos pocos correos por hora.

**Para empezar (no hay que configurar nada más):** agrega a tu mamá y a tu hermano como miembros en **Organization → Team → Invite**, con el rol **Read-only**. Cada uno acepta la invitación que le llega por correo. Como cada persona entra una sola vez por celular, este límite no molesta.

**Más adelante**, para dar acceso a socios, mecánicos o responsables de pilotos, hay que usar otro servicio de correo. Hay dos opciones, y cualquiera se configura solo en Supabase, sin tocar la app:

**Opción A · Gmail del equipo (gratis, sin dominio propio)**
1. Crea un Gmail solo para el equipo y activa la **verificación en 2 pasos**.
2. En <https://myaccount.google.com/apppasswords> crea una **contraseña de aplicación**.
3. En **Project Settings → Authentication → SMTP Settings** activa **Enable custom SMTP** con estos datos:
   - **Host:** `smtp.gmail.com`
   - **Port:** `465`
   - **User:** el Gmail del equipo
   - **Password:** la contraseña de aplicación
   - **Sender email:** el mismo Gmail
   - **Sender name:** `DR Racing Costa Rica`

**Opción B · Resend con dominio propio** (requiere comprar un dominio; Resend es gratis hasta 3.000 correos al mes)
1. Crea una cuenta en <https://resend.com> y verifica tu dominio en **Domains**. Tienes que copiar unos registros DNS donde compraste el dominio. No necesitas un buzón de correo en ese dominio.
2. En Resend crea una **API key** con permiso **Sending access**, no *Full access*.
3. En Supabase abre **Project Settings → Authentication → SMTP Settings** y activa **Enable custom SMTP** con estos datos:
   - **Host:** `smtp.resend.com`
   - **Port:** `465`
   - **User:** `resend`
   - **Password:** la API key de Resend
   - **Sender email:** por ejemplo `no-responder@tudominio.com`
   - **Sender name:** `DR Racing Costa Rica`

### 1.6 Copiar las llaves para la app
En **Project Settings → API** (o **API Keys**) copia dos datos:
- **Project URL**, que se ve como `https://abcdxyz.supabase.co`
- **anon public key**. En proyectos nuevos se llama **Publishable key** y empieza con `sb_publishable_`.

⚠️ **Nunca copies la llave `service_role` ni la `secret`.** Esas dan acceso total a la base de datos y no deben ir en la app.

---

## Parte 2 · Netlify

### 2.1 Conectar el repositorio
1. Entra a <https://app.netlify.com> → **Add new site → Import an existing project → GitHub**.
2. Autoriza a Netlify y elige el repositorio **DRracingCostaRica**.
3. En **Branch to deploy** elige la rama donde está el código. Por ahora el código está en `claude/nifty-cerf-x1txug`. Cuando lo pasemos a `main`, cambias esta opción a `main`.
4. Netlify lee la configuración del archivo `netlify.toml`: el comando es `npm run build` y la carpeta es `dist`. No cambies nada.

### 2.2 Variables de entorno
Antes de publicar, abre **Site configuration → Environment variables → Add a variable** y agrega estas dos:

| Key | Value |
|---|---|
| `VITE_SUPABASE_URL` | la Project URL del paso 1.6 |
| `VITE_SUPABASE_ANON_KEY` | la anon / publishable key del paso 1.6 |

### 2.3 Publicar
Toca **Deploy**. En 1–2 minutos te da una dirección como `https://nombre-raro.netlify.app`. Puedes cambiarla en **Site configuration → Change site name**, por ejemplo a `drracing-cr.netlify.app`.

### 2.4 Volver a Supabase con la dirección final
En **Authentication → URL Configuration** de Supabase:
- **Site URL:** `https://drracing-cr.netlify.app`
- **Redirect URLs:** agrega `https://drracing-cr.netlify.app/**`

---

## Parte 3 · Instalar la app en el celular
1. Abre la dirección de Netlify en el celular: **Safari** en iPhone o **Chrome** en Android.
2. Instálala:
   - **iPhone:** botón Compartir → **Agregar a pantalla de inicio**.
   - **Android:** menú ⋮ → **Instalar app** (o **Agregar a pantalla principal**).
3. Abre la app, escribe el correo y toca **Enviarme el enlace**. Luego escribe el código de 6 dígitos que llega al correo.

---

## Desarrollo local (opcional, para programar)
```bash
cp .env.example .env
```
Edita `.env` con las dos llaves del paso 1.6 y luego:
```bash
npm install
```
```bash
npm run dev
```
La app queda en <http://localhost:5173>.

## Cambios futuros en la base de datos
Cada etapa trae migraciones nuevas en `supabase/migrations/`. Para aplicarlas, pega en el SQL Editor **solo los archivos nuevos**, en orden. Más adelante se puede usar la CLI de Supabase con `supabase link` y `supabase db push`.

## Problemas comunes
| Problema | Solución |
|---|---|
| "Todavía no tiene acceso" | Falta la invitación de ese correo (paso 1.3, o **Más → Usuarios** en la app). Después de crearla, cierra sesión y vuelve a entrar. |
| "Todavía no tiene acceso" y el usuario se creó en **Authentication → Users** antes de correr `instalar.sql` | En el SQL Editor corre: `insert into public.profiles (id, email) select id, email from auth.users on conflict (id) do nothing; select public.apply_invitations(id) from public.profiles;` y revisa con `select email, role from public.profiles;` |
| No llega el correo | Revisa la carpeta de spam. Si es la primera vez, revisa el paso 1.5: el correo incluido en Supabase solo envía a miembros del equipo. |
| "Demasiados intentos" | Espera unos minutos. Supabase limita los correos por hora. |
| "Invalid path specified in request URL" | `VITE_SUPABASE_URL` tiene algo de más. Debe ser exactamente `https://TU-PROYECTO.supabase.co`, sin `/rest/v1` ni la dirección del panel. Corrígela y vuelve a publicar. |
| Las llaves están en Netlify pero la página no las toma | Al crear las variables, **no** marques "Contains secret values". Después de cualquier cambio de variables, publica de nuevo con **Deploys → Trigger deploy**. |
| La página dice "Falta configurar Supabase" | Faltan las variables de entorno en Netlify (paso 2.2). Agrégalas y vuelve a publicar con **Deploys → Trigger deploy**. |
| El enlace del correo abre la página de inicio de sesión | La dirección de la app no está en **Redirect URLs** (paso 2.4), o el enlace ya venció. Usa el código de 6 dígitos. |

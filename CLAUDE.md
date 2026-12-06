# CLAUDE.md

Contexto para trabajar en FrikiQuest. El funcionamiento general está en [README.md](README.md).

## Flujo de trabajo

- **Todo cambio de código sigue SDD y TDD.** Primero el test que falla en la rama base, después el arreglo hasta que pase. Los tests del backend están en `backend/test/` y se ejecutan con `npm test` dentro de `backend/`. El lint del backend es `npm run lint`.
- Cada cambio va en su rama, con una PR contra `main` y `Refs #N` o `Fixes #N` en el commit o la PR.
- Fusionar en `main` despliega en producción (Azure). Antes de fusionar hay que comprobar que el CI pasa y, si el cambio afecta al despliegue, comprobarlo después en producción.
- La protección de `main` exige que pase el check `build`, y no permite saltarla ni como administrador.

## Producción

- URL: `https://frikiquest-app.azurewebsites.net`
- Runtime: Node 22 LTS (`NODE|22-lts`) sobre una glibc antigua (bookworm, glibc 2.36). Las dependencias nativas deben compilar o funcionar ahí. CI y despliegue compilan dentro de `node:22-bookworm` para coincidir con ese runtime. Ver el incidente de `sqlite3` 6.0.1 en la PR #27 y su reversión en la #28: el CI pasó en Ubuntu y producción quedó caída con 503.
- Tras cambios de configuración en Azure, y a veces tras un despliegue, puede hacer falta reiniciar la app (`az webapp restart`), porque el despliegue no siempre reinicia el proceso. Si un endpoint nuevo devuelve 404 en producción tras desplegar, reiniciar suele ser la causa.
- `JWT_SECRET` en Azure tiene 64 caracteres. No lo muestres ni lo registres.
- CORS está desactivado en producción salvo que `CORS_ORIGIN` esté definido. La CSP está activa y permite Google Fonts, DiceBear y `data:` para avatares y eventos.

## Estado de las issues

Todas las issues de la revisión inicial están cerradas: #12 (rate limit detrás del proxy, PR #21), #13 (dependencias vulnerables, PR #30), #14 (CORS y CSP, PR #26), #15 (sesión en cookie HttpOnly, PR #32), #16 (email sin distinguir mayúsculas, PR #22), #17 (tiempo de respuesta en login, PR #23), #18 (README y CLAUDE.md, PR #29), #19 (lint y tests en CI, PR #31), #20 (validar `JWT_SECRET`, PR #24).

## Decisiones

- El backend exporta la app (`module.exports = app`) y solo escucha el puerto cuando se ejecuta directamente. Así los tests importan la app sin arrancar el servidor.
- Los tests usan `node:test` sin dependencias adicionales. Cada test se crea con su propia IP (`X-Forwarded-For`) para que el límite de login no afecte a otros tests.
- Los emails se guardan y comparan en minúsculas. Las búsquedas usan `LOWER(email)` para encontrar cuentas antiguas.
- En login, un email inexistente también ejecuta una comparación bcrypt contra un hash ficticio, para no revelar si el email existe por el tiempo de respuesta.
- La sesión va en la cookie `fq_session` (HttpOnly, SameSite=Strict, Secure en producción). El frontend no guarda ningún token. El middleware acepta además `Authorization: Bearer` para clientes que no son el navegador.

## Próximos pasos

1. Decidir si se retira la cabecera `Authorization: Bearer`. Solo tiene sentido si no hay clientes externos que la usen.

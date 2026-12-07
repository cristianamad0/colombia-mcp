# Cómo publicar una versión en npm

La publicación la hace GitHub Actions (`.github/workflows/release.yml`) cuando subes una etiqueta `vX.Y.Z`. Usa *trusted publishing* de npm: no hay ningún token guardado, ni en el repositorio ni en los secrets.

## Preparación (una sola vez)

1. Crea una cuenta en [npmjs.com](https://www.npmjs.com) y activa la verificación en dos pasos.
2. Publica la primera versión desde tu computador (npm solo deja configurar trusted publishing en paquetes que ya existen):

   ```bash
   git clone https://github.com/cristianamad0/colombia-mcp
   cd colombia-mcp
   npm ci
   npm run build                  # antes de publicar, para que npm encuentre el ejecutable
   npm login
   npm publish --access public    # corre las pruebas antes de publicar
   ```

3. En npmjs.com → paquete `colombia-mcp` → *Settings* → *Trusted Publisher* → *GitHub Actions*:

   | Campo | Valor |
   | --- | --- |
   | Organization or user | `cristianamad0` |
   | Repository | `colombia-mcp` |
   | Workflow filename | `release.yml` |
   | Environment name | (vacío) |
   | Allowed actions | marca **npm publish** |

4. Opcional, pero recomendado: en *Settings* → *Publishing access*, elige que se exija 2FA y no se permitan tokens. Así solo este workflow puede publicar.

## Publicar

1. Cambia la versión en `package.json` (por ejemplo con `npm version patch --no-git-tag-version`) y en `server.json` (los dos campos `version`), y anota los cambios en `CHANGELOG.md`.
2. Sube los cambios a `main` y espera a que el CI quede en verde.
3. Crea y sube la etiqueta:

   ```bash
   git tag v0.1.1
   git push origin v0.1.1
   ```

El workflow prueba, compila y publica en npm con *provenance*, que deja constancia pública de que el paquete salió de este repositorio. Después registra la versión en el [registro oficial de MCP](https://registry.modelcontextprotocol.io) con `server.json`, autenticado con GitHub (sin secrets).

Una versión publicada en npm no se puede reemplazar: si algo sale mal, publica una versión nueva.

Si el workflow *Release* no arranca al crear la etiqueta (a veces GitHub no lo dispara), entra a *Actions* → *Release* → *Run workflow*, elige la etiqueta en *Use workflow from* y dale *Run workflow*.

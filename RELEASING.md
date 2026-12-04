# Cómo publicar una versión en npm

La publicación la hace GitHub Actions (`.github/workflows/release.yml`) cuando subes una etiqueta `vX.Y.Z`. Nunca guardes tokens en el repositorio.

## Preparación (una sola vez)

1. Crea una cuenta en [npmjs.com](https://www.npmjs.com) y activa la verificación en dos pasos.
2. Crea un token: *Access Tokens* → *Generate New Token* → *Granular Access Token*, con permiso de lectura y escritura para publicar paquetes.
3. En GitHub → *Settings* → *Secrets and variables* → *Actions* → *New repository secret*, guárdalo como `NPM_TOKEN`.

## Publicar

1. Cambia la versión en `package.json` (por ejemplo con `npm version patch --no-git-tag-version`) y anota los cambios en `CHANGELOG.md`.
2. Sube los cambios a `main` y espera a que el CI quede en verde.
3. Crea y sube la etiqueta:

   ```bash
   git tag v0.1.0
   git push origin v0.1.0
   ```

El workflow prueba, compila y publica con *provenance*, que deja constancia pública de que el paquete salió de este repositorio.

Una versión publicada en npm no se puede reemplazar: si algo sale mal, publica una versión nueva.

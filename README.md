# Servidor MCP para PostgreSQL y Oracle

Servidor desarrollado con **NestJS y TypeScript** que expone herramientas MCP para consultar múltiples bases de datos PostgreSQL y Oracle. Permite descubrir conexiones, explorar esquemas y tablas, describir columnas y ejecutar consultas parametrizadas orientadas a lectura.

Incluye configuración de entorno con Joi, argumentos de herramientas con Zod, pools por conexión, salud HTTP, métricas compatibles con Prometheus, implementaciones de logging Log4js/Loki, Swagger y pruebas unitarias con Jest.

**Estado actual:** existen defectos funcionales y controles pendientes documentados. Las pruebas incluyen regresiones de fallos conocidos; su resultado verde no significa que esos defectos estén corregidos. Consulta [Estado y limitaciones](#estado-y-limitaciones) antes de exponer el servicio.

## Documentación

| Documento                               | Contenido                                                                                    |
| --------------------------------------- | -------------------------------------------------------------------------------------------- |
| [Módulo MCP](docs/mcp.md)               | Descubrimiento, transporte HTTP, registro de herramientas, errores y extensión del servidor. |
| [Módulo PostgreSQL](docs/postgresql.md) | Conexiones, configuración efectiva, transacciones, política SQL, metadatos y ejemplos.       |
| [Módulo Oracle](docs/oracle.md)         | Conexiones, modos del driver, pools, herramientas, límites y ejemplos.                       |
| [Módulo de métricas](docs/metrics.md)   | Endpoint Prometheus, instrumentación HTTP, pools, recolectores y limitaciones.               |

Este README refleja la implementación revisada al 21 de diciembre de 2026. [docs/base.md](docs/base.md) describe la base del proyecto; los documentos de la tabla detallan los módulos actuales. Los resultados de verificación disponibles se resumen en [Pruebas y cobertura](#pruebas-y-cobertura).

## Capacidades

- **Diez herramientas MCP:** cinco por motor, accesibles mediante `POST /mcp`.
- **Múltiples conexiones:** un pool por `connectionId`, con registros independientes para PostgreSQL y Oracle. Un mismo ID puede existir en ambos motores.
- **Consultas parametrizadas:** valores separados del SQL mediante `$1`, `$2`, etc. en PostgreSQL y `:1`, `:2`, etc. en Oracle.
- **Exploración de metadatos:** conexiones, esquemas, tablas y columnas accesibles al usuario de cada base.
- **Validación SQL:** inspección del AST PostgreSQL y política de tokens Oracle, con restricciones y limitaciones distintas.
- **Composición modular:** dominio, puertos y casos de uso, adaptadores e interfaces MCP por motor.
- **Políticas de esquemas:** `allowedSchemas` por conexión para operaciones de metadatos, con el alcance indicado en [Estado y limitaciones](#estado-y-limitaciones).
- **Observabilidad:** liveness/readiness, métricas HTTP y de pools, métricas del proceso y registro de solicitudes.
- **Verificación local:** Jest, TypeScript, ESLint y compilación NestJS; drivers simulados en pruebas unitarias.

El proyecto utiliza directamente los drivers `pg` y `oracledb` para las consultas de estos módulos. No implementa un servicio de autenticación ni una API REST de consultas por motor: las operaciones de base de datos son herramientas MCP.

## Arquitectura

```mermaid
flowchart LR
    Client[Cliente MCP] --> HTTP[POST /mcp]
    HTTP --> MCP[Módulo MCP / SDK]
    MCP --> Tools[Herramientas con esquemas Zod]
    Tools --> Cases[Casos de uso y puertos]
    Cases --> PG[Adaptadores PostgreSQL]
    Cases --> Oracle[Adaptadores Oracle]
    PG --> PGPool[Pools pg por connectionId]
    Oracle --> OraclePool[Pools oracledb por connectionId]
    PGPool --> PGDB[(PostgreSQL)]
    OraclePool --> OracleDB[(Oracle)]
```

[`AppModule`](src/app.module.ts) carga `AppConfigModule`, `SharedModule`, `HealthModule`, `MetricsModule`, `McpModule`, `PostgreSQLModule` y `OracleModule`.

MCP descubre providers marcados con `@McpTool()` durante el bootstrap. Por cada solicitud HTTP crea un servidor y registra las herramientas descubiertas. Los pools de bases de datos pertenecen al ciclo de vida de la aplicación, no a cada solicitud MCP.

```text
config/
└── connections.example.json
src/
├── @types/express/
├── modules/
│   ├── health/                 # Liveness y readiness
│   ├── metrics/                # Puertos, caso de uso, recolectores y HTTP
│   ├── mcp/                    # Descubrimiento, servidor y transporte
│   ├── postgresql/
│   │   ├── domain/             # Modelos, políticas de esquemas y excepciones
│   │   ├── application/ports/
│   │   ├── application/use-cases/
│   │   ├── infrastructure/adapters/
│   │   ├── infrastructure/database/
│   │   └── presentation/mcp/tools/
│   ├── oracle/                 # Misma separación por capas
│   └── shared/                 # Loggers, interceptor, DTO, errores y utilidades
├── app.config.ts
├── app.config.module.ts
├── app.module.ts
└── main.ts
docs/
```

Las pruebas `*.spec.ts` se mantienen junto al código. Los alias `@/*` apuntan a `src/*`.

## Inicio rápido

### 1. Preparar dependencias

Necesitas Node.js y pnpm. El [Dockerfile](Dockerfile) del proyecto utiliza Node.js 26 y pnpm 12.15.0 como referencia de entorno. Utiliza el lockfile del repositorio:

```bash
pnpm install --frozen-lockfile
```

En PowerShell, usa `pnpm.cmd` si la política de ejecución bloquea `pnpm.ps1`.

### 2. Configurar el entorno

Crea un archivo `.env` en la raíz. Configuración mínima con Log4js:

```dotenv
PORT=3210
ENVIRONMENT=LOCAL
APP_NAME=base-nestjs-backend-mcp-db
APP_DESCRIPTION=Servidor MCP para PostgreSQL y Oracle
APP_VERSION=1.0.0
LOG_MODE=log4js
LOG_LEVEL=INFO
LOG_DIR=./logs
LOG_NAME=base-nestjs-backend-mcp-db

CONNECTIONS_FILE=config/connections.json
POSTGRES_MAX_ROWS=100
POSTGRES_QUERY_TIMEOUT=30000
ORACLE_MODE=thin
ORACLE_CLIENT_LIB_DIR=
ORACLE_MAX_ROWS=100
```

[`.env.example`](.env.example) sirve como referencia y selecciona Loki. Si lo copias, ajusta `LOG_MODE` y el resto de valores para tu entorno. Los destinos, credenciales y opciones de pools se obtienen del JSON de conexiones, no de variables `POSTGRES_HOST` o similares.

Para Loki, establece `LOG_MODE=loki` y una `LOKI_URL` HTTP(S) accesible. El estado de integración del logger global se describe en [Logging](#logging).

### 3. Crear el archivo de conexiones

El archivo JSON es necesario incluso si no vas a conectar bases de datos. Para iniciar la aplicación sin conexiones externas, crea `config/connections.json` con:

```json
{
  "postgresql": [],
  "oracle": []
}
```

Con estas listas vacías, los catálogos de conexiones no tendrán entradas. Para habilitar consultas reales, añade conexiones siguiendo los ejemplos completos de [PostgreSQL](docs/postgresql.md#archivo-de-conexiones) y [Oracle](docs/oracle.md#archivo-de-conexiones).

**Importante:** `config/connections.example.json` contiene campos PostgreSQL que no coinciden con el servicio actual: utiliza `min`, `max`, `idleTimeoutMillis`, `connectionTimeoutMillis`, `statement_timeout` y `application_name`, tal como indica la documentación del módulo. No basta con copiar sin revisar ese ejemplo.

`CONNECTIONS_FILE` se resuelve respecto del directorio de trabajo. El JSON no expande variables `${...}` ni se recarga automáticamente. La ruta predeterminada está ignorada por Git; mantén las credenciales fuera del control de versiones también si eliges otra ruta.

Oracle utiliza `queueTimeout`, `queueMax` y `callTimeout` por conexión; el campo antiguo `queryTimeout` ya no se lee. Ambos motores admiten `allowedSchemas` opcional. Una lista ausente o vacía no añade restricciones de esquemas; las consultas libres no aplican esa lista actualmente.

Al configurar conexiones reales, la aplicación crea y verifica sus pools durante el arranque. Los servicios de base de datos deben estar disponibles. Oracle usa modo `thin` por defecto; el modo `thick` requiere preparar las bibliotecas cliente, que no se instalan en el Dockerfile actual.

### 4. Ejecutar

```bash
pnpm start:dev
```

Con `PORT=3210`:

- Cliente MCP: `http://localhost:3210/mcp`, transporte Streamable HTTP.
- Liveness: `http://localhost:3210/health/live`.
- Readiness: `http://localhost:3210/health/ready`.
- Métricas: `http://localhost:3210/metrics`.
- Swagger: `http://localhost:3210/swagger`.

Swagger describe los endpoints HTTP; los contratos de herramientas MCP se descubren mediante `tools/list`.

## Configuración de entorno

[`AppConfigModule`](src/app.config.module.ts) combina los esquemas de aplicación, PostgreSQL y Oracle. Joi convierte valores, conserva claves ajenas a los esquemas e informa varios errores de validación en una misma ejecución. La validación del entorno no valida la estructura interna del JSON de conexiones.

| Variable                 | Requisito o valor predeterminado                                                         |
| ------------------------ | ---------------------------------------------------------------------------------------- |
| `PORT`                   | Obligatoria; puerto entre 0 y 65535. Utiliza uno fijo para conectarte con un cliente.    |
| `ENVIRONMENT`            | Obligatoria: `LOCAL`, `DEV`, `QA` o `PROD`.                                              |
| `APP_NAME`               | `base-nestjs-backend-mcp-db`.                                                            |
| `APP_DESCRIPTION`        | Cadena vacía.                                                                            |
| `APP_VERSION`            | `1.0.0`.                                                                                 |
| `LOG_MODE`               | Obligatoria: `log4js` o `loki`.                                                          |
| `LOG_LEVEL`              | Obligatoria: `ALL`, `TRACE`, `DEBUG`, `INFO`, `WARN`, `ERROR`, `FATAL`, `MARK` u `OFF`.  |
| `LOG_DIR`                | `./logs` en modo Log4js; opcional en Loki.                                               |
| `LOG_NAME`               | `base-nestjs-backend-mcp-db` en Log4js; el logger actual usa `APP_NAME` para el archivo. |
| `LOKI_URL`               | URL HTTP(S) obligatoria en modo Loki.                                                    |
| `CONNECTIONS_FILE`       | `config/connections.json`, compartido por ambos motores.                                 |
| `POSTGRES_MAX_ROWS`      | `100`; entero positivo.                                                                  |
| `POSTGRES_QUERY_TIMEOUT` | `30000` ms; entero positivo.                                                             |
| `ORACLE_MODE`            | `thin`; admite `thin` o `thick`.                                                         |
| `ORACLE_CLIENT_LIB_DIR`  | Opcional; directorio utilizado al inicializar el modo thick.                             |
| `ORACLE_MAX_ROWS`        | `100`; entero positivo.                                                                  |

Los límites efectivos difieren entre consultas públicas y metadatos. En particular, el adaptador de consultas Oracle fija actualmente 1000 filas y 30000 ms, mientras que el servicio de metadatos utiliza los valores configurados. Consulta las tablas de límites de cada motor.

## Herramientas MCP

| Operación         | PostgreSQL                    | Oracle                    | Argumentos                           |
| ----------------- | ----------------------------- | ------------------------- | ------------------------------------ |
| Listar conexiones | `postgresql_list_connections` | `oracle_list_connections` | Ninguno                              |
| Listar esquemas   | `postgresql_list_schemas`     | `oracle_list_schemas`     | `connectionId`                       |
| Listar tablas     | `postgresql_list_tables`      | `oracle_list_tables`      | `connectionId`, `schema`             |
| Describir tabla   | `postgresql_describe_table`   | `oracle_describe_table`   | `connectionId`, `schema`, `table`    |
| Ejecutar consulta | `postgresql_execute_query`    | `oracle_execute_query`    | `connectionId`, `sql`, `parameters?` |

Los parámetros públicos aceptan cadenas, números, booleanos y `null`. Las respuestas serializan JSON dentro de `content` de tipo `text`. Las consultas devuelven `{ rowCount, rows }`; `rowCount` representa las filas devueltas, no el total disponible en la base.

Ejemplo de mensaje JSON-RPC enviado por un cliente MCP después de completar su inicialización:

```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "method": "tools/call",
  "params": {
    "name": "postgresql_execute_query",
    "arguments": {
      "connectionId": "pg-reporting",
      "sql": "SELECT customer_id, name FROM public.customers WHERE customer_id = $1",
      "parameters": [42]
    }
  }
}
```

La conexión y la tabla deben existir en el entorno configurado. Para Oracle, usa `oracle_execute_query` y binds `:1`, `:2`, etc. Los ejemplos completos y el procedimiento para añadir herramientas están en [docs/mcp.md](docs/mcp.md).

El transporte no mantiene sesiones persistentes de cliente. La identidad del servidor está fijada en el código a `mcp-postgresql`, versión `1.0.0`, aunque registre ambos motores.

## Endpoints y observabilidad

| Método          | Ruta            | Comportamiento                                                                                            |
| --------------- | --------------- | --------------------------------------------------------------------------------------------------------- |
| `POST`          | `/mcp`          | Transporte compartido de herramientas MCP.                                                                |
| `GET`, `DELETE` | `/mcp`          | HTTP 405, con `Allow: POST`.                                                                              |
| `GET`           | `/health/live`  | Comprueba que la aplicación responde sin consultar servicios externos.                                    |
| `GET`           | `/health/ready` | En Loki consulta `${LOKI_URL}/ready` con timeout de 3000 ms; en Log4js no consulta dependencias externas. |
| `GET`           | `/metrics`      | Métricas compatibles con Prometheus.                                                                      |
| `GET`           | `/swagger`      | Interfaz de documentación HTTP.                                                                           |

**Readiness no verifica PostgreSQL ni Oracle.** Las verificaciones de conexión se realizan durante el arranque de los servicios y no representan una supervisión continua de disponibilidad.

### Métricas

[`MetricsService`](src/modules/metrics/infrastructure/services/metrics.service.ts) utiliza `@prometheus-io/client` y un registro propio. Recoge métricas predeterminadas del proceso y el middleware añade:

| Métrica                               | Tipo                        |
| ------------------------------------- | --------------------------- |
| `<app>_http_requests_total`           | Contador de solicitudes     |
| `<app>_http_request_duration_seconds` | Histograma de duración HTTP |

El prefijo se deriva de `APP_NAME`. Las etiquetas son `environment`, `method`, `route` y `status_code`. Se utiliza el patrón de ruta o `unmatched`; las solicitudes abortadas se etiquetan con `aborted`. Cada solicitud se registra una sola vez y `GET /metrics` está excluido del middleware.

Los adaptadores de métricas de Oracle y PostgreSQL publican gauges de conexiones abiertas, en uso, disponibles, mínimo y máximo del pool. PostgreSQL también publica solicitudes en espera. Las etiquetas `engine` y `connection_id` distinguen las series sin incluir credenciales ni destinos de conexión.

Los recolectores implementan `MetricsCollectorPort` y se descubren mediante `@MetricCollector()` durante el arranque. Cada lectura sigue el flujo controlador → `GetMetricsUseCase` → `MetricsReaderPort` → adaptador Prometheus → `MetricsService`, que actualiza los recolectores antes de exportar el registro. La lectura de pools no ejecuta SQL ni comprueba la salud de la base.

No hay métricas propias por herramienta MCP ni por consulta SQL. El repositorio no incluye un despliegue de Prometheus. Consulta [docs/metrics.md](docs/metrics.md) para nombres, etiquetas, buckets y limitaciones.

### Logging

`SharedModule` selecciona un provider `LOGGER_SERVICE` según `LOG_MODE`:

- **Log4js:** consola y archivos basados en `${LOG_DIR}/${APP_NAME}`, rotación por fecha, tamaño configurado de 2 MiB y 30 respaldos.
- **Loki:** envío a `/loki/api/v1/push`, etiquetas de aplicación, entorno y nivel, y timeout de 5000 ms. No implementa cola, agrupación ni reintentos.

`configureLogger()` en [`main.ts`](src/main.ts) obtiene `LOGGER_SERVICE` y lo instala mediante `app.useLogger(logger)`. El arranque utiliza `bufferLogs: true` hasta configurar el logger seleccionado.

`LogRequestInterceptor` registra identificador, ruta, estado y duración. Puede serializar respuestas devueltas por controladores cuando `req.logData` está activo; salud desactiva ese contenido. En MCP el SDK escribe directamente en `Response`, por lo que esto no constituye una auditoría de los resultados de cada herramienta.

## Desarrollo y comandos

| Comando                                                             | Uso                                        |
| ------------------------------------------------------------------- | ------------------------------------------ |
| `pnpm start:dev`                                                    | Desarrollo con recompilación automática    |
| `pnpm start:debug`                                                  | Desarrollo con depurador                   |
| `pnpm build`                                                        | Compilar a `dist`                          |
| `pnpm start:prod`                                                   | Ejecutar la compilación existente          |
| `pnpm test --runInBand`                                             | Ejecutar todas las pruebas unitarias       |
| `pnpm test:watch`                                                   | Ejecutar pruebas en modo observación       |
| `pnpm test:cov --runInBand`                                         | Suite completa y cobertura                 |
| `pnpm test --runInBand src/modules/mcp`                             | Solo el módulo MCP                         |
| `pnpm test --runInBand src/modules/postgresql src/modules/oracle`   | Módulos de bases de datos                  |
| `pnpm exec tsc --noEmit --incremental false -p tsconfig.spec.json`  | Verificar tipos de código y pruebas        |
| `pnpm exec tsc --noEmit --incremental false -p tsconfig.build.json` | Verificar tipos de producción              |
| `pnpm lint`                                                         | ESLint con correcciones automáticas        |
| `pnpm lint --no-fix`                                                | ESLint sin reescribir archivos             |
| `pnpm format`                                                       | Prettier sobre código y pruebas            |
| `pnpm exec knip`                                                    | Revisar dependencias y referencias sin uso |

El script `test:e2e` apunta a `test/jest-e2e.json`, que no existe actualmente. No se presenta como una suite e2e disponible.

Los hooks de [`.husky`](.husky) ejecutan `pnpm test` antes del commit y Commitlint para validar el mensaje. El hook actual no ejecuta cobertura ni ESLint; esas verificaciones deben ejecutarse por separado. `prepare` inicializa Husky al instalar dependencias.

## Pruebas y cobertura

Las pruebas usan Jest y `ts-jest`, con mocks para drivers y servicios externos. No requieren PostgreSQL, Oracle, Loki ni un servidor HTTP real. Cubren configuración, pools, validadores SQL, casos de uso, adaptadores, herramientas MCP, transporte, observabilidad, arranque y cierre.

La última ejecución verificada, del 21 de diciembre de 2026, registró **59 suites y 554 casos**: **539 pruebas normales aprobadas y 15 regresiones de defectos conocidos con `it.failing`**, sin fallos inesperados ni casos omitidos. También cubre la composición del módulo de métricas y el aislamiento de los pools de ambos motores con el mismo ID.

Jest cuenta una prueba `it.failing` como aprobada cuando falla la expectativa del comportamiento correcto. Esos 15 casos reproducen defectos pendientes, no funcionalidades resueltas. Las cifras corresponden a aquella ejecución; no se volvieron a ejecutar pruebas para esta actualización documental y deben regenerarse tras cambios de código.

| Métrica    | Resultado documentado | Umbral global |
| ---------- | --------------------: | ------------: |
| Statements |               99,83 % |          90 % |
| Líneas     |               99,81 % |          90 % |
| Funciones  |                 100 % |          90 % |
| Ramas      |               97,93 % |          80 % |

La configuración de [Jest](jest.config.ts) considera `src/**/*.ts` y excluye declaraciones `.d.ts` y enums `.enum.ts`. El informe HTML se genera en `coverage/lcov-report/index.html`. Las pruebas se excluyen de la compilación productiva mediante `tsconfig.build.json`.

En la misma revisión, TypeScript y NestJS compilaron correctamente. ESLint de las pruebas modificadas pasó, pero el análisis global detectó 1843 errores y una advertencia; 1819 errores correspondían a formato. Knip identificó como candidatos sin uso `jose`, `@eslint/eslintrc`, `@types/supertest`, `source-map-support` y `supertest`; requieren revisión antes de eliminarlos. Estos resultados no equivalen a una aprobación de SonarQube ni a pruebas de integración con motores reales.

Los artefactos locales de esa ejecución se generaron en `coverage/unit-results.json`, `coverage/coverage-summary.json`, `coverage/lcov-report/index.html`, `coverage/lint-project.json` y `coverage/dependencies.json`. Pueden estar ignorados por Git; se regeneran mediante los comandos de verificación anteriores.

## Compilación y Docker

Para ejecutar la compilación en el entorno de destino:

```bash
pnpm build
pnpm start:prod
```

Configura `ENVIRONMENT=PROD`, el archivo de conexiones y los servicios externos correspondientes. El proceso gestiona `SIGINT` y `SIGTERM` mediante `app.close()`, activando los hooks de cierre de módulos.

El [Dockerfile](Dockerfile) usa una compilación multietapa con Node.js 26 y pnpm 12.15.0. La imagen final ejecuta como usuario `node`, contiene dependencias de producción y no copia `.env` ni el archivo de conexiones.

```bash
docker build -t mcp-db:local .
```

Ejemplo de ejecución: reemplaza `/ruta/absoluta/connections.json` por un archivo existente y legible por el usuario del contenedor. En Windows utiliza la ruta absoluta correspondiente en `source`.

```bash
docker run --rm --name mcp-db -p 3210:3210 --mount type=bind,source=/ruta/absoluta/connections.json,target=/app/connections.json,readonly -e CONNECTIONS_FILE=/app/connections.json mcp-db:local
```

La imagen define `PORT=3210`, `ENVIRONMENT=PROD`, `LOG_MODE=log4js`, `LOG_LEVEL=INFO` y `LOG_DIR=/app/logs`. El healthcheck consulta `/health/live`. Puedes usar `--env-file .env` o `-e` para sobrescribir variables; si cambia `PORT`, ajusta también el puerto interno publicado.

Para conservar archivos de log, añade `--mount source=mcp-logs,target=/app/logs`. Los hosts de bases de datos y la URL de Loki deben ser accesibles desde el contenedor: `127.0.0.1` apunta al propio contenedor. El modo Oracle thick necesita una imagen adaptada con las bibliotecas cliente; el Dockerfile actual no las instala. No se incluye Docker Compose.

## Estado y limitaciones

El proyecto no aplica guards de autenticación a MCP ni autorización por herramienta o `connectionId`. El esquema Bearer declarado en Swagger es documental. Los usuarios de base de datos deben disponer únicamente de los permisos necesarios y el acceso al endpoint debe controlarse antes de exponerlo a clientes no confiables.

Los principales hallazgos de la revisión actual son:

| Área           | Limitación                                                                                                                                                                                 |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Oracle SQL     | El validador no comprueba la gramática completa ni aplica una lista de funciones permitidas.                                                                                               |
| CTE y UNION    | Los validadores y adaptadores tienen contratos distintos; ambos motores rechazan CTE al ejecutar y PostgreSQL rechaza UNION de nivel superior.                                             |
| Límites Oracle | El adaptador de consultas reemplaza timeout y máximo de filas por valores fijos.                                                                                                           |
| Configuración  | El JSON de conexiones se interpreta sin validación estructural; el ejemplo PostgreSQL conserva nombres de campos incompatibles con el servicio.                                            |
| Errores MCP    | `oracle_execute_query` publica `Error.message` sin saneamiento; no existe una política central de errores públicos para todas las herramientas.                                            |
| Esquemas       | Ambos motores verifican `allowedSchemas` al listar tablas y describir columnas. Oracle filtra el listado de esquemas; PostgreSQL no lo filtra. Ninguno aplica la lista a consultas libres. |
| Métricas       | No eliminan automáticamente series de pools retirados; un fallo de recolector interrumpe la exportación de esa lectura.                                                                    |

Los catálogos omiten `user` y `password`, pero publican datos de infraestructura. Las consultas pueden devolver datos sensibles accesibles al usuario de la base. Las anotaciones MCP de solo lectura y la cobertura de pruebas no sustituyen los permisos efectivos ni garantizan ausencia de efectos laterales.

PostgreSQL libera los clientes del ping y las consultas de metadatos en `finally`; el logger seleccionado también está integrado con NestJS. Estas dos limitaciones de revisiones anteriores ya no están presentes.

Consulta los documentos de cada módulo y las pruebas `it.failing` junto al código para las regresiones reproducibles. Quedan pendientes pruebas de integración de tipos, permisos, timeouts reales, concurrencia, saturación de pools y clientes MCP.

## Licencia

El proyecto declara licencia [MIT](LICENSE).

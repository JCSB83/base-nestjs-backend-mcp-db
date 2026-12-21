# Módulo PostgreSQL

El módulo permite consultar varias bases de datos PostgreSQL mediante herramientas MCP. Expone conexiones disponibles, esquemas, tablas, columnas y ejecución de consultas de lectura parametrizadas. Cada operación selecciona su base mediante `connectionId`.

Esta documentación describe la implementación del repositorio al 21 de diciembre de 2026. Incluye sus [limitaciones conocidas](#errores-y-limitaciones-conocidas), especialmente el alcance de las políticas de esquemas y las diferencias entre los dos niveles de validación SQL.

## Arquitectura

El código está en [`src/modules/postgresql`](../src/modules/postgresql), organizado por capas:

| Capa            | Componentes                                                                                                   | Responsabilidad                                                        |
| --------------- | ------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| Dominio         | `PostgreSQLConnection`, `PostgreSQLConnectionInfo`, `PostgreSQLSchema`, `PostgreSQLTable`, `PostgreSQLColumn` | Contratos de datos.                                                    |
| Aplicación      | Cinco casos de uso; `PostgreSQLMetadataPort`, `PostgreSQLQueryPort`, `PostgresqlSqlValidatorPort`             | Delegación de operaciones y validación previa de SQL.                  |
| Infraestructura | `PostgreSQLService`, `PostgreSQLMetadataAdapter`, `PostgreSQLQueryAdapter`, `PostgresqlSqlValidatorAdapter`   | Pools del driver `pg`, consultas, metadatos e inspección del AST.      |
| Presentación    | Cinco clases `PostgreSQL*Tool`                                                                                | Registro MCP, validación Zod y respuestas de texto JSON.               |
| Configuración   | `PostgreSQLConfig`, `postgresqlConfigSchema`, `PostgreSQLModule`                                              | Carga de conexiones, variables de entorno e inyección de dependencias. |

Flujo de una consulta enviada por el cliente:

```mermaid
flowchart LR
    Client[Cliente MCP] --> Tool[PostgreSQLExecuteQueryTool / Zod]
    Tool --> UseCase[ExecuteQueryUseCase]
    UseCase --> Validator[PostgresqlSqlValidatorPort]
    UseCase --> Query[PostgreSQLQueryPort]
    Query --> Adapter[PostgreSQLQueryAdapter]
    Adapter --> Service[PostgreSQLService]
    Service --> Pool[Pool por connectionId]
    Pool --> DB[(PostgreSQL)]
```

[`PostgreSQLModule`](../src/modules/postgresql/postgresql.module.ts) importa `ConfigModule`, registra adaptadores para los puertos y construye los casos de uso mediante factories. Sus herramientas son providers del módulo; actualmente no declara `exports`.

`AppModule` importa el módulo. `AppConfigModule` combina el esquema PostgreSQL con los de la aplicación y Oracle. Las herramientas tienen el decorador `@McpTool()` y son descubiertas por `McpDiscoveryService`; `McpServerService` las registra en cada servidor MCP creado para atender solicitudes.

El dominio también contiene `PostgreSQLSchemaAccessPolicy`, que comprueba los esquemas al listar tablas y describir columnas, y `PostgreSQLPoolMetrics`, que representa el estado de los pools. El módulo registra `PostgreSQLPoolMetricsCollectorAdapter`, que implementa `MetricsCollectorPort`, para integrarse con el módulo global de métricas.

## Configuración

### Variables de entorno

Definidas en [`postgresql.config.ts`](../src/modules/postgresql/postgresql.config.ts):

| Variable                 | Valor predeterminado      | Validación / uso                                                                                                                  |
| ------------------------ | ------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| `CONNECTIONS_FILE`       | `config/connections.json` | Ruta del JSON compartido con Oracle, resuelta respecto de `process.cwd()`.                                                        |
| `POSTGRES_MAX_ROWS`      | `100`                     | Entero mayor o igual a 1. Limita las filas de consultas ejecutadas mediante `PostgreSQLQueryAdapter`.                             |
| `POSTGRES_QUERY_TIMEOUT` | `30000`                   | Entero mayor o igual a 1, en milisegundos. Se aplica como `statement_timeout` local de la transacción del adaptador de consultas. |

Las cadenas vacías de los dos campos numéricos aplican el valor predeterminado. Joi convierte cadenas numéricas válidas del entorno.

Ejemplo para `.env`, incluyendo los campos obligatorios de la aplicación:

```dotenv
PORT=3210
ENVIRONMENT=LOCAL
LOG_MODE=log4js
LOG_LEVEL=INFO

CONNECTIONS_FILE=config/connections.json
POSTGRES_MAX_ROWS=100
POSTGRES_QUERY_TIMEOUT=30000
```

Las variables antiguas `POSTGRES_HOST`, `POSTGRES_PORT`, `POSTGRES_DATABASE`, `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_SSL`, `POSTGRES_POOL_MIN`, `POSTGRES_POOL_MAX`, `POSTGRES_IDLE_TIMEOUT`, `POSTGRES_CONNECTION_TIMEOUT` y `POSTGRES_ALLOWED_SCHEMAS` no son leídas por la configuración PostgreSQL actual. Los datos de conexión y los esquemas permitidos se obtienen del JSON.

### Archivo de conexiones

`PostgreSQLConfig` lee el archivo al construirse, interpreta el JSON y utiliza la sección `postgresql`. No hay recarga automática: los cambios requieren reiniciar la aplicación.

Ejemplo con dos conexiones PostgreSQL y ninguna Oracle:

```json
{
  "postgresql": [
    {
      "id": "pg-reporting",
      "description": "Informes",
      "host": "127.0.0.1",
      "port": 5432,
      "database": "reports",
      "user": "mcp_readonly_user",
      "password": "REEMPLAZAR_CON_SECRETO",
      "ssl": false,
      "min": 0,
      "max": 5,
      "idleTimeoutMillis": 30000,
      "connectionTimeoutMillis": 5000,
      "statement_timeout": 30000,
      "application_name": "mcp-reporting",
      "allowedSchemas": ["public"]
    },
    {
      "id": "pg-analytics",
      "description": "Analítica",
      "host": "postgres-analytics.internal",
      "port": 5432,
      "database": "analytics",
      "user": "mcp_analytics_user",
      "password": "REEMPLAZAR_CON_OTRO_SECRETO",
      "ssl": true,
      "min": 0,
      "max": 3,
      "idleTimeoutMillis": 30000,
      "connectionTimeoutMillis": 5000,
      "statement_timeout": 15000,
      "application_name": "mcp-analytics",
      "allowedSchemas": ["analytics", "reporting"]
    }
  ],
  "oracle": []
}
```

Las contraseñas son marcadores que deben reemplazarse. El cargador usa `JSON.parse`: no expande expresiones como `${VARIABLE}`. La ruta predeterminada `config/connections.json` está ignorada por Git; una ruta alternativa no queda automáticamente cubierta por esa regla.

| Campo                      | Uso efectivo                                                                                                                                            |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `id`                       | Clave del pool y valor de `connectionId`. Debe ser único dentro de PostgreSQL; distingue mayúsculas y minúsculas.                                       |
| `description`              | Descripción publicada en el catálogo.                                                                                                                   |
| `host`, `port`, `database` | Destino de la conexión. También se publican en el catálogo.                                                                                             |
| `user`, `password`         | Credenciales entregadas al driver; se omiten del catálogo público.                                                                                      |
| `ssl`                      | Booleano según el contrato `PostgreSQLConnection`; se entrega al driver sin transformación adicional.                                                   |
| `min`, `max`               | Opciones del pool entregadas a `new Pool()`.                                                                                                            |
| `idleTimeoutMillis`        | Timeout de inactividad del pool, en milisegundos.                                                                                                       |
| `connectionTimeoutMillis`  | Timeout de conexión configurado en el driver, en milisegundos.                                                                                          |
| `statement_timeout`        | Timeout de sentencias de la conexión, en milisegundos; el adaptador de consultas lo reemplaza localmente dentro de su transacción.                      |
| `application_name`         | Nombre de aplicación entregado al driver.                                                                                                               |
| `allowedSchemas`           | Array opcional de esquemas permitidos al listar tablas y describir columnas. Ausente o vacío no añade restricciones. También se publica en el catálogo. |

Los campos anteriores están declarados en TypeScript, pero el JSON no tiene validación estructural en tiempo de ejecución. El módulo no define valores predeterminados propios para campos omitidos dentro de cada conexión. Ambas secciones del documento deben ser arrays, aunque estén vacíos. Los registros de pools Oracle y PostgreSQL son independientes: un mismo ID puede existir en ambos motores y se resuelve mediante la herramienta del motor correspondiente.

### Diferencias con el archivo de ejemplo existente

[`config/connections.example.json`](../config/connections.example.json) contiene nombres de campos que no coinciden con los leídos por `PostgreSQLService`:

| Campo del ejemplo existente | Campo utilizado por el servicio                                                               |
| --------------------------- | --------------------------------------------------------------------------------------------- |
| `poolMin`                   | `min`                                                                                         |
| `poolMax`                   | `max`                                                                                         |
| `idleTimeout`               | `idleTimeoutMillis`                                                                           |
| `connectionTimeout`         | `connectionTimeoutMillis`                                                                     |
| `queryTimeout`              | `statement_timeout` para la conexión; `POSTGRES_QUERY_TIMEOUT` para el adaptador de consultas |
| `maxRows`                   | No se lee por conexión; se utiliza `POSTGRES_MAX_ROWS`                                        |

El módulo no convierte esos nombres automáticamente. `allowedSchemas`, presente en el archivo de ejemplo, sí se reconoce, con el alcance descrito en la sección de metadatos. Para preparar el JSON, utiliza los campos del ejemplo de esta documentación. El archivo de ejemplo existente no se modificó como parte de este documento.

Con las dependencias instaladas y la configuración preparada:

```bash
pnpm start:dev
```

El arranque intenta verificar todas las conexiones declaradas. No existe selección de una conexión predeterminada para las herramientas que requieren `connectionId`.

## Ciclo de vida de pools

[`PostgreSQLService`](../src/modules/postgresql/infrastructure/database/postgresql.service.ts) mantiene un `Map<string, Pool>`.

1. `onModuleInit()` recorre las conexiones y rechaza IDs duplicados.
2. Crea cada `Pool`, registra un listener para errores y lo almacena por ID.
3. Ejecuta `ping(connectionId)`, que delega `SELECT 1` en `executeQuery()` y libera el cliente al terminar.
4. Ante un fallo de inicialización, intenta cerrar los pools registrados y propaga el error.
5. El método privado `getPool(connectionId)` resuelve el pool; `getConnection(connectionId)` llama a `pool.connect()`.
6. `onModuleDestroy()` invoca `pool.end()` para cada pool, elimina del mapa los cerrados y registra errores antes de continuar.

Un ID desconocido produce `PostgreSQL connection not found: <id>`. `getConnectionInfo(connectionId)` recupera la información pública de una conexión y también rechaza IDs desconocidos; `getConnectionsInfo()` devuelve el catálogo completo. Ambos consultan la configuración, sin comprobar salud en vivo, y proyectan únicamente `id`, `description`, `host`, `port`, `database` y `allowedSchemas`.

`PostgreSQLService.executeQuery()` libera el cliente en `finally`, tanto si la consulta termina correctamente como si falla. Esto también cubre el ping de arranque y las consultas de metadatos. La fuga de clientes documentada en la revisión anterior ya no está presente en esta implementación. Quien invoque directamente `getConnection()` debe liberar el cliente adquirido; el adaptador de consultas públicas lo hace como se explica a continuación.

## Ejecución de consultas y límites

[`ExecuteQueryUseCase`](../src/modules/postgresql/application/use-cases/execute-query.use-case.ts) llama primero a `PostgresqlSqlValidatorPort.validate(sql)`. Si la validación falla, no invoca el puerto de consultas. Los parámetros omitidos se convierten en `[]`.

[`PostgreSQLQueryAdapter`](../src/modules/postgresql/infrastructure/adapters/postgresql-query.adapter.ts) ejecuta estos pasos:

1. Analiza nuevamente el SQL y exige una única sentencia de tipo `select` en la raíz.
2. Recorta espacios y elimina un punto y coma final.
3. Envuelve la consulta para limitar los resultados:

   ```sql
   SELECT * FROM (<consulta>) AS mcp_result LIMIT <POSTGRES_MAX_ROWS>
   ```

4. Adquiere un cliente de la conexión seleccionada.
5. Ejecuta `BEGIN READ ONLY`.
6. Configura el timeout mediante `SELECT set_config('statement_timeout', $1, true)`, pasando `POSTGRES_QUERY_TIMEOUT` como valor parametrizado.
7. Ejecuta la consulta limitada con los parámetros originales y realiza `COMMIT`.
8. Ante un error, intenta `ROLLBACK` y propaga el error original. Si también falla el rollback, marca el cliente para descartarlo.
9. En `finally`, llama a `client.release(destroyConnection)`.

| Ruta                                                  | Límite de filas                                 | Timeout y transacción                                                                                    |
| ----------------------------------------------------- | ----------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| `postgresql_execute_query`                            | `POSTGRES_MAX_ROWS` mediante un `LIMIT` externo | Transacción `READ ONLY` y `POSTGRES_QUERY_TIMEOUT` local                                                 |
| Metadatos mediante `PostgreSQLService.executeQuery()` | Sin límite añadido por el módulo                | Opciones de la conexión, incluido `statement_timeout`; sin transacción explícita añadida por este método |
| Ping de arranque                                      | Una fila por `SELECT 1`                         | Opciones de la conexión                                                                                  |

El timeout de sentencias no es un temporizador global de la solicitud MCP. El módulo no implementa paginación ni indica si el resultado fue truncado. El límite de filas tampoco garantiza por sí solo un costo reducido de ejecución.

## Herramientas MCP

Las herramientas se exponen por el transporte compartido `POST /mcp`. El controlador crea un servidor por solicitud, habilita respuestas JSON y no genera IDs de sesión. `GET /mcp` y `DELETE /mcp` responden `405`, con `Allow: POST`.

| Herramienta                   | Argumentos                           | Resultado serializado                                                  |
| ----------------------------- | ------------------------------------ | ---------------------------------------------------------------------- |
| `postgresql_list_connections` | `{}`                                 | Array de `{ id, description, host, port, database, allowedSchemas? }`. |
| `postgresql_list_schemas`     | `connectionId`                       | Array de `{ name, owner }`.                                            |
| `postgresql_list_tables`      | `connectionId`, `schema`             | Array de `{ schema, name, type }`.                                     |
| `postgresql_describe_table`   | `connectionId`, `schema`, `table`    | Array de definiciones de columnas.                                     |
| `postgresql_execute_query`    | `connectionId`, `sql`, `parameters?` | Objeto `{ rowCount, rows }`.                                           |

Los identificadores y el SQL se validan mediante `z.string().trim().min(1)`. `parameters` es un array opcional de `string`, `number`, `boolean` o `null`. La herramienta pública no admite objetos o arrays anidados como valores de parámetros.

Todas las herramientas declaran `readOnlyHint: true`, `destructiveHint: false`, `idempotentHint: true` y `openWorldHint: false`. Estas anotaciones describen la intención de las herramientas; no sustituyen controles de permisos.

### Ejemplos de argumentos

Los siguientes objetos corresponden a los parámetros de una llamada MCP `tools/call`:

```json
{
  "name": "postgresql_list_connections",
  "arguments": {}
}
```

```json
{
  "name": "postgresql_list_schemas",
  "arguments": { "connectionId": "pg-reporting" }
}
```

```json
{
  "name": "postgresql_list_tables",
  "arguments": {
    "connectionId": "pg-reporting",
    "schema": "public"
  }
}
```

```json
{
  "name": "postgresql_describe_table",
  "arguments": {
    "connectionId": "pg-reporting",
    "schema": "public",
    "table": "customers"
  }
}
```

Ejemplo de mensaje JSON-RPC de consulta parametrizada, enviado por el cliente MCP después de su inicialización:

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

Los parámetros `$1`, `$2`, etc. se pasan al driver por separado; no se concatenan al SQL. Representan valores, no nombres de tablas o columnas.

### Formato de respuesta

Las herramientas devuelven `JSON.stringify(..., null, 2)` dentro de `content` de tipo `text`. No definen un `structuredContent` propio. Ejemplo ilustrativo del resultado, sin el envoltorio JSON-RPC y con el texto compactado para facilitar la lectura:

```json
{
  "content": [
    {
      "type": "text",
      "text": "{\"rowCount\":1,\"rows\":[{\"customer_id\":42,\"name\":\"Example\"}]}"
    }
  ]
}
```

`rowCount` es `rows.length`: representa las filas devueltas, no todas las coincidencias posibles. Una consulta sin filas devuelve `{ "rowCount": 0, "rows": [] }` dentro del texto. El módulo no transforma adicionalmente los tipos de valores producidos por el driver.

## Consultas de metadatos

[`PostgreSQLMetadataAdapter`](../src/modules/postgresql/infrastructure/adapters/postgresql-metadata.adapter.ts) usa consultas fijas de `information_schema` y devuelve los alias de columnas como propiedades del resultado:

| Operación       | Fuente                        | Comportamiento                                                                                                                                      |
| --------------- | ----------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| Listar esquemas | `information_schema.schemata` | Devuelve nombre y propietario; excluye `information_schema`, `pg_catalog` y nombres que coinciden con `pg_toast%` o `pg_temp_%`. Ordena por nombre. |
| Listar tablas   | `information_schema.tables`   | Filtra el esquema mediante `$1`; devuelve esquema, nombre y tipo, incluyendo las vistas que aparezcan en esa fuente. Ordena por nombre.             |
| Describir tabla | `information_schema.columns`  | Filtra esquema y tabla mediante `$1` y `$2`; ordena por posición de columna.                                                                        |

Los nombres se pasan como valores de filtros sin interpolación SQL. El adaptador no cambia mayúsculas y minúsculas, por lo que deben coincidir con los nombres del catálogo. La visibilidad depende de los permisos del usuario conectado.

### Esquemas permitidos por conexión

[`PostgreSQLSchemaAccessPolicy`](../src/modules/postgresql/domain/policies/postgresql-schema-access.policy.ts) compara los nombres sin distinguir mayúsculas y minúsculas. Si `allowedSchemas` contiene elementos, `listTables` y `describeTable` comprueban el esquema antes de ejecutar SQL. Un esquema no permitido produce `PostgreSQLSchemaNotAllowedException` con el mensaje `PostgreSQL schema is not allowed: <schema>`.

La política se obtiene de la conexión solicitada. Si la lista está ausente o es `[]`, el adaptador no aplica esta restricción. Los nombres configurados se convierten a mayúsculas, pero no se recortan: escríbelos sin espacios exteriores. El esquema solicitado se recorta y convierte a mayúsculas para comprobar la política; los filtros SQL conservan el valor original recibido por el adaptador. Las herramientas recortan los argumentos mediante Zod.

**Limitaciones actuales:** `listSchemas` construye la política pero no la aplica al resultado; puede devolver esquemas ajenos a `allowedSchemas`. La ruta `postgresql_execute_query` tampoco comprueba esta lista. Además, la comparación de la política no distingue nombres de esquemas que solo difieren en mayúsculas, aunque el catálogo PostgreSQL pueda distinguirlos. Esta política no sustituye los permisos de la base de datos.

### Definición de columnas

Ejemplo de columna:

```json
{
  "name": "customer_id",
  "position": 1,
  "dataType": "integer",
  "udtName": "int4",
  "maxLength": null,
  "precision": 32,
  "scale": 0,
  "nullable": false,
  "defaultValue": null,
  "isIdentity": true,
  "isGenerated": false
}
```

`maxLength`, `precision`, `scale` y `defaultValue` pueden ser `null`. Los indicadores `nullable`, `isIdentity` e `isGenerated` se calculan en la consulta a partir de las columnas del catálogo. Esta herramienta no devuelve índices, claves foráneas ni comentarios.

## Política SQL

[`PostgresqlSqlValidatorAdapter`](../src/modules/postgresql/infrastructure/adapters/postgresql-sql-validator.adapter.ts) utiliza `pgsql-ast-parser` para inspeccionar el árbol sintáctico:

- Rechaza SQL vacío y cadenas de más de 16.384 unidades de longitud de JavaScript, contando espacios y literales.
- Convierte errores del parser en `Invalid or unsupported SQL syntax`.
- Exige exactamente una sentencia.
- Admite inicialmente nodos raíz `select`, `union`, `union all` y `with`.
- Recorre recursivamente objetos y arrays del AST para rechazar nodos de escritura reconocidos: `insert`, `update`, `delete`, `truncate table`, `create table`, `drop table` y `alter table`.
- Rechaza nodos `select` con atributos `for` o `into`, destinados a bloquear consultas con locking o `SELECT INTO`.
- Inspecciona nodos de llamada a funciones y limita sus nombres y esquemas.

Funciones permitidas por nombre:

```text
count, sum, avg, min, max, abs, round, ceil, floor,
lower, upper, length, trim, concat, substring, date_trunc, now
```

Una llamada puede estar sin calificar o calificada con `pg_catalog`; otros esquemas de funciones son rechazados. La lista valida el nombre representado en el AST, no la firma, los tipos de argumentos ni la resolución final de una función no calificada en la base de datos.

El parser admite comentarios y normaliza identificadores SQL no entrecomillados según su gramática. Un punto y coma final puede aceptarse; no se permiten varias sentencias. La aceptación por el validador no garantiza que toda sintaxis válida de PostgreSQL esté soportada por el parser ni que la consulta envuelta sea ejecutable.

Existe un segundo análisis en `PostgreSQLQueryAdapter`: exige que la raíz sea únicamente `select`. Por ello, las CTE y los `UNION` de nivel superior aceptados por el primer validador son rechazados al ejecutar. En esta ruta no se comprueba `allowedSchemas` para las tablas consultadas.

## Métricas de pools

[`PostgreSQLPoolMetricsCollectorAdapter`](../src/modules/postgresql/infrastructure/adapters/postgresql-pool-metrics-collector.adapter.ts) implementa [`MetricsCollectorPort`](../src/modules/metrics/application/ports/metrics-collector.port.ts) y utiliza `@MetricCollector()` para que `MetricsDiscoveryService` lo registre durante el arranque.

La lectura sigue el flujo `GET /metrics` → `MetricsController` → `GetMetricsUseCase` → `MetricsReaderPort` → `PrometheusMetricsReaderAdapter` → `MetricsService`. Este último invoca los recolectores antes de exportar el registro. El adaptador lector devuelve el contenido y su tipo MIME; el controlador los escribe en la respuesta HTTP. No existe un temporizador propio que ejecute periódicamente este recolector.

El recolector lee `PostgreSQLService.getPoolMetrics()` sin adquirir clientes ni ejecutar SQL. Publica gauges con las etiquetas `engine="postgresql"` y `connection_id="<id>"`:

| Métrica                       | Valor                                                   |
| ----------------------------- | ------------------------------------------------------- |
| `db_pool_connections_open`    | `pool.totalCount`: clientes abiertos.                   |
| `db_pool_connections_in_use`  | `pool.totalCount - pool.idleCount`: clientes en uso.    |
| `db_pool_connections_idle`    | `pool.idleCount`: clientes disponibles.                 |
| `db_pool_connections_waiting` | `pool.waitingCount`: solicitudes esperando un cliente.  |
| `db_pool_connections_min`     | `pool.options.min`, con respaldo de 0 si está ausente.  |
| `db_pool_connections_max`     | `pool.options.max`, con respaldo de 10 si está ausente. |

Las etiquetas no incluyen credenciales, host ni nombre de base de datos. Estas métricas describen el estado local del pool; no verifican la salud del servidor PostgreSQL.

## Errores y limitaciones conocidas

Las herramientas PostgreSQL no capturan localmente los errores para convertirlos en una respuesta propia con `isError`; los propagan al SDK MCP. El controlador HTTP tiene un manejo adicional de fallos de transporte con el mensaje público `Internal server error`. Esto no garantiza que todos los errores de herramientas reciban ese mismo saneamiento.

| Situación                                                  | Comportamiento actual                                                                                    |
| ---------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| ID desconocido                                             | `PostgreSQL connection not found: <id>`.                                                                 |
| ID duplicado al iniciar                                    | `Duplicate PostgreSQL connection: <id>` e intento de cierre de pools ya registrados.                     |
| Archivo ausente o JSON inválido                            | Error de lectura o parseo al construir la configuración.                                                 |
| Documento de conexiones incompleto                         | Sin validación estructural al cargar; puede fallar posteriormente o delegar opciones ausentes al driver. |
| SQL vacío, inválido o múltiple                             | Rechazo previo al acceso a la conexión en el flujo del caso de uso.                                      |
| CTE o `UNION` de nivel superior                            | Inconsistencia entre la validación inicial y el adaptador de ejecución.                                  |
| Error de consulta pública                                  | Intento de rollback y liberación del cliente; se descarta si falla también el rollback.                  |
| Ping o consulta de metadatos                               | El cliente se libera en `finally`, también cuando falla la consulta.                                     |
| Esquema no permitido al listar tablas o describir columnas | Rechazo previo al SQL mediante `PostgreSQLSchemaNotAllowedException`.                                    |
| Listado de esquemas o consultas libres                     | No se aplica `allowedSchemas`.                                                                           |
| Campos antiguos del ejemplo JSON                           | Se ignoran si no coinciden con los nombres que lee el servicio.                                          |

El catálogo público elimina `user` y `password`, pero publica destinos, nombres de bases y `allowedSchemas` si está definido. No existe autorización por identidad del cliente sobre `connectionId`; la política de esquemas tiene el alcance limitado descrito anteriormente. El controlador MCP tampoco declara guards de autenticación. El acceso al endpoint y los permisos de los usuarios PostgreSQL deben limitarse al uso autorizado.

La transacción de solo lectura, la inspección del AST y la lista de funciones son controles complementarios; no constituyen una garantía absoluta frente a cualquier extensión o efecto lateral de una función. Las limitaciones anteriores describen el código actual. No se corrigió código productivo como parte de esta documentación.

## Pruebas y mantenimiento

Las pruebas están en `src/modules/postgresql/**/*.spec.ts`, junto al código. Cubren configuración, registro de pools, liberación de clientes, ejecución y rollback, metadatos, políticas de esquemas, métricas, validación SQL, casos de uso, composición de módulos, herramientas y eliminación de credenciales del catálogo. Simulan el driver y no se conectan a PostgreSQL.

La prueba de aislamiento entre motores verifica que el mismo `connectionId` utilice pools independientes, mantenga separados los resultados y permita cerrar PostgreSQL sin cerrar Oracle. Las pruebas del recolector comprueban las seis métricas, sus etiquetas públicas, la actualización en cada lectura y la propagación de errores. Los resultados de la última ejecución y los defectos pendientes están en el [informe de pruebas del 21 de diciembre de 2026](unit-test-review-2026-12-21.md).

Desde la raíz del proyecto:

```bash
# Solo el módulo PostgreSQL
pnpm test --runInBand src/modules/postgresql

# Suite completa y cobertura global
pnpm test:cov --runInBand

# Comprobación de tipos de las pruebas
pnpm exec tsc --noEmit --incremental false -p tsconfig.spec.json

# Compilación de la aplicación
pnpm build
```

En PowerShell puede utilizarse `pnpm.cmd` si la política de ejecución bloquea `pnpm.ps1`. Los umbrales de cobertura son globales; una ejecución limitada al módulo no representa la cobertura del proyecto completo.

Las pruebas `it.failing` reproducen defectos existentes: Jest las cuenta como aprobadas cuando falla la expectativa del comportamiento correcto. Deben convertirse en pruebas normales al solucionar esos defectos. Quedan fuera de las pruebas unitarias la compatibilidad real del driver, permisos efectivos, cancelación por timeout, concurrencia y saturación de pools.

Para el otro motor de base de datos, consulta la [documentación del módulo Oracle](oracle.md).

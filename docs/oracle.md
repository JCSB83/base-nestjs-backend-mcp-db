# Módulo Oracle

El módulo permite consultar varias bases de datos Oracle mediante herramientas MCP. Expone el catálogo de conexiones, esquemas, tablas, columnas y la ejecución de consultas orientadas a lectura. Cada operación selecciona su base de datos mediante `connectionId`.

Esta documentación describe la implementación del repositorio al 21 de diciembre de 2026. Las restricciones y diferencias entre configuración y ejecución se detallan en [Errores y limitaciones conocidas](#errores-y-limitaciones-conocidas).

## Arquitectura

El código está en [`src/modules/oracle`](../src/modules/oracle). Mantiene la separación entre dominio, aplicación, infraestructura y presentación:

| Capa            | Componentes                                                                                                                            | Responsabilidad                                                          |
| --------------- | -------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| Dominio         | `OracleConnection`, `OracleConnectionInfo`, `OracleSchema`, `OracleTable`, `OracleColumn`, `OracleQueryParameter`, `OracleQueryResult` | Contratos de datos independientes del transporte.                        |
| Aplicación      | Cinco casos de uso y los puertos `OracleMetadataPort`, `OracleQueryPort`, `OracleSqlValidatorPort`                                     | Coordinación de operaciones y validación previa de consultas.            |
| Infraestructura | `OracleService`, `OracleMetadataAdapter`, `OracleQueryAdapter`, `OracleSqlValidatorAdapter`                                            | Pools, ejecución con el driver, metadatos y política SQL.                |
| Presentación    | Cinco clases `Oracle*Tool`                                                                                                             | Registro MCP, esquemas Zod y serialización de resultados.                |
| Configuración   | `OracleConfig`, `oracleConfigSchema`, `OracleModule`                                                                                   | Lectura de conexiones, variables de entorno e inyección de dependencias. |

Flujo de una consulta:

```mermaid
flowchart LR
    Client[Cliente MCP] --> Tool[OracleExecuteQueryTool / Zod]
    Tool --> UseCase[ExecuteQueryUseCase]
    UseCase --> Validator[OracleSqlValidatorPort]
    UseCase --> Query[OracleQueryPort]
    Query --> Adapter[OracleQueryAdapter]
    Adapter --> Service[OracleService]
    Service --> Pool[Pool por connectionId]
    Pool --> DB[(Oracle)]
```

[`OracleModule`](../src/modules/oracle/oracle.module.ts) enlaza cada puerto con su adaptador y crea los casos de uso mediante factories. Exporta las cinco herramientas MCP. `AppModule` importa el módulo y `AppConfigModule` incorpora su esquema Joi a la validación global.

Las herramientas utilizan `@McpTool()`. `McpDiscoveryService` las descubre durante el arranque de MCP y `McpServerService` las registra en cada servidor creado para atender solicitudes.

El dominio también contiene `OracleSchemaAccessPolicy`, que controla los esquemas accesibles en las operaciones de metadatos, y `OraclePoolMetrics`, que representa el estado de los pools. `OracleModule` registra `OraclePoolMetricsCollectorAdapter`, que implementa `MetricsCollectorPort`, como proveedor para integrarse con el módulo global de métricas.

## Configuración

### Variables de entorno

Definidas en [`oracle.config.ts`](../src/modules/oracle/oracle.config.ts):

| Variable                | Valor predeterminado      | Validación / uso                                                                                                    |
| ----------------------- | ------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| `CONNECTIONS_FILE`      | `config/connections.json` | Ruta del JSON compartido con PostgreSQL, resuelta respecto de `process.cwd()`.                                      |
| `ORACLE_MODE`           | `thin`                    | Solo acepta `thin` o `thick`. Se aplica a todas las conexiones Oracle del proceso.                                  |
| `ORACLE_CLIENT_LIB_DIR` | Sin valor                 | Cadena opcional; una cadena vacía se interpreta como ausente. Solo se utiliza al inicializar el modo `thick`.       |
| `ORACLE_MAX_ROWS`       | `100`                     | Entero mayor o igual a 1. Una cadena vacía aplica el valor predeterminado. Lo utiliza `OracleService.executeQuery`. |

Ejemplo para `.env`, además de las variables obligatorias de la aplicación:

```dotenv
PORT=3210
ENVIRONMENT=LOCAL
LOG_MODE=log4js
LOG_LEVEL=INFO

CONNECTIONS_FILE=config/connections.json
ORACLE_MODE=thin
ORACLE_CLIENT_LIB_DIR=
ORACLE_MAX_ROWS=100
```

En `thin`, el servicio no llama a `initOracleClient`. En `thick`, llama a `oracledb.initOracleClient({ libDir })` si hay un directorio configurado; de lo contrario, lo invoca sin opciones. El entorno debe disponer de las bibliotecas cliente requeridas por ese modo. No hay cambio de modo por conexión.

### Archivo de conexiones

`OracleConfig` lee el archivo al construirse, interpreta su JSON y utiliza la propiedad `oracle`. No hay recarga automática: los cambios requieren reiniciar la aplicación.

Ejemplo con dos conexiones Oracle y sin conexiones PostgreSQL:

```json
{
  "postgresql": [],
  "oracle": [
    {
      "id": "oracle-reporting",
      "description": "Informes",
      "user": "MCP_READONLY_USER",
      "password": "REEMPLAZAR_CON_SECRETO",
      "connectString": "127.0.0.1:1521/FREEPDB1",
      "poolMin": 1,
      "poolMax": 5,
      "poolIncrement": 1,
      "poolTimeout": 60,
      "queueTimeout": 10000,
      "queueMax": 100,
      "callTimeout": 30000,
      "allowedSchemas": ["APP"]
    },
    {
      "id": "oracle-analytics",
      "description": "Analítica",
      "user": "MCP_ANALYTICS_USER",
      "password": "REEMPLAZAR_CON_OTRO_SECRETO",
      "connectString": "oracle-analytics.internal:1521/ANALYTICS",
      "poolMin": 0,
      "poolMax": 3,
      "poolIncrement": 1,
      "poolTimeout": 60,
      "queueTimeout": 5000,
      "queueMax": 50,
      "callTimeout": 15000,
      "allowedSchemas": ["ANALYTICS", "REPORTING"]
    }
  ]
}
```

Las contraseñas del ejemplo son marcadores que deben reemplazarse. El cargador usa `JSON.parse` y no expande expresiones como `${VARIABLE}` dentro del archivo. La ruta predeterminada `config/connections.json` está ignorada por Git; una ruta alternativa no queda automáticamente protegida por esa regla.

| Campo                                 | Uso                                                                                                                                                              |
| ------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `id`                                  | Clave del pool y valor de `connectionId`. Debe ser único dentro del conjunto Oracle. La búsqueda distingue mayúsculas y minúsculas.                              |
| `description`                         | Descripción publicada en el catálogo de conexiones.                                                                                                              |
| `user`, `password`                    | Credenciales entregadas al driver; no se incluyen en el catálogo público.                                                                                        |
| `connectString`                       | Cadena de conexión del driver. También se publica en el catálogo; no debe contener secretos.                                                                     |
| `poolMin`, `poolMax`, `poolIncrement` | Opciones de tamaño y crecimiento entregadas a `oracledb.createPool`.                                                                                             |
| `poolTimeout`                         | Opción de inactividad del pool entregada al driver.                                                                                                              |
| `queueTimeout`                        | Tiempo máximo de espera para obtener una conexión, en milisegundos; se entrega al driver.                                                                        |
| `queueMax`                            | Máximo de solicitudes en espera; se entrega al driver.                                                                                                           |
| `callTimeout`                         | Valor en milisegundos asignado a `connection.callTimeout` al adquirir una conexión; limita cada round-trip.                                                      |
| `allowedSchemas`                      | Array opcional de esquemas permitidos para las operaciones de metadatos. Ausente o vacío significa sin restricción adicional. También se publica en el catálogo. |

El contrato TypeScript declara estos campos, pero el JSON no se valida estructuralmente en tiempo de ejecución. No hay valores predeterminados propios del módulo para campos omitidos dentro de cada conexión. Las secciones `oracle` y `postgresql` deben ser arrays, aunque estén vacíos. Los registros de pools de ambos motores son independientes: un mismo ID puede existir en Oracle y PostgreSQL y se resuelve mediante la herramienta del motor correspondiente.

El campo anterior `queryTimeout` ya no se lee: las configuraciones existentes deben utilizar `callTimeout`. Los valores del ejemplo son ilustrativos, no valores predeterminados del módulo.

Para iniciar con las dependencias instaladas y el archivo configurado:

```bash
pnpm start:dev
```

El arranque verifica todas las conexiones Oracle declaradas. Una conexión inválida impide completar la inicialización del módulo.

## Ciclo de vida de conexiones

[`OracleService`](../src/modules/oracle/infrastructure/database/oracle.service.ts) mantiene un `Map<string, OraclePoolContext>` con el pool y el timeout de cada conexión.

1. `onModuleInit()` inicializa el modo del driver.
2. Recorre las conexiones, rechaza IDs duplicados y crea un pool por ID con las opciones de tamaño, cola y `enableStatistics: true`.
3. Ejecuta `ping()` para verificar cada conexión y cierra el recurso adquirido mediante `finally`.
4. Si falla la creación o la verificación, intenta cerrar los pools ya registrados y propaga el error original.
5. `getConnection(connectionId)` obtiene el pool correspondiente, adquiere una conexión y establece `callTimeout`. Si falla esa asignación, intenta cerrar la conexión y conserva el error original, registrando un eventual error de cierre.
6. `onModuleDestroy()` llama a `pool.close(10)` por cada pool. Elimina del mapa los que se cierran correctamente; registra los errores de cierre y continúa con los restantes.

El método privado `getPoolContext()` lanza `Oracle connection not found: <id>` cuando no encuentra el pool. `getConnectionInfo(connectionId)` recupera la información pública de una conexión y también rechaza IDs desconocidos; `getConnectionsInfo()` devuelve el catálogo completo. Ambos consultan la configuración, no una comprobación de salud en vivo, y proyectan únicamente `id`, `description`, `connectString` y `allowedSchemas`.

Tanto `OracleService.executeQuery()` como `OracleQueryAdapter.execute()` cierran la conexión adquirida en `finally`, también si falla la ejecución. Un error de `close()` puede reemplazar el error de ejecución que estuviera propagándose.

## Herramientas MCP

Se utilizan a través del transporte compartido `POST /mcp`. El controlador crea un servidor por solicitud, habilita respuestas JSON y no genera IDs de sesión. `GET /mcp` y `DELETE /mcp` responden `405` con `Allow: POST`.

| Herramienta               | Argumentos                           | Contenido del resultado                                         |
| ------------------------- | ------------------------------------ | --------------------------------------------------------------- |
| `oracle_list_connections` | `{}`                                 | Array de `{ id, description, connectString, allowedSchemas? }`. |
| `oracle_list_schemas`     | `connectionId`                       | Array de `{ name }`.                                            |
| `oracle_list_tables`      | `connectionId`, `schema`             | Array de `{ name }`.                                            |
| `oracle_describe_table`   | `connectionId`, `schema`, `table`    | Array de definiciones de columnas.                              |
| `oracle_execute_query`    | `connectionId`, `sql`, `parameters?` | Objeto `{ rowCount, rows }`.                                    |

Los identificadores recibidos por las herramientas se validan con `z.string().trim().min(1)`. En la herramienta de ejecución, `sql` usa `z.string().min(1)`; la validación SQL posterior rechaza cadenas compuestas solo por espacios.

`parameters` es un array opcional de `string`, `number`, `boolean` o `null`. Se utiliza `[]` cuando se omite. Estos tipos describen el contrato público; su compatibilidad efectiva con un tipo SQL concreto depende del driver y la base de datos.

Todas las herramientas declaran `readOnlyHint: true`, `destructiveHint: false` e `idempotentHint: true`. Son anotaciones para el cliente, no controles de autorización ni garantías de ausencia de efectos laterales.

### Ejemplos de argumentos

Los siguientes objetos corresponden a los parámetros de una llamada MCP `tools/call`:

```json
{
  "name": "oracle_list_connections",
  "arguments": {}
}
```

```json
{
  "name": "oracle_list_schemas",
  "arguments": { "connectionId": "oracle-reporting" }
}
```

```json
{
  "name": "oracle_list_tables",
  "arguments": {
    "connectionId": "oracle-reporting",
    "schema": "APP"
  }
}
```

```json
{
  "name": "oracle_describe_table",
  "arguments": {
    "connectionId": "oracle-reporting",
    "schema": "APP",
    "table": "CUSTOMERS"
  }
}
```

Ejemplo de mensaje JSON-RPC para una consulta parametrizada, enviado por el cliente MCP después de su inicialización:

```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "method": "tools/call",
  "params": {
    "name": "oracle_execute_query",
    "arguments": {
      "connectionId": "oracle-reporting",
      "sql": "SELECT CUSTOMER_ID, NAME FROM APP.CUSTOMERS WHERE CUSTOMER_ID = :1",
      "parameters": [42]
    }
  }
}
```

La consulta usa binds posicionales `:1`, `:2`, etc. Los valores se entregan al driver por separado; el código no los concatena al SQL. No se ofrece un objeto de binds nombrados en la herramienta pública.

### Formato de respuesta

Las herramientas devuelven el resultado serializado como texto JSON dentro de `content`, sin un campo `structuredContent` propio. Ejemplo ilustrativo del resultado de ejecución, sin el envoltorio JSON-RPC:

```json
{
  "content": [
    {
      "type": "text",
      "text": "{\"rowCount\":1,\"rows\":[{\"CUSTOMER_ID\":42,\"NAME\":\"Example\"}]}"
    }
  ]
}
```

`rowCount` es la cantidad de filas efectivamente devueltas, no el total de coincidencias existentes en la base. Si el driver no devuelve `rows`, el resultado es `{ "rowCount": 0, "rows": [] }`. No hay paginación ni indicador de truncamiento.

## Consultas de metadatos

[`OracleMetadataAdapter`](../src/modules/oracle/infrastructure/adapters/oracle-metadata.adapter.ts) utiliza consultas fijas con binds nombrados:

| Operación       | Fuente            | Comportamiento                                                                                                             |
| --------------- | ----------------- | -------------------------------------------------------------------------------------------------------------------------- |
| Listar esquemas | `ALL_TABLES`      | Obtiene propietarios distintos, ordenados por `OWNER`. No representa todos los usuarios ni esquemas sin tablas accesibles. |
| Listar tablas   | `ALL_TABLES`      | Filtra `OWNER = :schema` y ordena por nombre. No consulta `ALL_VIEWS`.                                                     |
| Describir tabla | `ALL_TAB_COLUMNS` | Filtra propietario y tabla, ordenando por `COLUMN_ID`.                                                                     |

Los argumentos `schema` y `table` se convierten a mayúsculas para estas consultas. Por ello, la API no preserva nombres creados con identificadores entrecomillados y mezcla de mayúsculas y minúsculas.

### Esquemas permitidos por conexión

[`OracleSchemaAccessPolicy`](../src/modules/oracle/domain/policies/oracle-schema-access.policy.ts) compara los nombres sin distinguir mayúsculas y minúsculas. Cuando `allowedSchemas` contiene elementos:

- `listSchemas` filtra los propietarios devueltos por Oracle y conserva solo los permitidos.
- `listTables` y `describeTable` comprueban el esquema antes de ejecutar SQL. Si no está permitido, lanzan `OracleSchemaNotAllowedException` con el mensaje `Oracle schema is not allowed: <schema>`.
- La política se obtiene de la conexión solicitada; una lista no se comparte con las demás conexiones.

Si `allowedSchemas` está ausente o es `[]`, el adaptador no aplica esta política. Los nombres configurados se convierten a mayúsculas, pero no se recortan: escríbelos sin espacios exteriores. Las herramientas sí recortan los argumentos recibidos mediante Zod. Al invocar directamente el adaptador, este recorta el esquema para comprobar la política, pero sus binds solo lo convierten a mayúsculas.

El filtrado de `listSchemas` ocurre después del límite `ORACLE_MAX_ROWS`; por ello, un esquema permitido puede no aparecer si quedó fuera del conjunto recuperado. **La política no se aplica a `oracle_execute_query`** y no sustituye los permisos concedidos al usuario de Oracle.

### Definición de columnas

Una columna se representa así:

```json
{
  "name": "CUSTOMER_ID",
  "dataType": "NUMBER",
  "dataLength": 22,
  "precision": 10,
  "scale": 0,
  "nullable": false
}
```

`precision` y `scale` pueden ser `null`. `nullable` se calcula comparando `NULLABLE` con `Y`. El módulo no expone valores predeterminados, claves, índices ni comentarios de columnas.

## Política SQL y límites efectivos

[`ExecuteQueryUseCase`](../src/modules/oracle/application/use-cases/execute-query.use-case.ts) valida el SQL antes de delegar a `OracleQueryPort`.

[`OracleSqlValidatorAdapter`](../src/modules/oracle/infrastructure/adapters/oracle-sql-validator.adapter.ts) aplica estas reglas:

- Rechaza SQL vacío y cadenas de más de 16.384 unidades de longitud de JavaScript, incluyendo espacios y literales.
- Normaliza a mayúsculas para comprobar palabras clave; omite el contenido de literales con comillas simples y reconoce comillas escapadas mediante `''`.
- Exige que el texto normalizado comience por `SELECT` o `WITH`.
- Rechaza `;` fuera de literales, incluso como terminador de una única sentencia, y rechaza `@` para impedir enlaces de base de datos.
- Rechaza comentarios `--` y `/* ... */`, incluidos hints, identificadores con comillas dobles, literales alternativos `q'...'` y cadenas sin cerrar.
- Rechaza los tokens `INSERT`, `UPDATE`, `DELETE`, `MERGE`, `CREATE`, `ALTER`, `DROP`, `TRUNCATE`, `GRANT`, `REVOKE`, `COMMIT`, `ROLLBACK`, `SAVEPOINT`, `EXECUTE`, `EXEC`, `CALL`, `BEGIN`, `DECLARE`, `LOCK`, `INTO`, `NEXTVAL`, `FUNCTION` y `PROCEDURE`.
- Rechaza referencias detectadas a paquetes con prefijos `DBMS_` y `UTL_`. `FOR UPDATE` queda rechazado ya por el token `UPDATE`.

El SQL original se envía al adaptador; la normalización solo sirve para inspeccionarlo. El adaptador vuelve a comprobar que comience por `SELECT`, lo cual impide ejecutar CTE aunque hayan superado el primer validador.

Los límites actuales difieren según la ruta:

| Ruta                                                             | Máximo de filas                    | `callTimeout`                                     |
| ---------------------------------------------------------------- | ---------------------------------- | ------------------------------------------------- |
| Metadatos mediante `OracleService.executeQuery()`                | `ORACLE_MAX_ROWS`, por defecto 100 | `callTimeout` de la conexión                      |
| Consultas mediante `oracle_execute_query` y `OracleQueryAdapter` | **1000 fijo**                      | **30000 ms fijo**, reemplaza el valor configurado |

Ambas rutas usan `OUT_FORMAT_OBJECT` y `autoCommit: false`. El módulo no inicia explícitamente una transacción de solo lectura. `callTimeout` es una opción del driver; el módulo no implementa un temporizador adicional para limitar la duración total de la solicitud MCP. Los listados de metadatos también pueden truncarse por `ORACLE_MAX_ROWS`.

## Métricas de pools

[`OraclePoolMetricsCollectorAdapter`](../src/modules/oracle/infrastructure/adapters/oracle-pool-metrics-collector.adapter.ts) implementa [`MetricsCollectorPort`](../src/modules/metrics/application/ports/metrics-collector.port.ts) y utiliza `@MetricCollector()` para que `MetricsDiscoveryService` lo registre durante el arranque.

La lectura sigue el flujo `GET /metrics` → `MetricsController` → `GetMetricsUseCase` → `MetricsReaderPort` → `PrometheusMetricsReaderAdapter` → `MetricsService`. Este último invoca los recolectores antes de exportar el registro. El adaptador lector devuelve el contenido y su tipo MIME; el controlador los escribe en la respuesta HTTP. No existe un temporizador propio que ejecute periódicamente este recolector.

El recolector consulta `OracleService.getPoolMetrics()`, que lee las propiedades de los pools existentes sin adquirir conexiones ni ejecutar SQL. Publica los siguientes gauges con las etiquetas `engine="oracle"` y `connection_id="<id>"`:

| Métrica                      | Valor                                        |
| ---------------------------- | -------------------------------------------- |
| `db_pool_connections_open`   | Conexiones abiertas del pool.                |
| `db_pool_connections_in_use` | Conexiones en uso.                           |
| `db_pool_connections_idle`   | Conexiones abiertas menos conexiones en uso. |
| `db_pool_connections_min`    | Mínimo configurado del pool.                 |
| `db_pool_connections_max`    | Máximo configurado del pool.                 |

Las etiquetas no incluyen usuario, contraseña ni cadena de conexión. El recolector Oracle no publica una métrica de solicitudes en espera ni realiza una comprobación de salud de la base de datos.

## Errores y limitaciones conocidas

`oracle_execute_query` captura errores del caso de uso y devuelve `isError: true`. Para objetos `Error`, publica `error.message`; para otros rechazos utiliza `Unknown Oracle query error`. Las herramientas de metadatos propagan sus errores al SDK. El controlador HTTP tiene un manejo adicional de fallos de transporte con mensaje `Internal server error`.

| Situación                         | Comportamiento actual                                                                                                       |
| --------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| ID desconocido                    | `Oracle connection not found: <id>`.                                                                                        |
| ID duplicado en el arranque       | `Duplicate Oracle connection: <id>` y cierre de pools ya inicializados.                                                     |
| Esquema no permitido en metadatos | `Oracle schema is not allowed: <schema>` antes de consultar tablas o columnas.                                              |
| Esquemas en consultas libres      | `allowedSchemas` no se verifica en la ruta de ejecución de consultas.                                                       |
| Archivo ausente o JSON inválido   | Se propaga el error de lectura o parseo durante la construcción de `OracleConfig`.                                          |
| JSON incompleto o mal tipado      | No se rechaza de forma estructurada al cargarlo; puede fallar posteriormente al iterar o crear pools.                       |
| SQL mal formado                   | El validador no analiza la gramática completa; algunos errores llegan al driver.                                            |
| Funciones SQL                     | No existe lista de funciones permitidas. Una consulta que comienza con `SELECT` no garantiza ausencia de efectos laterales. |
| CTE                               | Aceptadas inicialmente por el validador, rechazadas por el adaptador de ejecución.                                          |
| Límites de ejecución              | La herramienta de consultas utiliza valores fijos, como se indica en la tabla anterior.                                     |
| Error con datos sensibles         | `error.message` se publica sin saneamiento en la herramienta de consultas.                                                  |

El catálogo omite los campos `user` y `password`, pero publica `connectString` y, si está definido, `allowedSchemas`. No hay autorización por identidad del cliente sobre `connectionId` en el módulo. El controlador MCP no declara guards de autenticación. Las credenciales de Oracle deben tener únicamente los permisos de lectura necesarios, y la protección del acceso al endpoint debe resolverse antes de exponerlo a clientes no confiables.

Estas limitaciones están documentadas y reproducidas, cuando corresponde, en el [informe de pruebas unitarias del 21 de diciembre de 2026](unit-test-review-2026-12-21.md). No se han corregido como parte de esta documentación.

## Pruebas y mantenimiento

Las pruebas están junto al código en `src/modules/oracle/**/*.spec.ts`. Cubren configuración, pools, liberación de recursos, validadores, políticas de esquemas, metadatos, métricas, casos de uso, composición de módulos, herramientas y ausencia de credenciales en el catálogo público. Simulan el driver y no se conectan a Oracle.

Las pruebas de `OraclePoolMetricsCollectorAdapter` comprueban las cinco métricas por conexión, la ausencia de credenciales en sus etiquetas, los pools vacíos, la actualización en cada lectura y la propagación de errores. La prueba compartida de [aislamiento de registros](../src/modules/postgresql/infrastructure/database/connection-registry-isolation.spec.ts) verifica que un mismo ID mantenga consultas, resultados y pools independientes, y que cerrar PostgreSQL no cierre Oracle.

La ejecución documentada el 21 de diciembre de 2026 alcanzó para Oracle 99,70 % de statements, 99,66 % de líneas, 100 % de funciones y 97,29 % de ramas. El validador SQL alcanzó 98,18 %, 98,11 %, 100 % y 94,87 %, respectivamente. Son resultados de esa ejecución; no implican que los defectos conocidos estén corregidos.

Desde la raíz del proyecto:

```bash
# Solo el módulo Oracle
pnpm test --runInBand src/modules/oracle

# Suite completa e informe de cobertura global
pnpm test:cov --runInBand

# Comprobación de tipos de las pruebas
pnpm exec tsc --noEmit --incremental false -p tsconfig.spec.json

# Compilación de la aplicación
pnpm build
```

En PowerShell puede utilizarse `pnpm.cmd` si la política de ejecución bloquea `pnpm.ps1`. La cobertura tiene umbrales globales: ejecutar solamente Oracle con cobertura no sirve para evaluar el cumplimiento del proyecto completo.

Las pruebas `it.failing` reproducen defectos conocidos: Jest las cuenta como aprobadas cuando falla la expectativa del comportamiento correcto. Deben convertirse en pruebas normales al corregir esos defectos. No sustituyen pruebas de integración de permisos reales, tipos de datos, timeouts efectivos y compatibilidad del driver con cada versión de Oracle.

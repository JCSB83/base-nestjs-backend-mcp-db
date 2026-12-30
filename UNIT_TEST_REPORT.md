# Informe de pruebas unitarias

Fecha: 27 de diciembre de 2026.

Se añadieron 19 archivos de pruebas para MySQL, se recuperaron o regeneraron 7 archivos de Oracle ausentes en el árbol de trabajo y se adaptaron 5 archivos existentes. No se modificó código de producción ni se instalaron dependencias. Las pruebas se ubican junto al código correspondiente y utilizan mocks para drivers, repositorios, servicios, archivos y herramientas MCP; no requieren servidores HTTP ni conexiones reales.

La arquitectura separa presentación MCP, casos de uso, puertos, políticas de dominio y adaptadores de infraestructura. Las pruebas verifican esas responsabilidades: delegación y errores en casos de uso, entradas y serialización en herramientas, límites y transacciones en adaptadores, y adquisición, liberación, aislamiento y métricas en servicios de base de datos.

## Validación final

| Comprobación | Resultado |
| --- | --- |
| `pnpm.cmd test --runInBand` | 666 pruebas: 665 exitosas, 1 fallida, 0 omitidas |
| Suites | 77: 76 exitosas, 1 fallida |
| `pnpm.cmd test:cov --runInBand` | Mismos resultados; todos los umbrales de cobertura cumplidos |
| `pnpm.cmd exec tsc --project tsconfig.spec.json --noEmit --incremental false` | Correcto, sin errores |
| Prettier sobre archivos de pruebas creados/adaptados | Correcto |
| `git diff --check -- jest.config.ts '*.spec.ts'` | Correcto |

Se utilizó `pnpm.cmd` porque PowerShell bloquea el lanzador `pnpm.ps1` por su política de ejecución. No se cambió esa política.

**La batería completa aún termina con código 1.** El único fallo es anterior a estos cambios: `src/main.spec.ts`, prueba `installs the configured application logger`. En `src/main.ts`, `configureLogger()` tiene comentadas la obtención del logger y la llamada a `app.useLogger()`. Se conservó la prueba y se reporta el defecto sin modificar producción. No hay fallos provocados por las pruebas añadidas o adaptadas.

Entre las 665 pruebas que Jest informa como exitosas hay **11 casos históricos `it.failing`** que comprueban defectos conocidos mediante fallos esperados. No equivalen a funcionalidades corregidas. Se conservaron esos casos existentes o recuperados del historial; no se transformó el fallo del logger en un fallo esperado ni se agregaron `.skip`. La antigua prueba de CTE de PostgreSQL pasó a ser una prueba ordinaria porque el adaptador actual delega la validación y ya admite ese flujo.

La ejecución inicial tenía 6 suites fallidas y 45 exitosas; 394 pruebas exitosas y 2 fallidas, además de suites que no podían compilar o cargar. Las adaptaciones resuelven las firmas desactualizadas, el acceso anterior a métodos ahora privados, el mock faltante del módulo MySQL y el valor predeterminado nuevo de `ORACLE_CALLTIMEOUT`.

## Cobertura final

| Métrica | Cubierto / total | Cobertura | Umbral existente |
| --- | --- | --- | --- |
| Líneas | 1388 / 1394 | 99,56 % | 90 % |
| Funciones | 340 / 340 | 100 % | 90 % |
| Ramas | 378 / 391 | 96,67 % | 80 % |
| Sentencias | 1553 / 1559 | 99,61 % | 90 % |

En `jest.config.ts` se excluyeron solamente directorios que actualmente contienen modelos y tipos declarativos, puertos abstractos sin implementación y contratos. Se mantuvieron los umbrales. No se excluyeron servicios, adaptadores, políticas, excepciones, configuración ejecutable ni módulos con fábricas o métodos de inicialización.

Artefactos locales:

- `coverage/index.html`: informe navegable por archivo y rama.
- `coverage/coverage-summary.json`: porcentajes y cantidades.
- `coverage/coverage-final.json`: detalle de instrumentación.
- `coverage/unit-test-results.json`: resultados completos de Jest.
- `unit-test-results.log` y `unit-coverage-results.log`: salidas de las ejecuciones finales.

## Archivos creados: MySQL (19)

- `src/modules/mysql/mysql.config.spec.ts`
- `src/modules/mysql/mysql.module.spec.ts`
- `src/modules/mysql/application/use-cases/describe-table.use-case.spec.ts`
- `src/modules/mysql/application/use-cases/execute-query.use-case.spec.ts`
- `src/modules/mysql/application/use-cases/list-connections.use-case.spec.ts`
- `src/modules/mysql/application/use-cases/list-schemas.use-case.spec.ts`
- `src/modules/mysql/application/use-cases/list-tables.use-case.spec.ts`
- `src/modules/mysql/domain/exceptions/mysql-schema-not-allowed.exception.spec.ts`
- `src/modules/mysql/domain/policies/mysql-schema-access.policy.spec.ts`
- `src/modules/mysql/infrastructure/adapters/mysql-metadata.adapter.spec.ts`
- `src/modules/mysql/infrastructure/adapters/mysql-pool-metrics-collector.adapter.spec.ts`
- `src/modules/mysql/infrastructure/adapters/mysql-query.adapter.spec.ts`
- `src/modules/mysql/infrastructure/adapters/mysql-sql-validator.adapter.spec.ts`
- `src/modules/mysql/infrastructure/database/mysql.service.spec.ts`
- `src/modules/mysql/presentation/mcp/tools/mysql-describe-table.tool.spec.ts`
- `src/modules/mysql/presentation/mcp/tools/mysql-execute-query.tool.spec.ts`
- `src/modules/mysql/presentation/mcp/tools/mysql-list-connections.tool.spec.ts`
- `src/modules/mysql/presentation/mcp/tools/mysql-list-schemas.tool.spec.ts`
- `src/modules/mysql/presentation/mcp/tools/mysql-list-tables.tool.spec.ts`

## Archivos recuperados o regenerados: Oracle (7)

Estaban eliminados localmente al comenzar. Se reutilizaron los casos pertinentes del historial para evitar duplicarlos, adaptando las interfaces actuales cuando correspondía. Los archivos recuperados sin cambios funcionales pueden no aparecer en `git diff` respecto de HEAD.

- `src/modules/oracle/oracle.config.spec.ts`: incluye el getter y la validación de `ORACLE_CALLTIMEOUT`.
- `src/modules/oracle/oracle.module.spec.ts`
- `src/modules/oracle/infrastructure/adapters/oracle-metadata.adapter.spec.ts`
- `src/modules/oracle/infrastructure/adapters/oracle-pool-metrics-collector.adapter.spec.ts`
- `src/modules/oracle/infrastructure/adapters/oracle-query.adapter.spec.ts`: regenerado para la configuración, el validador y `withConnection` actuales.
- `src/modules/oracle/infrastructure/adapters/oracle-sql-validator.adapter.spec.ts`
- `src/modules/oracle/infrastructure/database/oracle.service.spec.ts`: adaptado para comprobar adquisición mediante la API pública `withConnection`.

Se mantuvo la eliminación local previa de `oracle-query-schema-access.spec.ts`. No se eliminó ninguna prueba presente al comenzar.

## Archivos existentes modificados (5)

- `src/app.config.module.spec.ts`
- `src/app.module.spec.ts`
- `src/modules/postgresql/infrastructure/adapters/postgresql-query.adapter.spec.ts`
- `src/modules/postgresql/infrastructure/adapters/postgresql-query-schema-access.spec.ts`
- `src/modules/postgresql/infrastructure/database/postgresql.service.spec.ts`

Además se ajustó únicamente el alcance declarativo de cobertura en `jest.config.ts` y se añadió este informe. Los cambios previos en producción, configuración de conexiones, dependencias y lockfile se conservaron.

## Cobertura pendiente

No quedan funciones enteras sin ejecutar. Permanecen seis sentencias sin cobertura y trece ramas en los siguientes puntos:

- `MetricsService`: alternativas defensivas `?? []` cuando existe una métrica pero falta su registro interno de etiquetas. La API pública mantiene ambos registros juntos.
- `MysqlSqlValidatorAdapter.inspectNode()`: rechazo de tipos de escritura anidados; las consultas válidas del parser utilizadas no generan esa combinación tras validar la sentencia principal.
- `MysqlSqlValidatorAdapter.extractFunctionName()`: nombres ausentes o estructuras de AST no producidas por las consultas soportadas; también quedan alternativas defensivas relacionadas con esas estructuras.
- `MysqlService.getPoolState()`: error por ausencia del estado de un pool ya registrado. La inicialización normal registra ambos elementos juntos.
- `OracleSqlValidatorAdapter.validate()`: rechazo específico `FOR UPDATE`, precedido por el rechazo del token `UPDATE`, y alternativa defensiva de ausencia de tokens.
- `PostgresqlSqlValidatorAdapter.validateFunction()`: rechazo de una estructura de función inválida antes de comprobar su nombre; el parser no produjo esa estructura con los casos válidos probados.

No se manipularon campos privados ni se fabricaron AST imposibles únicamente para alcanzar el 100 %.

## Problemas encontrados y recomendaciones

1. **Logger de arranque desactivado:** explica el único fallo real de Jest. Revisar `configureLogger()` en una modificación de producción autorizada.
2. **MySQL cambia la capitalización de esquemas al listar tablas:** `listTables()` aplica `toUpperCase()` y después compara con `BINARY table_schema = ?`. La política es sensible a mayúsculas. Un esquema permitido `app` puede rechazarse como `APP` o no devolver tablas. Unificar la normalización con `describeTable()` y la política cuando se autorice corregir producción.
3. **Liberación asíncrona de Oracle:** `withConnection()` llama a `releaseConnection()`, que invoca `connection.close()` sin esperar ni gestionar su promesa. Puede completarse la operación antes de liberar la conexión y quedar un rechazo sin gestionar. Hacer explícito y comprobable el contrato asíncrono de liberación.
4. **Rollback fallido en PostgreSQL:** el adaptador conserva el error inicial, pero la ruta actual devuelve el cliente al pool mediante `release()` sin marcarlo como defectuoso. Revisar un contrato de liberación que permita descartar conexiones cuyo rollback falla.
5. **Configuración MySQL incompleta en la composición global:** `AppConfigModule` combina los esquemas de aplicación, PostgreSQL y Oracle, pero no el de MySQL. `MysqlConfig.queryTimeout` no se usa en la ejecución de consultas y la herramienta anuncia límites de tiempo. Revisar composición de configuración y aplicación efectiva del timeout. El esquema MySQL se exporta además con el nombre `postgresqlConfigSchema`.
6. **Contratos MySQL copiados de PostgreSQL:** `ListConnectionsUseCase` declara `PostgreSQLConnectionInfo[]`; la descripción de parámetros de `MysqlExecuteQueryTool` menciona `$1, $2` mientras el driver utiliza `?`. Corregir tipos y documentación en una tarea de producción.
7. **Restricciones de esquemas en consultas SQL:** los adaptadores de consultas no aplican por sí mismos la lista de esquemas permitidos a los objetos referenciados en SQL. El caso histórico `[SCHEMA-02]` de PostgreSQL sigue documentando esta limitación. Revisar también Oracle y MySQL; la cobertura alta no demuestra aislamiento de datos.
8. **Defectos históricos documentados por fallos esperados:** validación insuficiente del archivo de conexiones `[CFG-01]`, filtrado de esquemas PostgreSQL `[SCHEMA-01]`, sintaxis y funciones permitidas en Oracle `[SQL-01/02]` y propagación de detalles de errores MCP `[MCP-01]`.

Para mejorar la capacidad de prueba, mantener puertos explícitos para adquisición y liberación de conexiones, definir una única responsabilidad de validación por capa y precisar las políticas de normalización y timeout. Los casos de error de liberación, cancelación y rollback merecen contratos públicos verificables sin acceder a campos privados. Estas recomendaciones no se implementaron en producción.

El chequeo global `git diff --check` detecta espacios finales en cambios de producción ya existentes. El chequeo restringido a las pruebas y a la configuración Jest modificadas pasa; no se alteró producción para corregir formato.

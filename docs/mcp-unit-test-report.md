# Informe de pruebas unitarias MCP

Fecha: 19 de diciembre de 2026. Resultado del árbol de trabajo actual; no se ejecutó commit ni push.

**Jest termina correctamente, pero existen 16 regresiones de defectos conocidos declaradas con `it.failing`. No equivalen a requisitos satisfechos ni a una aprobación de seguridad para producción.** Estas pruebas ejecutan la expectativa correcta y Jest las cuenta como aprobadas porque esa expectativa falla. Cuando se corrija cada defecto, la prueba alertará de un éxito inesperado y deberá convertirse en `it`.

## Alcance y arquitectura

- Arquitectura por motor: modelos de dominio; puertos y casos de uso de aplicación; adaptadores SQL y metadatos, servicios de pools; herramientas MCP de presentación. MCP utiliza descubrimiento por decorador y transporte HTTP sin sesiones.
- No existe un Connection Registry central: cada servicio mantiene su propio Map de pools. Se prueban alta, resolución por connectionId, duplicados, IDs desconocidos, pools independientes y catálogos públicos.
- Se conserva la convención establecida de pruebas junto a src. Los nuevos títulos están en inglés y separan preparación, ejecución y aserciones. Las pruebas parametrizadas agrupan contratos equivalentes.
- Drivers pg/oracledb, SDK de transporte, configuración de entorno y lecturas de archivos se simulan según el límite de cada unidad. Se usan Joi, Zod y el parser SQL reales para verificar sus reglas locales. No se abrieron conexiones ni servidores reales.
- No se añadieron dependencias, no se cambió código productivo ni umbrales/exclusiones de cobertura. Los cambios productivos que ya estaban en el árbol de trabajo pertenecen al estado inicial.
- tsconfig.spec.json incorpora ignoreDeprecations: "6.0" para permitir la verificación con TypeScript 6 manteniendo la resolución CommonJS existente. No afecta la compilación productiva.

## Resultados

- 30 archivos de pruebas nuevos, con 302 casos; una regresión adicional en main.spec.ts: **303 pruebas añadidas**.
- 49 suites aprobadas; 462 pruebas ejecutadas; 0 fallos inesperados; 0 pendientes.
- 446 casos normales aprobados y 16 regresiones esperadas de defectos conocidos. Los 462 aprobados que informa Jest incluyen ambas categorías.
- Estado inicial: 3 suites fallaban (6 casos fallidos y una suite que no cargaba). Se actualizaron expectativas obsoletas de configuración y aislamiento de Oracle; el logger desactivado se conserva como defecto BOOT-01.

## Cobertura

No se excluyeron archivos relevantes para alcanzar los objetivos. Métricas calculadas sobre todos los archivos incluidos por la configuración existente.

| Ámbito | Statements | Lines | Functions | Branches |
|---|---:|---:|---:|---:|
| Global | 99.8 % | 99.78 % | 100 % | 97.93 % |
| app / bootstrap | 100.00 % | 100.00 % | 100.00 % | 100.00 % |
| health | 100.00 % | 100.00 % | 100.00 % | 100.00 % |
| mcp | 100.00 % | 100.00 % | 100.00 % | 100.00 % |
| metrics | 100.00 % | 100.00 % | 100.00 % | 90.48 % |
| oracle | 99.64 % | 99.59 % | 100.00 % | 96.67 % |
| postgresql | 99.62 % | 99.57 % | 100.00 % | 98.00 % |
| shared | 100.00 % | 100.00 % | 100.00 % | 100.00 % |
| oracle-sql-validator.adapter.ts | 98.18 % | 98.11 % | 100 % | 94.87 % |
| postgresql-sql-validator.adapter.ts | 97.56 % | 97.43 % | 100 % | 97.14 % |

Los dos puntos de código sin cubrir son la defensa contra un nodo de función inválido que el parser PostgreSQL real no emite, y el error específico de bloqueo Oracle, precedido por el rechazo del token UPDATE. No se manipularon métodos privados ni el AST para inflar cobertura. Las ramas restantes incluyen rutas equivalentes/inaccesibles y dos ramas previas de metrics.service.ts.

## Verificación ejecutada

| Comprobación | Resultado |
|---|---|
| pnpm test --runInBand | Ejecutado durante la revisión; ejecución final completa incluida en test:cov |
| pnpm test:cov --runInBand (JSON, LCOV y resumen) | 49 suites / 462 pruebas; umbrales 90/90/90/80 superados |
| ESLint de pruebas nuevas/modificadas | 0 errores, 0 advertencias |
| pnpm lint --no-fix --format json --output-file coverage/eslint-all.json | 1.390 errores y 1 advertencia preexistentes; 1.365 son prettier/prettier |
| pnpm exec tsc --noEmit --incremental false -p tsconfig.spec.json | Correcto |
| pnpm exec tsc --noEmit --incremental false -p tsconfig.build.json | Correcto |
| pnpm build | Correcto |
| pnpm exec knip --reporter json | Detecta 5 candidatas a dependencias sin uso |

En PowerShell se usó pnpm.cmd. El script lint incluye --fix; se añadió --no-fix para evitar reescribir código productivo ajeno a esta tarea. Solo se aplicó autofix a archivos de pruebas. No se encontró configuración de SonarQube ni se ejecutó un análisis remoto: no se afirma aprobación de su quality gate.

Knip señala jose, @eslint/eslintrc, @types/supertest, source-map-support y supertest. Son candidatas para revisión manual; algunas podrían servir para pruebas e2e o herramientas futuras. No se eliminaron automáticamente.

## Defectos funcionales y riesgos detectados

| ID | Evidencia y efecto | Prioridad / recomendación |
|---|---|---|
| PG-01 | PostgreSQLService.ping y executeQuery adquieren clientes y nunca llaman release, también al fallar. Afecta al arranque y a consultas de metadatos. Tres regresiones reproducen el problema. | Alta: liberar mediante finally para evitar agotamiento del pool. |
| SQL-01 | OracleSqlValidatorAdapter acepta SELECT FROM: verifica tokens, no sintaxis. | Media: validar la gramática admitida; el driver no debe ser el primer control sintáctico. |
| SQL-02 | Oracle acepta llamadas como app.mutate_data(1) sin lista de funciones permitidas. SELECT por sí solo no demuestra ausencia de efectos laterales de una función. | Alta: restringir funciones y permisos del usuario de BD. La prueba demuestra aceptación, no ejecución de una función real. |
| SQL-03 | Ambos validadores aceptan CTE, pero los adaptadores de ejecución los rechazan por exigir SELECT en el nivel superior. PostgreSQL también restringe UNION en su segundo validador, según inspección. | Media: unificar contratos entre validación y ejecución. |
| ORA-01 | OracleQueryAdapter reemplaza callTimeout por 30000 y usa maxRows=1000, ignorando los límites configurados utilizados por OracleService. La regresión prueba el timeout; el límite se confirma por aserción de opciones e inspección. | Alta para controles de recursos: respetar la configuración por conexión y global. |
| CFG-01 | El JSON de conexiones se convierte mediante aserciones de tipo sin validación runtime: motor ausente, objeto en vez de array y conexiones incompletas se aceptan en el constructor. Seis regresiones lo reproducen. | Alta: validar estructura, campos, límites y relaciones min/max antes de crear pools. |
| MCP-01 | oracle_execute_query devuelve Error.message directamente. Una dependencia que incluya credenciales o diagnósticos privados los expone al cliente. | Alta: mensajes públicos saneados y diagnósticos internos separados. |
| BOOT-01 | configureLogger está vacío/comentado; no instala el logger configurado aunque el arranque usa bufferLogs. | Media: revisar la intención del cambio productivo y restaurar el contrato si corresponde. |

Observaciones adicionales: no hay política de esquemas permitidos en los validadores actuales. Las consultas pueden referenciar cualquier esquema autorizado al usuario de BD; los filtros de listado no equivalen a autorización. Las herramientas de catálogo eliminan user/password en ambos motores, comprobado a través de servicio, adaptador, caso de uso y respuesta MCP. Esto no garantiza el saneamiento de todos los errores ni del contenido de tablas consultadas.

## Cobertura funcional y pendientes

- Cubiertos: registro por motor, credenciales del catálogo, pools múltiples y cierre, ping y ejecución con errores; validadores y límites de longitud; consultas parametrizadas, SELECT/JOIN/subconsultas/CTE, comentarios, mayúsculas y operaciones prohibidas; delegación y excepciones de todos los casos de uso; mapeo de metadatos y binds; herramientas Zod, respuesta MCP, descubrimiento y HTTP; configuración y composición de módulos NestJS.
- Pendientes de pruebas de integración separadas: compatibilidad real de tipos/binds con versiones de Oracle y PostgreSQL, cancelación efectiva por timeout, transacciones y efectos laterales de funciones, concurrencia y saturación de pools, permisos reales y cliente MCP de extremo a extremo. Se excluyeron de esta ejecución para cumplir la prohibición de conexiones reales.
- Pendientes de política/implementación: lista de funciones Oracle, autorización de esquemas y validación completa del documento de conexiones. Las regresiones conocidas deben convertirse en pruebas normales cuando se aprueben las correcciones productivas.
- No se demuestra seguridad absoluta con cobertura. Resolver primero fugas de clientes, exposición de errores y controles SQL; después normalizar el lint existente y revisar las dependencias señaladas.

## Archivos de esta tarea

Pruebas nuevas:

- [src/modules/mcp/infrastructure/services/mcp-discovery.service.spec.ts](../src/modules/mcp/infrastructure/services/mcp-discovery.service.spec.ts)
- [src/modules/mcp/infrastructure/services/mcp-server.service.spec.ts](../src/modules/mcp/infrastructure/services/mcp-server.service.spec.ts)
- [src/modules/mcp/mcp.module.spec.ts](../src/modules/mcp/mcp.module.spec.ts)
- [src/modules/mcp/presentation/controllers/mcp.controller.spec.ts](../src/modules/mcp/presentation/controllers/mcp.controller.spec.ts)
- [src/modules/oracle/application/use-cases/describe-table.use-case.spec.ts](../src/modules/oracle/application/use-cases/describe-table.use-case.spec.ts)
- [src/modules/oracle/application/use-cases/execute-query.use-case.spec.ts](../src/modules/oracle/application/use-cases/execute-query.use-case.spec.ts)
- [src/modules/oracle/application/use-cases/list-connections.use-case.spec.ts](../src/modules/oracle/application/use-cases/list-connections.use-case.spec.ts)
- [src/modules/oracle/application/use-cases/list-schemas.use-case.spec.ts](../src/modules/oracle/application/use-cases/list-schemas.use-case.spec.ts)
- [src/modules/oracle/application/use-cases/list-tables.use-case.spec.ts](../src/modules/oracle/application/use-cases/list-tables.use-case.spec.ts)
- [src/modules/oracle/infrastructure/adapters/oracle-metadata.adapter.spec.ts](../src/modules/oracle/infrastructure/adapters/oracle-metadata.adapter.spec.ts)
- [src/modules/oracle/infrastructure/adapters/oracle-query.adapter.spec.ts](../src/modules/oracle/infrastructure/adapters/oracle-query.adapter.spec.ts)
- [src/modules/oracle/infrastructure/adapters/oracle-sql-validator.adapter.spec.ts](../src/modules/oracle/infrastructure/adapters/oracle-sql-validator.adapter.spec.ts)
- [src/modules/oracle/infrastructure/database/oracle.service.spec.ts](../src/modules/oracle/infrastructure/database/oracle.service.spec.ts)
- [src/modules/oracle/oracle.config.spec.ts](../src/modules/oracle/oracle.config.spec.ts)
- [src/modules/oracle/oracle.module.spec.ts](../src/modules/oracle/oracle.module.spec.ts)
- [src/modules/oracle/presentation/mcp/tools/oracle-connection-privacy.spec.ts](../src/modules/oracle/presentation/mcp/tools/oracle-connection-privacy.spec.ts)
- [src/modules/oracle/presentation/mcp/tools/oracle-tools.spec.ts](../src/modules/oracle/presentation/mcp/tools/oracle-tools.spec.ts)
- [src/modules/postgresql/application/use-cases/describe-table.use-case.spec.ts](../src/modules/postgresql/application/use-cases/describe-table.use-case.spec.ts)
- [src/modules/postgresql/application/use-cases/execute-query.use-case.spec.ts](../src/modules/postgresql/application/use-cases/execute-query.use-case.spec.ts)
- [src/modules/postgresql/application/use-cases/list-connections.use-case.spec.ts](../src/modules/postgresql/application/use-cases/list-connections.use-case.spec.ts)
- [src/modules/postgresql/application/use-cases/list-schemas.use-case.spec.ts](../src/modules/postgresql/application/use-cases/list-schemas.use-case.spec.ts)
- [src/modules/postgresql/application/use-cases/list-tables.use-case.spec.ts](../src/modules/postgresql/application/use-cases/list-tables.use-case.spec.ts)
- [src/modules/postgresql/infrastructure/adapters/postgresql-metadata.adapter.spec.ts](../src/modules/postgresql/infrastructure/adapters/postgresql-metadata.adapter.spec.ts)
- [src/modules/postgresql/infrastructure/adapters/postgresql-query.adapter.spec.ts](../src/modules/postgresql/infrastructure/adapters/postgresql-query.adapter.spec.ts)
- [src/modules/postgresql/infrastructure/adapters/postgresql-sql-validator.adapter.spec.ts](../src/modules/postgresql/infrastructure/adapters/postgresql-sql-validator.adapter.spec.ts)
- [src/modules/postgresql/infrastructure/database/postgresql.service.spec.ts](../src/modules/postgresql/infrastructure/database/postgresql.service.spec.ts)
- [src/modules/postgresql/postgresql.config.spec.ts](../src/modules/postgresql/postgresql.config.spec.ts)
- [src/modules/postgresql/postgresql.module.spec.ts](../src/modules/postgresql/postgresql.module.spec.ts)
- [src/modules/postgresql/presentation/mcp/tools/postgresql-connection-privacy.spec.ts](../src/modules/postgresql/presentation/mcp/tools/postgresql-connection-privacy.spec.ts)
- [src/modules/postgresql/presentation/mcp/tools/postgresql-tools.spec.ts](../src/modules/postgresql/presentation/mcp/tools/postgresql-tools.spec.ts)

Archivos existentes modificados:

- [src/app.config.module.spec.ts](../src/app.config.module.spec.ts): configuración actual de múltiples motores y errores agregados.
- [src/app.module.spec.ts](../src/app.module.spec.ts): mock del módulo Oracle.
- [src/main.spec.ts](../src/main.spec.ts): separación de la regresión conocida del logger.
- [tsconfig.spec.json](../tsconfig.spec.json): compatibilidad del chequeo TypeScript 6.

Documento nuevo: docs/mcp-unit-test-report.md (este informe).

## Artefactos locales

- [Resumen de cobertura](../coverage/coverage-summary.json).
- [Informe HTML de cobertura](../coverage/lcov-report/index.html).
- [LCOV](../coverage/lcov.info).
- [Resultados Jest](../coverage/unit-results.json).
- [ESLint global](../coverage/eslint-all.json) y [ESLint de pruebas](../coverage/eslint-new.json).
- [Auditoría de dependencias](../coverage/dependency-audit.json).

coverage/ está ignorado por Git y se regenera con los comandos anteriores. Los informes anteriores de noviembre en docs/unit-test-audit.md y docs/unit-test-results.md describen otro estado del proyecto; este documento corresponde a la revisión actual.

## Regresiones esperadas ejecutadas

- bootstrap installs the configured application logger [BOOT-01]
- Oracle MCP tools query parameters does not expose sensitive database error details [MCP-01]
- OracleConfig rejects incomplete connection configuration at construction [CFG-01]: {}
- OracleConfig rejects incomplete connection configuration at construction [CFG-01]: {"oracle":{}}
- OracleConfig rejects incomplete connection configuration at construction [CFG-01]: {"oracle":[{"id":"incomplete"}]}
- PostgreSQLQueryAdapter executes a CTE accepted by the SQL validator [SQL-03]
- PostgreSQLConfig rejects incomplete connection configuration at construction [CFG-01]: {}
- PostgreSQLConfig rejects incomplete connection configuration at construction [CFG-01]: {"postgresql":{}}
- PostgreSQLConfig rejects incomplete connection configuration at construction [CFG-01]: {"postgresql":[{"id":"incomplete"}]}
- OracleSqlValidatorAdapter rejects syntactically invalid SELECT statements [SQL-01]
- OracleSqlValidatorAdapter rejects functions outside a read-only allowlist [SQL-02]
- PostgreSQLService connection registry releases the client after startup ping [PG-01]
- PostgreSQLService connection registry releases query clients even on error=false [PG-01]
- PostgreSQLService connection registry releases query clients even on error=true [PG-01]
- OracleQueryAdapter preserves the configured connection timeout [ORA-01]
- OracleQueryAdapter executes a CTE accepted by the SQL validator [SQL-03]

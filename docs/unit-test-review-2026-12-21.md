# Revisión de pruebas unitarias — 21 de diciembre de 2026

## Alcance y resultado

Se revisaron los módulos PostgreSQL, Oracle, MCP, métricas, configuración, arranque, salud y servicios compartidos. La arquitectura separa dominio, aplicación, infraestructura y presentación; NestJS compone los puertos y casos de uso. Se conservó la convención existente de Jest con archivos `*.spec.ts` junto al código en `src`, alias de TypeScript y transformación mediante `ts-jest`.

La ejecución inicial tenía 49 suites aprobadas, una suite que no compilaba y 509 casos ejecutados. La prueba del recolector PostgreSQL importaba el nombre anterior de la clase. Las pruebas de métricas no acompañaban su nueva distribución por capas. La cobertura inicial era 90,11 % statements, 89,22 % líneas, 89,41 % funciones y 85,51 % ramas.

La ejecución final terminó con **59 suites y 554 casos aprobados por Jest, cero fallos inesperados y cero casos omitidos**. De esos casos, **15 son `it.failing` preexistentes**: reproducen defectos conocidos y Jest los considera aprobados cuando falla la expectativa del comportamiento deseado. Por tanto, hay **539 casos normales aprobados y 15 defectos reproducidos**, no 554 comportamientos correctos.

Se incorporaron o recuperaron 41 casos ejecutables y se repararon los cuatro casos de la suite PostgreSQL que no compilaba. Los 41 comprenden 16 casos recuperados de las pruebas anteriores de servicio, middleware y módulo de métricas, más 25 casos nuevos o adaptados al flujo actual. No se modificaron archivos productivos, dependencias, umbrales ni exclusiones de cobertura. No se establecieron conexiones reales a bases de datos ni se realizó commit o push.

## Archivos de pruebas creados o recuperados

Rutas relativas a la raíz del repositorio:

| Archivo                                                                                    | Casos | Cobertura funcional                                                                                                                                  |
| ------------------------------------------------------------------------------------------ | ----: | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/modules/metrics/application/use-cases/get-metrics-use-case.spec.ts`                   |     2 | Delegación al puerto y propagación de errores.                                                                                                       |
| `src/modules/metrics/infrastructure/adapters/prometheus-metrics-reader.adapter.spec.ts`    |     4 | Contenido vacío o poblado, tipo MIME y errores de ambas dependencias.                                                                                |
| `src/modules/metrics/infrastructure/services/metrics-discovery.service.spec.ts`            |     5 | Descubrimiento, exclusión de proveedores ajenos y rechazo de recolectores inválidos.                                                                 |
| `src/modules/metrics/infrastructure/services/metrics.service.spec.ts`                      |    13 | Registro simulado, contadores, histogramas, gauges, etiquetas, registro y retiro de recolectores y errores. Ocho casos recuperados y cinco añadidos. |
| `src/modules/metrics/infrastructure/middleware/metrics.middleware.spec.ts`                 |     6 | Duración, rutas, abortos, eventos duplicados y errores de instrumentación; casos recuperados en su ubicación actual.                                 |
| `src/modules/metrics/presentation/controllers/metrics.controller.spec.ts`                  |     3 | Respuesta del nuevo caso de uso, errores de lectura y escritura de cabeceras, mensaje público genérico.                                              |
| `src/modules/metrics/metrics.module.spec.ts`                                               |     3 | Exclusión de middleware, inicialización y composición real del caso de uso con dependencias simuladas. Dos casos recuperados y uno añadido.          |
| `src/modules/oracle/infrastructure/adapters/oracle-pool-metrics-collector.adapter.spec.ts` |     4 | Métricas por conexión, ausencia de credenciales en etiquetas, pools vacíos, actualización y errores.                                                 |
| `src/modules/postgresql/infrastructure/database/connection-registry-isolation.spec.ts`     |     1 | Mismo ID en ambos motores, consultas y parámetros independientes, catálogos sin credenciales y cierre separado.                                      |

Archivo existente modificado: `src/modules/postgresql/infrastructure/adapters/postgresql-pool-metrics.collector.spec.ts`; se actualizó la referencia a `PostgreSQLPoolMetricsCollectorAdapter` y se recuperó la ejecución de sus cuatro casos.

Documentación: este informe y la actualización solicitada de [postgresql.md](postgresql.md). Los cambios ajenos ya presentes en el árbol de trabajo se conservaron.

## Cobertura

Cobertura global generada por Jest sin excluir archivos adicionales. Los valores por módulo se agregan sumando elementos cubiertos y totales; no son promedios de porcentajes por archivo. Porcentajes truncados a dos decimales.

| Alcance                               | Statements |  Líneas | Funciones |   Ramas |
| ------------------------------------- | ---------: | ------: | --------: | ------: |
| Global                                |    99,83 % | 99,81 % |     100 % | 97,93 % |
| Oracle                                |    99,70 % | 99,66 % |     100 % | 97,29 % |
| PostgreSQL                            |    99,68 % | 99,64 % |     100 % | 98,48 % |
| MCP                                   |      100 % |   100 % |     100 % |   100 % |
| Métricas                              |      100 % |   100 % |     100 % | 92,30 % |
| Salud                                 |      100 % |   100 % |     100 % |   100 % |
| Compartidos                           |      100 % |   100 % |     100 % |   100 % |
| Configuración y arranque (`src` raíz) |      100 % |   100 % |     100 % |   100 % |
| Validador SQL Oracle                  |    98,18 % | 98,11 % |     100 % | 94,87 % |
| Validador SQL PostgreSQL              |    97,56 % | 97,43 % |     100 % | 97,14 % |

Los validadores ya cuentan con casos para SELECT, parámetros, JOIN, subconsultas, CTE, operaciones de escritura, funciones, comentarios, literales, mayúsculas y límites de longitud. Se conservaron los análisis reales de SQL; se simularon los drivers, la lectura de configuración y las demás dependencias externas. No se añadieron AST artificiales ni se alteró estado privado para alcanzar porcentajes redondos.

Artefactos locales generados en `coverage`: `unit-results.json`, `coverage-final.json`, `coverage-summary.json`, `lcov.info`, `lcov-report/index.html`, `lint-tests.json`, `lint-project.json` y `dependencies.json`. Pueden estar ignorados por Git; este informe conserva los resultados principales.

## Validaciones ejecutadas

| Comando                                                                                                                                                                                    | Resultado                                                                                                                                                    |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `pnpm.cmd test:cov --runInBand --json --outputFile=coverage/unit-results.json --coverageReporters=json --coverageReporters=json-summary --coverageReporters=lcov --coverageReporters=text` | Código 0; 59 suites y 554 casos, con las 15 fallas esperadas explicadas arriba.                                                                              |
| `pnpm.cmd exec eslint` sobre los diez archivos de pruebas intervenidos                                                                                                                     | Cero errores y cero advertencias.                                                                                                                            |
| `pnpm.cmd run lint --no-fix -f json -o coverage/lint-project.json`                                                                                                                         | Código 1: 1843 errores y una advertencia globales. 1819 errores corresponden a Prettier. Se desactivó `--fix` para no reformatear ni modificar código ajeno. |
| `pnpm.cmd exec tsc --noEmit --incremental false -p tsconfig.spec.json`                                                                                                                     | Correcto.                                                                                                                                                    |
| `pnpm.cmd exec tsc --noEmit --incremental false -p tsconfig.build.json`                                                                                                                    | Correcto.                                                                                                                                                    |
| `pnpm.cmd build`                                                                                                                                                                           | Correcto.                                                                                                                                                    |
| `pnpm.cmd exec knip --dependencies --reporter json`                                                                                                                                        | Detecta candidatos sin uso; no se eliminaron dependencias.                                                                                                   |

Los demás errores globales de ESLint incluyen acceso o asignación inseguros, funciones async sin await, variables sin uso, comparación de enum y retorno inseguro. La advertencia corresponde a una promesa sin manejar. El proyecto no está listo para un control que exija ESLint global limpio. No se ejecutó un análisis de servidor SonarQube ni se afirma que su quality gate esté aprobado.

Knip identifica `jose` y las dependencias de desarrollo `@eslint/eslintrc`, `@types/supertest`, `source-map-support` y `supertest` como candidatos sin referencias. Debe confirmarse su uso en herramientas o pruebas externas antes de retirarlos. No hay dependencias nuevas introducidas por estas pruebas.

## Defectos funcionales y riesgos pendientes

| Identificador | Casos esperados fallidos | Hallazgo                                                                                                             |
| ------------- | -----------------------: | -------------------------------------------------------------------------------------------------------------------- |
| SCHEMA-01     |                        1 | PostgreSQL construye la política en `listSchemas`, pero no filtra la respuesta.                                      |
| SCHEMA-02     |                        2 | Las consultas libres Oracle y PostgreSQL no aplican `allowedSchemas`.                                                |
| SQL-01        |                        1 | El validador Oracle acepta SQL sintácticamente inválido, por ejemplo `SELECT FROM`.                                  |
| SQL-02        |                        1 | Oracle no limita las funciones mediante una lista de funciones de lectura permitidas.                                |
| SQL-03        |                        2 | Los validadores aceptan CTE que los adaptadores rechazan al ejecutar. PostgreSQL también restringe las raíces UNION. |
| ORA-01        |                        1 | El adaptador Oracle reemplaza el timeout configurado por 30000 ms; además fija el límite de resultados en 1000.      |
| CFG-01        |                        6 | Los cargadores no validan estructuralmente el JSON de conexiones al construir la configuración.                      |
| MCP-01        |                        1 | La herramienta de consultas Oracle publica `error.message`, que puede contener información sensible.                 |

Otros límites observados: la política de esquemas compara sin distinguir mayúsculas aunque PostgreSQL puede distinguir identificadores entrecomillados; el catálogo público incluye destinos de conexión; los controles de autenticación y autorización por cliente no están declarados en el controlador MCP; el ejemplo PostgreSQL contiene campos antiguos que no coinciden con los que lee el servicio. Estos puntos se documentan sin cambios productivos. Los errores internos registrados en logs también requieren revisar el tratamiento de secretos.

La liberación de clientes PostgreSQL durante ping y consultas de metadatos sí está implementada y verificada; no debe seguir considerándose una fuga pendiente.

## Pendientes y recomendaciones

Todos los componentes ejecutables solicitados tienen cobertura unitaria. Permanecen ramas defensivas o redundantes sin ejecutar: validación defensiva de funciones del parser PostgreSQL, comprobación Oracle de `FOR UPDATE` posterior al rechazo de `UPDATE` y respaldos internos de etiquetas de métricas. No se forzó estado imposible para cubrirlas.

Priorizar la aplicación consistente de políticas de esquemas, el saneamiento de errores públicos y la validación del archivo de conexiones. Después, alinear los dos niveles de validación SQL y los límites Oracle. Cada corrección funcional debe revisarse por separado y convertir su `it.failing` en una prueba normal.

Faltan verificaciones de integración con entornos desechables para permisos reales, funciones y tipos de datos de los motores, timeouts efectivos, modos Oracle thin/thick, TLS, saturación concurrente y cierre de pools con solicitudes activas. También conviene verificar el transporte MCP completo con un cliente real. Estas verificaciones no se sustituyen por una cobertura unitaria alta y no se realizaron conexiones reales en esta tarea.

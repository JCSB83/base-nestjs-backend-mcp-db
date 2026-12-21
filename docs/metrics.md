# Módulo de métricas

El módulo expone `GET /metrics` con métricas compatibles con Prometheus. Reúne las métricas predeterminadas del proceso proporcionadas por `@prometheus-io/client`, instrumentación HTTP y el estado de los pools PostgreSQL y Oracle. Esta documentación describe el código del repositorio al 21 de diciembre de 2026.

## Arquitectura

El código está en [`src/modules/metrics`](../src/modules/metrics). El módulo no define una capa de dominio propia; sus contratos se encuentran en aplicación.

| Capa            | Componentes                                                 | Responsabilidad                                                                       |
| --------------- | ----------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| Aplicación      | `MetricsReaderPort`, `MetricsSnapshot`, `GetMetricsUseCase` | Solicitar una instantánea con contenido y tipo MIME sin depender del transporte HTTP. |
| Aplicación      | `MetricsCollectorPort`                                      | Contrato síncrono `collect(): void` para actualizar métricas.                         |
| Infraestructura | `PrometheusMetricsReaderAdapter`, `MetricsService`          | Leer el registro y administrar contadores, histogramas, gauges y recolectores.        |
| Infraestructura | `MetricCollector`, `MetricsDiscoveryService`                | Marcar y descubrir proveedores recolectores de NestJS.                                |
| Infraestructura | `MetricsMiddleware`                                         | Registrar cantidad y duración de solicitudes HTTP.                                    |
| Presentación    | `MetricsController`                                         | Entregar el contenido del registro o un error HTTP genérico.                          |
| Composición     | `MetricsModule`                                             | Enlazar puertos, registrar proveedores y aplicar el middleware.                       |

[`MetricsModule`](../src/modules/metrics/metrics.module.ts) es global, importa `DiscoveryModule` y exporta `MetricsService`. `AppModule` lo importa una vez. La composición enlaza `MetricsReaderPort` con `PrometheusMetricsReaderAdapter` y construye `GetMetricsUseCase` mediante una factory que recibe ese puerto.

```mermaid
flowchart TD
    HTTP[GET /metrics] --> Controller[MetricsController]
    Controller --> UseCase[GetMetricsUseCase]
    UseCase --> Port[MetricsReaderPort]
    Port --> Adapter[PrometheusMetricsReaderAdapter]
    Adapter --> Service[MetricsService]
    Service --> Collectors[Recolectores registrados]
    Collectors --> Pools[Propiedades de pools Oracle y PostgreSQL]
    Collectors --> Gauges[Gauges del registro]
    Service --> Registry[Registro Prometheus]
    Middleware[MetricsMiddleware] --> Registry
```

## Endpoint y respuesta

| Propiedad          | Comportamiento                                                                                      |
| ------------------ | --------------------------------------------------------------------------------------------------- |
| Método y ruta      | `GET /metrics`, en el mismo servidor y puerto de la aplicación.                                     |
| Argumentos         | No requiere body ni parámetros propios.                                                             |
| Respuesta correcta | HTTP 200 con texto del registro, sin envoltorio JSON.                                               |
| Tipo de contenido  | El que devuelve `Registry.contentType`; Swagger declara `text/plain; version=0.0.4; charset=utf-8`. |
| Error              | HTTP 500 con `Error interno del servidor` para errores capturados por el controlador.               |
| Swagger            | Etiqueta `Metrics`, operación `getMetrics`; documentación general en `/swagger`.                    |

El caso de uso delega en `MetricsReaderPort.read()`. El adaptador espera `MetricsService.getMetrics()` y obtiene después el tipo de contenido. La instantánea interna tiene este contrato:

```typescript
interface MetricsSnapshot {
  readonly content: string;
  readonly contentType: string;
}
```

Ejemplo de consulta, suponiendo que la aplicación ya está iniciada en el puerto 3210:

```bash
curl -i http://localhost:3210/metrics
```

Ejemplo ilustrativo de una muestra del texto exportado:

```text
# HELP db_pool_connections_open Number of open database connections
# TYPE db_pool_connections_open gauge
db_pool_connections_open{engine="postgresql",connection_id="pg-reporting"} 3
db_pool_connections_open{engine="oracle",connection_id="oracle-reporting"} 2
```

El conjunto y los valores efectivos dependen del proceso, las solicitudes recibidas y los pools registrados. Las métricas personalizadas se crean cuando se registran sus primeros valores; no se generan series de pools para una configuración sin conexiones.

## Configuración

El módulo no tiene un archivo de configuración propio ni variables `METRICS_*`. Utiliza [`AppConfig`](../src/app.config.ts) para la instrumentación HTTP:

| Variable      | Uso                                                                          |
| ------------- | ---------------------------------------------------------------------------- |
| `PORT`        | Puerto obligatorio del servidor, compartido con MCP y el resto de endpoints. |
| `APP_NAME`    | Prefijo de las métricas HTTP. Predeterminado: `base-nestjs-backend-mcp-db`.  |
| `ENVIRONMENT` | Etiqueta HTTP obligatoria; acepta `LOCAL`, `DEV`, `QA` o `PROD`.             |

Ejemplo parcial de entorno, que debe completarse con la configuración de logging y conexiones requerida por la aplicación:

```dotenv
PORT=3210
APP_NAME=base-nestjs-backend-mcp-db
ENVIRONMENT=LOCAL
```

El middleware reemplaza por `_` los caracteres de `APP_NAME` distintos de letras ASCII, números, `_` y `:`. Si el primer carácter es numérico, antepone `_`. El nombre predeterminado produce el prefijo `base_nestjs_backend_mcp_db`. Este prefijo solo se utiliza para las métricas HTTP; los pools utilizan nombres `db_pool_*`.

No hay intervalo de recolección propio para los pools: se actualizan al leer las métricas. Un sistema externo puede consultar el endpoint a su frecuencia de scraping. Este módulo no incluye almacenamiento histórico, paneles, alertas ni envío a un servicio remoto.

## Métricas HTTP

[`MetricsMiddleware`](../src/modules/metrics/infrastructure/middleware/metrics.middleware.ts) se aplica a todas las rutas mediante `forRoutes('*')`, excepto `GET /metrics`. La lectura del endpoint no incrementa sus propios contadores HTTP.

| Métrica                                   | Tipo      | Valor                                                                                       |
| ----------------------------------------- | --------- | ------------------------------------------------------------------------------------------- |
| `<appName>_http_requests_total`           | Counter   | Incrementa en uno por solicitud registrada.                                                 |
| `<appName>_http_request_duration_seconds` | Histogram | Duración en segundos desde la entrada al middleware hasta finalizar o abortar la respuesta. |

Ambas utilizan las mismas etiquetas:

| Etiqueta      | Origen                                                                                  |
| ------------- | --------------------------------------------------------------------------------------- |
| `environment` | `AppConfig.environment`.                                                                |
| `method`      | Método HTTP recibido.                                                                   |
| `route`       | `req.baseUrl` más la plantilla `req.route.path`, o `unmatched` si no existe.            |
| `status_code` | Código de respuesta convertido a texto, o `aborted` cuando se cierra antes de terminar. |

La ruta usa la plantilla del router, por ejemplo `/customers/:id`, en lugar de incorporar el identificador de cada solicitud. No se incluyen query strings, bodies ni identificadores de usuario como etiquetas.

La duración se calcula con `process.hrtime.bigint()`. Los buckets configurados para histogramas son, en segundos:

```text
0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5, 10
```

El middleware escucha `finish` y `close`. Registra una sola vez incluso si ocurren ambos eventos; un `close` con `writableFinished` falso se considera aborto. Llama a `next()` sin esperar al registro de métricas. Los errores de incremento u observación se registran en logs y no se reintentan. Si se incrementó el contador pero falló el histograma, la actualización no se revierte.

Las solicitudes MCP se miden a nivel HTTP. No hay etiquetas por nombre de herramienta MCP, sentencia SQL o base consultada en estas métricas, ni histogramas propios de duración de consultas SQL.

## Métricas de pools

Los módulos de base de datos aportan estos proveedores:

- [`PostgreSQLPoolMetricsCollectorAdapter`](../src/modules/postgresql/infrastructure/adapters/postgresql-pool-metrics-collector.adapter.ts).
- [`OraclePoolMetricsCollectorAdapter`](../src/modules/oracle/infrastructure/adapters/oracle-pool-metrics-collector.adapter.ts).

Ambos leen `getPoolMetrics()` del servicio de su motor. No adquieren clientes, ejecutan SQL ni realizan un ping. Las métricas describen el estado local de los pools; no son una prueba de salud de la base de datos.

| Gauge                         | PostgreSQL                             | Oracle                                         |
| ----------------------------- | -------------------------------------- | ---------------------------------------------- |
| `db_pool_connections_open`    | `pool.totalCount`                      | `pool.connectionsOpen`                         |
| `db_pool_connections_in_use`  | `pool.totalCount - pool.idleCount`     | `pool.connectionsInUse`                        |
| `db_pool_connections_idle`    | `pool.idleCount`                       | `pool.connectionsOpen - pool.connectionsInUse` |
| `db_pool_connections_min`     | `pool.options.min`, con respaldo de 0  | `pool.poolMin`                                 |
| `db_pool_connections_max`     | `pool.options.max`, con respaldo de 10 | `pool.poolMax`                                 |
| `db_pool_connections_waiting` | `pool.waitingCount`                    | No se publica.                                 |

Las etiquetas son `engine`, con valor `postgresql` u `oracle`, y `connection_id`, con el ID configurado. No incluyen usuario, contraseña, host ni cadena de conexión. Dos motores pueden publicar el mismo `connection_id` sin mezclar sus series porque `engine` los distingue.

Los límites y opciones de los pools se explican en [PostgreSQL](postgresql.md) y [Oracle](oracle.md). Oracle crea los pools con `enableStatistics: true`; el recolector utiliza las propiedades del pool indicadas en la tabla.

## Registro y descubrimiento de recolectores

[`MetricCollector`](../src/modules/metrics/infrastructure/decorators/metric-collector.decorator.ts) asigna el metadato `metrics:collector`. Durante `onApplicationBootstrap()`, [`MetricsDiscoveryService`](../src/modules/metrics/infrastructure/services/metrics-discovery.service.ts):

1. Obtiene los proveedores mediante `DiscoveryService`.
2. Omite entradas sin instancia o sin metatype y proveedores sin el decorador.
3. Comprueba que la instancia marcada sea un objeto con un método `collect`.
4. Registra la instancia en `MetricsService` y escribe un mensaje en el log.

Un proveedor marcado que no cumpla el contrato produce `Invalid metrics collector: <nombre>`, impidiendo completar esa fase del arranque.

Para incorporar un recolector siguiendo la arquitectura existente, debe implementar [`MetricsCollectorPort`](../src/modules/metrics/application/ports/metrics-collector.port.ts), llevar `@Injectable()` y `@MetricCollector()`, y estar registrado como proveedor de un módulo importado por la aplicación. Su método `collect()` debe ser síncrono y actualizar métricas mediante `MetricsService`.

El servicio almacena las instancias en un `Set`: registrar dos veces la misma instancia no duplica su ejecución. `unregisterCollector()` evita futuras invocaciones de esa instancia, pero no elimina las series que ya publicó. El descubrimiento ocurre durante el arranque; no hay redescubrimiento periódico.

## API de instrumentación

[`MetricsService`](../src/modules/metrics/infrastructure/services/metrics.service.ts) crea un `Registry` propio y registra en él las métricas predeterminadas de `@prometheus-io/client`, sin utilizar explícitamente el registro global de la biblioteca. El conjunto exacto de métricas predeterminadas depende de esa dependencia y del entorno de ejecución.

| Método                                            | Función                                                                                      |
| ------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| `incrementCounter(name, help, labels, value = 1)` | Crea o reutiliza un contador e incrementa su valor.                                          |
| `observeHistogram(name, help, labels, value)`     | Crea o reutiliza un histograma con los buckets anteriores y observa un valor.                |
| `setGauge(name, help, labels, value)`             | Crea o reutiliza un gauge y establece su valor.                                              |
| `registerCollector(collector)`                    | Añade una instancia de recolector.                                                           |
| `unregisterCollector(collector)`                  | Retira una instancia de futuras recolecciones.                                               |
| `getMetrics()`                                    | Invoca todos los recolectores y devuelve la exportación del registro como `Promise<string>`. |
| `getContentType()`                                | Devuelve el tipo MIME del registro.                                                          |

Las métricas se reutilizan por nombre dentro de cada tipo. Las claves de etiquetas se ordenan: cambiar su orden no crea una métrica distinta, pero cambiar el conjunto de claves para un nombre existente produce un error. Los valores de las etiquetas pueden variar. El texto `help` se fija al crear la métrica; no se actualiza al reutilizarla.

Debe utilizarse un nombre distinto para cada familia y mantener su tipo y etiquetas. El servicio no añade un namespace automático a las llamadas de instrumentación ni evita colisiones entre los distintos mapas de tipos; los conflictos de registro se delegan a la biblioteca.

## Errores y limitaciones

| Situación                                | Comportamiento actual                                                                                                                                                |
| ---------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Falla un recolector                      | `getMetrics()` propaga el error; no continúa con los recolectores posteriores ni exporta el registro en esa llamada. Las actualizaciones anteriores no se revierten. |
| Falla la exportación del registro        | El error se propaga al adaptador, caso de uso y controlador.                                                                                                         |
| Error capturado por el controlador       | Registra mensaje y stack con el `logId` disponible y responde 500 con texto genérico.                                                                                |
| Recolector asíncrono                     | No está soportado por el contrato: `getMetrics()` no espera promesas devueltas por `collect()`.                                                                      |
| Pool retirado o recolector desregistrado | No se eliminan sus series del registro; pueden conservar su último valor mientras el proceso continúe.                                                               |
| Crecimiento de etiquetas                 | No hay límite ni política de expiración de series en el servicio.                                                                                                    |
| Reinicio del proceso                     | Se crea un nuevo registro en memoria; el módulo no conserva históricos.                                                                                              |

El controlador no declara guards de autenticación ni autorización. El contenido revela información operativa del proceso y los IDs de conexiones; el acceso debe limitarse según el despliegue. La documentación Swagger de autenticación general no añade protección al endpoint por sí misma.

El manejo de errores del controlador y del middleware presupone objetos con `message` y `stack`. No normaliza valores arbitrarios lanzados por dependencias; por ejemplo, un rechazo con `null` puede fallar dentro del propio bloque de manejo. Los logs de errores tampoco se sanean en este módulo. Estas observaciones describen la implementación; no se corrigió código productivo al documentarla.

## Pruebas y mantenimiento

Las pruebas se encuentran junto al código en `src/modules/metrics/**/*.spec.ts`. Cubren el caso de uso, el adaptador lector, respuestas HTTP, descubrimiento, composición del módulo, contadores, histogramas, gauges, registro de recolectores y eventos del middleware. Simulan las dependencias externas; las pruebas de recolectores de pools están en sus respectivos módulos de base de datos.

```bash
# Módulo de métricas
pnpm test --runInBand src/modules/metrics

# Recolectores de ambos motores
pnpm test --runInBand --testPathPatterns=pool-metrics

# Suite completa e informe de cobertura
pnpm test:cov --runInBand

# Tipos de las pruebas y compilación
pnpm exec tsc --noEmit --incremental false -p tsconfig.spec.json
pnpm build
```

En PowerShell puede utilizarse `pnpm.cmd` si la política de ejecución bloquea `pnpm.ps1`. Los umbrales de cobertura son globales; una ejecución aislada no representa la cobertura del proyecto completo.

El [informe del 21 de diciembre de 2026](unit-test-review-2026-12-21.md) registra para el módulo de métricas 100 % de statements, líneas y funciones, y 92,30 % de ramas. Es el resultado de aquella ejecución, no una nueva ejecución realizada para esta documentación. La cobertura no sustituye pruebas de scraping real, concurrencia, cardinalidad, fallos de red o controles de acceso del despliegue.

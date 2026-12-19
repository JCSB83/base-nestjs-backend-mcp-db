# Módulo MCP

El módulo integra Model Context Protocol (MCP) con NestJS. Descubre herramientas registradas como providers, las incorpora a un servidor del SDK y expone su ejecución mediante HTTP en `POST /mcp`.

La implementación actual reúne herramientas de PostgreSQL y Oracle. El módulo MCP se ocupa del descubrimiento y transporte; la configuración de conexiones, validación SQL y ejecución en bases de datos pertenecen a los módulos de cada motor.

Esta documentación describe el código del repositorio al 19 de diciembre de 2026.

## Arquitectura

El código está en [`src/modules/mcp`](../src/modules/mcp):

```text
mcp/
├── mcp.module.ts
├── infrastructure/
│   ├── contracts/mcp-tool.port.ts
│   ├── decorators/mcp-tool.decorator.ts
│   └── services/
│       ├── mcp-discovery.service.ts
│       └── mcp-server.service.ts
└── presentation/
    └── controllers/mcp.controller.ts
```

| Componente            | Responsabilidad                                                                                         |
| --------------------- | ------------------------------------------------------------------------------------------------------- |
| `McpModule`           | Importa `DiscoveryModule`, registra el controlador y los dos servicios, y exporta `McpServerService`.   |
| `McpToolRegister`     | Contrato TypeScript para registrar una herramienta en un `McpServer`.                                   |
| `@McpTool()`          | Marca una clase con el metadato `mcp:tool = true`.                                                      |
| `McpDiscoveryService` | Recorre providers de NestJS y obtiene las instancias de herramientas.                                   |
| `McpServerService`    | Descubre herramientas al finalizar el arranque y crea servidores con esas herramientas.                 |
| `McpController`       | Crea el transporte HTTP por solicitud, procesa el mensaje y gestiona el cierre y errores de transporte. |

[`AppModule`](../src/app.module.ts) importa `McpModule`, `PostgreSQLModule` y `OracleModule`. La composición de NestJS hace disponibles los providers de ambos motores para el descubrimiento.

```mermaid
flowchart LR
    Client[Cliente MCP] --> Controller[McpController]
    Controller --> Factory[McpServerService]
    Factory --> SDK[McpServer del SDK]
    Discovery[McpDiscoveryService] --> Factory
    Providers[Providers con McpTool] --> Discovery
    SDK --> PG[Herramientas PostgreSQL]
    SDK --> Oracle[Herramientas Oracle]
    Controller --> Transport[StreamableHTTPServerTransport]
    Transport --> SDK
```

Dependencias principales: `@nestjs/common`, `@nestjs/core` y `@modelcontextprotocol/sdk`. Las herramientas utilizan Zod para declarar sus argumentos. No existe un servicio de base de datos dentro del módulo MCP.

## Descubrimiento de herramientas

El contrato de [`mcp-tool.port.ts`](../src/modules/mcp/infrastructure/contracts/mcp-tool.port.ts) es:

```typescript
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';

export interface McpToolRegister {
  register(server: McpServer): void;
}
```

El decorador [`@McpTool()`](../src/modules/mcp/infrastructure/decorators/mcp-tool.decorator.ts) aplica `SetMetadata('mcp:tool', true)`. No registra por sí solo la clase como provider de NestJS.

[`McpDiscoveryService.discoverTools()`](../src/modules/mcp/infrastructure/services/mcp-discovery.service.ts):

1. Obtiene los providers mediante `DiscoveryService.getProviders()`.
2. Omite entradas sin `metatype` o sin `instance`.
3. Lee `MCP_TOOL_METADATA` mediante `Reflector` y omite providers sin la marca.
4. Verifica que la instancia tenga un método `register` de tipo función.
5. Si no lo tiene, lanza `Invalid MCP tool: <nombre de clase>`.
6. Añade la instancia al resultado y registra un mensaje de depuración.

El descubrimiento inspecciona providers, no archivos o directorios. Una herramienta debe estar declarada en un módulo cargado por la aplicación. Las instancias sin materializar se omiten; el código no resuelve expresamente providers con scope por solicitud.

## Arranque y creación del servidor

[`McpServerService`](../src/modules/mcp/infrastructure/services/mcp-server.service.ts) implementa `OnApplicationBootstrap`:

- En `onApplicationBootstrap()` descubre las herramientas y conserva sus instancias en memoria.
- En `createServer()` crea un nuevo `McpServer` y llama a `tool.register(server)` por cada herramienta descubierta.
- Cada servidor tiene sus propios registros, pero los callbacks utilizan las instancias de herramientas conservadas por el servicio.

La identidad del servidor está fijada en el código:

```json
{
  "name": "mcp-postgresql",
  "version": "1.0.0"
}
```

Aunque el nombre menciona PostgreSQL, el servidor también registra herramientas Oracle. Estos valores no se obtienen de `APP_NAME`, `APP_VERSION` ni de la versión de `package.json`.

No hay recarga automática del catálogo ni descubrimiento adicional en cada solicitud. Si se llama a `createServer()` antes del bootstrap, la lista todavía está vacía. Los errores de descubrimiento y de `register()` se propagan; el módulo no implementa un registro alternativo para herramientas fallidas ni una validación propia de nombres duplicados.

## Transporte HTTP

[`McpController`](../src/modules/mcp/presentation/controllers/mcp.controller.ts) declara la ruta base `mcp`:

| Método   | Ruta   | Comportamiento                         |
| -------- | ------ | -------------------------------------- |
| `POST`   | `/mcp` | Delega la solicitud al transporte MCP. |
| `GET`    | `/mcp` | Devuelve HTTP 405 y `Allow: POST`.     |
| `DELETE` | `/mcp` | Devuelve HTTP 405 y `Allow: POST`.     |

Para cada `POST`, el controlador:

1. Crea un servidor mediante `McpServerService.createServer()`.
2. Construye `StreamableHTTPServerTransport` con estas opciones:

   ```typescript
   {
     sessionIdGenerator: undefined,
     enableJsonResponse: true,
   }
   ```

3. Registra un listener de una sola ejecución para el evento `close` de la respuesta HTTP.
4. Conecta el servidor al transporte con `await server.connect(transport)`.
5. Ejecuta `await transport.handleRequest(request, response, request.body)`.
6. Cuando se cierra la respuesta, llama a `server.close()` y registra cualquier rechazo de ese cierre.

El modo es sin sesiones persistentes administradas por la aplicación. No se conserva una instancia de servidor por cliente ni se implementa un endpoint GET para un flujo de eventos. El código no ofrece transporte por stdio ni WebSocket.

El cierre del servidor MCP no equivale a cerrar los pools de bases de datos: estos pertenecen a los servicios de cada motor y se gestionan con el ciclo de vida de la aplicación. Tampoco hay una cancelación explícita de consultas de base de datos en el listener HTTP `close`.

## Configuración y conexión de clientes

El módulo no declara variables de entorno propias ni un esquema Joi específico. Usa el servidor HTTP de NestJS y el puerto general `PORT`.

Con `PORT=3210`, la URL local es:

```text
http://localhost:3210/mcp
```

Configura el cliente para utilizar el transporte Streamable HTTP y esa URL. El cliente y el SDK se encargan de la inicialización MCP y la negociación de versión del protocolo; la aplicación no implementa manualmente esos mensajes. La versión de identidad `1.0.0` del servidor no es una versión del protocolo MCP.

Para arrancar con las dependencias instaladas:

```bash
pnpm start:dev
```

Antes de arrancar, configura las variables generales y el archivo de conexiones descritos en [PostgreSQL](postgresql.md) y [Oracle](oracle.md). Los módulos de base de datos verifican sus conexiones durante la inicialización: sus errores pueden impedir que el endpoint llegue a estar disponible. No basta con configurar únicamente el puerto MCP.

### Mensajes de ejemplo

Estos ejemplos son cuerpos JSON-RPC enviados por un cliente MCP después de completar su inicialización. Los headers y el ciclo de vida del protocolo quedan a cargo del cliente compatible con el SDK.

Listar las herramientas registradas:

```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "method": "tools/list",
  "params": {}
}
```

Consultar el catálogo de conexiones PostgreSQL:

```json
{
  "jsonrpc": "2.0",
  "id": 2,
  "method": "tools/call",
  "params": {
    "name": "postgresql_list_connections",
    "arguments": {}
  }
}
```

Consultar una base Oracle con parámetros:

```json
{
  "jsonrpc": "2.0",
  "id": 3,
  "method": "tools/call",
  "params": {
    "name": "oracle_execute_query",
    "arguments": {
      "connectionId": "oracle-reporting",
      "sql": "SELECT CUSTOMER_ID FROM APP.CUSTOMERS WHERE CUSTOMER_ID = :1",
      "parameters": [42]
    }
  }
}
```

El ID de conexión y los objetos SQL del ejemplo deben existir en el entorno configurado.

## Catálogo actual

Con ambos módulos de motores cargados, hay diez herramientas definidas:

| Operación             | PostgreSQL                    | Oracle                    |
| --------------------- | ----------------------------- | ------------------------- |
| Listar conexiones     | `postgresql_list_connections` | `oracle_list_connections` |
| Listar esquemas       | `postgresql_list_schemas`     | `oracle_list_schemas`     |
| Listar tablas         | `postgresql_list_tables`      | `oracle_list_tables`      |
| Describir una tabla   | `postgresql_describe_table`   | `oracle_describe_table`   |
| Ejecutar una consulta | `postgresql_execute_query`    | `oracle_execute_query`    |

No se registran resources ni prompts MCP propios en el código actual. Los esquemas, parámetros, límites SQL y formatos de metadatos de cada herramienta están documentados en los módulos [PostgreSQL](postgresql.md) y [Oracle](oracle.md).

### Validación y resultados

Cada herramienta declara `inputSchema` mediante Zod al llamar a `server.registerTool()`. El SDK utiliza ese esquema para los argumentos de la herramienta. La validación SQL y la resolución de conexiones se realizan después, en las capas del motor correspondiente.

El `ValidationPipe` global de NestJS no sustituye estos esquemas: el controlador recibe `Request` y `Response`, sin un DTO `@Body()` específico para cada herramienta.

Las herramientas actuales serializan el resultado como JSON dentro de un bloque `content` de tipo `text`. Ejemplo ilustrativo de un resultado MCP, sin el envoltorio JSON-RPC:

```json
{
  "content": [
    {
      "type": "text",
      "text": "{\"rowCount\":1,\"rows\":[{\"CUSTOMER_ID\":42}]}"
    }
  ]
}
```

No hay un `structuredContent` propio común. Las anotaciones `readOnlyHint`, `destructiveHint` e `idempotentHint` comunican la intención de la herramienta; no son controles de seguridad ni pruebas de ausencia de efectos laterales.

## Manejo de errores

### Errores HTTP y transporte

Para `GET` o `DELETE`, el controlador responde HTTP 405 con:

```json
{
  "jsonrpc": "2.0",
  "error": {
    "code": -32000,
    "message": "Method not allowed"
  },
  "id": null
}
```

Si `server.connect()` o `transport.handleRequest()` lanzan un error, se registra `MCP request failed` y se aplica esta lógica:

| Estado de la respuesta                    | Acción                                                   |
| ----------------------------------------- | -------------------------------------------------------- |
| Aún no se enviaron headers                | HTTP 500 con el cuerpo JSON-RPC mostrado a continuación. |
| Headers enviados y respuesta sin terminar | `response.end()`, sin intentar enviar otro cuerpo JSON.  |
| Respuesta ya terminada                    | No se vuelve a escribir en ella.                         |

```json
{
  "jsonrpc": "2.0",
  "error": {
    "code": -32603,
    "message": "Internal server error"
  },
  "id": null
}
```

Este fallback utiliza `id: null`; no reconstruye el ID de la solicitud. Los errores que el SDK procesa internamente no necesariamente llegan a este `catch`.

La creación del servidor, el registro de herramientas y la construcción del transporte ocurren **antes** del bloque `try`. Si fallan, no pasan por este fallback específico. Los rechazos de `server.close()` se registran desde el listener de cierre y no generan otra respuesta HTTP.

### Errores de herramientas

No existe una política central de errores de herramientas en el módulo MCP:

- Las herramientas PostgreSQL y las herramientas de metadatos Oracle propagan sus excepciones al SDK.
- `oracle_execute_query` captura errores y devuelve `isError: true`; publica `Error.message` o el texto `Unknown Oracle query error` para rechazos de otro tipo.
- Por tanto, el mensaje genérico del controlador no garantiza el saneamiento de todos los errores públicos. Un error de herramienta y un fallo HTTP son niveles distintos.

## Añadir una herramienta

Para incorporarla al mecanismo existente:

1. Define el caso de uso en el módulo dueño de la operación.
2. Crea una clase injectable que implemente `McpToolRegister` y aplique `@McpTool()`.
3. Implementa `register(server)` con un nombre único, `inputSchema` y callback.
4. Declara la clase en `providers` de un módulo importado por la aplicación.
5. Añade pruebas de registro, argumentos, delegación, respuesta y errores. Reinicia la aplicación para renovar el catálogo.

Ejemplo ilustrativo de una herramienta sin acceso a servicios externos; no forma parte del catálogo actual:

```typescript
import { Injectable } from '@nestjs/common';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import type { McpToolRegister } from '@/modules/mcp/infrastructure/contracts/mcp-tool.port';
import { McpTool } from '@/modules/mcp/infrastructure/decorators/mcp-tool.decorator';

@Injectable()
@McpTool()
export class EchoTool implements McpToolRegister {
  register(server: McpServer): void {
    server.registerTool(
      'example_echo',
      {
        title: 'Echo text',
        description: 'Returns the supplied text.',
        inputSchema: { text: z.string().trim().min(1) },
        annotations: {
          readOnlyHint: true,
          destructiveHint: false,
          idempotentHint: true,
          openWorldHint: false,
        },
      },
      ({ text }) => ({ content: [{ type: 'text', text }] }),
    );
  }
}
```

`register()` se ejecuta para cada servidor creado por solicitud; debe registrar callbacks sin ejecutar anticipadamente la operación de negocio. En herramientas reales, el callback debe delegar en su caso de uso. Evita guardar datos de una solicitud en campos de la instancia compartida de la herramienta.

## Observabilidad y límites actuales

Mensajes propios del módulo:

| Mensaje                           | Momento                                               |
| --------------------------------- | ----------------------------------------------------- |
| `McpModule initialized`           | Inicialización del módulo.                            |
| `MCP tool discovered: <clase>`    | Descubrimiento, nivel debug.                          |
| `<cantidad> MCP tools discovered` | Bootstrap del servicio de servidores.                 |
| `MCP request failed`              | Error capturado al conectar o procesar el transporte. |

El interceptor HTTP global registra estado, ruta y duración. El transporte escribe directamente en `Response` y `handlePost()` devuelve `void`; el módulo no implementa por sí mismo una auditoría estructurada de cada herramienta, argumentos, conexión y resultado.

No hay configuración específica de autenticación, autorización por herramienta o conexión, rate limiting ni timeout global en este módulo. El controlador no declara guards. La declaración Bearer de Swagger en el arranque no protege el endpoint MCP.

Antes de exponerlo a clientes no confiables, debe resolverse el control de acceso. Los catálogos de conexiones omiten usuarios y contraseñas, pero exponen datos de infraestructura; las consultas también pueden devolver información sensible autorizada al usuario de la base. Revisa las restricciones SQL y defectos documentados de cada motor.

Otras limitaciones del estado actual:

- Identidad del servidor fijada a `mcp-postgresql` aunque existan herramientas Oracle.
- Sin sesiones persistentes, recarga dinámica ni filtrado de catálogo por cliente.
- Sin envoltorio uniforme para errores o saneamiento central de mensajes de herramientas.
- Sin seguimiento explícito de servidores activos para un drenaje global durante el apagado; el cierre está asociado al evento de la respuesta HTTP.
- Sin garantía de cancelación de una consulta de base de datos al desconectarse el cliente.

## Pruebas y mantenimiento

Las pruebas están junto al código:

| Archivo                                                                                                     | Cobertura funcional                                                                       |
| ----------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| [`mcp.module.spec.ts`](../src/modules/mcp/mcp.module.spec.ts)                                               | Composición de dependencias e inicialización.                                             |
| [`mcp-discovery.service.spec.ts`](../src/modules/mcp/infrastructure/services/mcp-discovery.service.spec.ts) | Providers marcados, entradas omitidas y herramientas inválidas.                           |
| [`mcp-server.service.spec.ts`](../src/modules/mcp/infrastructure/services/mcp-server.service.spec.ts)       | Descubrimiento al arrancar, servidores independientes, registro y propagación de errores. |
| [`mcp.controller.spec.ts`](../src/modules/mcp/presentation/controllers/mcp.controller.spec.ts)              | Transporte, orden de llamadas, cierre, errores y métodos rechazados.                      |

Las pruebas de argumentos Zod, respuestas y delegación de herramientas están en los módulos PostgreSQL y Oracle. El SDK de transporte y las dependencias externas se simulan en las pruebas unitarias; no se abren servidores ni conexiones reales.

Desde la raíz del proyecto:

```bash
# Infraestructura y controlador MCP
pnpm test --runInBand src/modules/mcp

# MCP junto con todas las herramientas de base de datos
pnpm test --runInBand src/modules/mcp src/modules/postgresql src/modules/oracle

# Suite completa y cobertura global
pnpm test:cov --runInBand

# Comprobación de tipos de las pruebas
pnpm exec tsc --noEmit --incremental false -p tsconfig.spec.json

# Compilación de la aplicación
pnpm build
```

En PowerShell puede utilizarse `pnpm.cmd` si la política de ejecución bloquea `pnpm.ps1`. Los umbrales de cobertura son globales: una ejecución limitada a MCP no representa la cobertura del proyecto completo.

La negociación real con clientes, compatibilidad del transporte, concurrencia, desconexiones durante consultas y permisos efectivos requieren pruebas de integración separadas. Consulta el [informe de pruebas unitarias](mcp-unit-test-report.md) para los resultados y defectos conocidos. Las regresiones `it.failing` de ese informe no representan funcionalidades corregidas.

# Lectura de clientes desde n8n

El módulo Integrations consulta el repositorio de Customer con una lista explícita de columnas. Solo el método de consulta omite JwtAnyGuard mediante `@Public()` y exige N8nApiKeyGuard. No requiere migraciones ni permisos de escritura en el flujo.

## Contrato HTTP

`GET /api/integrations/customers` por HTTPS, sin cuerpo. Enviar `X-API-Key` con el valor exacto de la credencial. Un JWT por sí solo recibe 401. La clave no habilita las rutas JWT.

| Parámetro opcional | Valores | Si se omite |
| --- | --- | --- |
| `afterId` | Entero decimal de 0 a 2147483647. Selecciona `id > afterId`. | Desde el principio |
| `limit` | Entero decimal de 1 a 200 | 100 |
| `updatedSince` | ISO 8601 con fecha, hora, segundos, fracción opcional de 1 a 3 dígitos y zona `Z` o `±HH:MM`. Selecciona `updatedAt >= updatedSince`. | Sin filtro de fecha |

Los filtros se combinan con AND. Codifica el signo positivo de la zona como `%2B` si construyes la URL manualmente. No se admiten filtros de centro enviados por el cliente. El servidor ignora `x-center-id`.

Ejemplos con variables locales ya definidas, sin imprimir la clave ni activar trazas de shell o de curl.

```bash
curl --fail-with-body -H "X-API-Key: $N8N_INTEGRATION_API_KEY" \
  "$REPAIRHUB_URL/api/integrations/customers"

curl --fail-with-body -G -H "X-API-Key: $N8N_INTEGRATION_API_KEY" \
  --data-urlencode 'afterId=40' --data-urlencode 'limit=1' \
  --data-urlencode 'updatedSince=2026-12-01T00:00:00Z' \
  "$REPAIRHUB_URL/api/integrations/customers"
```

HTTP 200 con `Cache-Control: no-store`. Ejemplo para la segunda consulta con datos ficticios.

```json
{
  "data": [
    {
      "id": 42,
      "customerCode": "CU00042",
      "firstName": "Ana",
      "lastName": "Sol",
      "phone": null,
      "email": "ana@example.com",
      "city": "Mérida",
      "centerId": 1,
      "updatedAt": "2026-12-03T15:30:00.000Z"
    }
  ],
  "nextCursor": 42,
  "hasMore": true
}
```

Los identificadores son enteros. Los demás campos son cadenas, con `updatedAt` en UTC. `phone`, `email` y `city` pueden ser nulos. Los resultados se ordenan por ID ascendente. Si hay otra página, `nextCursor` contiene el último ID entregado. La última página siempre tiene `hasMore: false` y `nextCursor: null`, incluso si está llena. Sin coincidencias se devuelve lo siguiente.

```json
{"data":[],"nextCursor":null,"hasMore":false}
```

| HTTP | Acción |
| --- | --- |
| 400 | Corregir parámetros inválidos, repetidos o desconocidos. |
| 401 | Revisar la credencial ausente o incorrecta. |
| 429 | Esperar los segundos de `Retry-After`. Ventana fija de 60 segundos, 60 solicitudes por proceso, con cupos separados para claves válidas e inválidas. Las réplicas no comparten contadores y los reinicios los restablecen. |
| 503 | Revisar la clave y el centro configurados en el servidor. |
| 500 | Conservar la marca de sincronización y reintentar con espera progresiva. |

## Railway

1. Selecciona el entorno y el servicio de la API. Abre [Variables](https://docs.railway.com/variables).
2. Genera una clave aleatoria exclusiva, por ejemplo con `openssl rand -hex 32` en una terminal privada. Guárdala en `N8N_INTEGRATION_API_KEY` y en la credencial de n8n. Ausente, vacía o solo con espacios, la clave deja la integración deshabilitada. Evita registrar encabezados en proxies y herramientas de diagnóstico.
3. Define `N8N_INTEGRATION_CENTER_ID` con el ID real del centro, entero positivo sin ceros iniciales hasta 2147483647. Si omites la variable por completo, se incluyen todos los centros actuales y futuros. Un valor vacío o inválido bloquea la consulta autenticada.
4. Revisa los cambios pendientes y aplícalos manualmente cuando decidas publicar esta versión. No cambies JWT, CORS ni el esquema. Comprueba la URL HTTPS del servicio con las solicitudes de ejemplo y verifica que sin credencial responda 401.

## n8n y Chatwoot

1. Crea una [credencial Header Auth](https://docs.n8n.io/integrations/builtin/credentials/httprequest/) con nombre de encabezado `X-API-Key` y la clave como valor. Evita guardar el secreto en la URL, expresiones o datos de ejecución.
2. En **HTTP Request**, selecciona GET, la URL HTTPS completa, **Generic Credential Type** y la credencial anterior. Usa la respuesta JSON sin envolverla con encabezados. Envía `limit=100`. En la primera sincronización omite `updatedSince`.
3. En [Pagination](https://docs.n8n.io/code/cookbook/http-node/pagination/) selecciona **Update a Parameter in Each Request**, tipo **Query**, nombre `afterId`, valor `{{ $pageCount === 0 ? 0 : $response.body.nextCursor }}`. En **Pagination Complete When** elige **Other** y usa `{{ $response.body.hasMore === false }}`. Configura un intervalo de 1100 ms entre solicitudes y respeta los 429.
4. Usa **Split Out** sobre `data`. Conserva el ID de RepairHub como referencia estable para procesar repetidos de forma idempotente. Evita sobrescribir datos de Chatwoot con valores nulos y limita la retención de ejecuciones con datos personales.
5. Guarda la hora UTC de inicio de la ejecución solo tras procesar correctamente todas las páginas, incluso si no hubo resultados. En la siguiente ejecución usa esa marca como `updatedSince` fijo, reinicia el cursor y deja un pequeño solapamiento si hay desfase de relojes o transacciones largas. Si falla una página, conserva la marca previa. El orden por ID no garantiza orden temporal. La consulta no comunica eliminaciones.

## Verificación local

Desde `repairhub-api`, ejecuta las pruebas con repositorio simulado y servidor HTTP local.

```bash
npm test -- --runInBand integrations.service.spec.ts
npm run test:e2e -- --runInBand integrations.e2e-spec.ts
```

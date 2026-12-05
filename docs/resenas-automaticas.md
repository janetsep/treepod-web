# Reseñas automáticas

El resumen opcional consulta solo la nota y el número de reseñas de Google Maps para la ficha TreePod. No suma ni atribuye datos de Airbnb, Booking o Tripadvisor. Las reseñas destacadas existentes son una selección editorial con enlaces a sus fuentes.

Está desactivado por defecto. Para activarlo se necesita una clave de servidor restringida para Places API (New), facturación y cuota controlada. Configurar `GOOGLE_PLACES_REVIEWS_API_KEY` y `GOOGLE_PLACES_REVIEWS_ENABLED=true` solo después de acordar el presupuesto, establecer límites en Google Cloud y protección de solicitudes en el servidor. Cada consulta activada puede facturarse; no hay caché persistente de contenido de Maps. Si falta configuración o falla Google, se muestra solamente el enlace a Google Maps y no se inventa un número.

Antes de habilitar, comprobar la ficha, la respuesta y la atribución visual bajo las políticas vigentes de Google Maps Platform. Las otras plataformas requieren sus propios accesos autorizados; no sumar cifras sin verificarlas por fuente.

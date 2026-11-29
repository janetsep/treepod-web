# Revisión de una reserva pagada

En el Maestro, busca la referencia impresa en la confirmación y abre **Seguimiento de la venta**. El importe de la venta es el valor de la estadía. El abono es el dinero registrado. Un intento Webpay rechazado, vencido o en revisión con monto abonado cero no acredita una venta.

Las filas de intentos previos se agrupan únicamente si existe una sola reserva web pagada con un intento Webpay registrado y coinciden el correo, las fechas, los huéspedes y el importe. La ventana es de 30 minutos antes de la creación de esa reserva. Buscar una referencia o filtrar por domo permite revisar los registros originales.

## Cómo interpretar la medición

- La preferencia de medición se pide antes de cargar las etiquetas. Se puede cambiar al pie de la página. Al rechazarla se puede seguir cotizando y pagando. Los informes del embudo solo representan visitas medibles.
- En una llegada etiquetada se conservan los parámetros de esa visita. Un enlace propio de cotización conserva la fuente previa en el mismo navegador. En otro dispositivo solo consta la evidencia que trae el enlace. No se emparejan visitantes por correo.
- Al cotizar y antes de salir a Webpay se consulta el identificador original a la etiqueta de Google. Un valor válido previo en la misma pestaña o en la cookie de GA puede recuperarse. La sesión se consulta a la etiqueta. El GCLID, el número de reserva y el identificador de sesión no sustituyen al identificador de visitante. [Referencia de la etiqueta de Google](https://developers.google.com/tag-platform/gtagjs/reference#get)
- Cada reserva nueva conserva en el servidor su decisión de medición. El retorno Webpay verifica el pago primero. Un único proceso reclama cada combinación de reserva y destino antes del envío. Un retorno repetido o la recarga de la confirmación no dispara una segunda compra. Una respuesta incierta queda para revisión sin reenvío automático.
- GA4 recibe el total de la reserva en CLP. La aceptación HTTP solo documenta el transporte. Para confirmar procesamiento hay que conciliar el identificador de transacción en GA4. Para acreditar atribución a Ads se necesita evidencia de la acción importada en Google Ads. El Maestro deja esa acreditación pendiente. Un GCLID solo prueba la presencia de ese identificador. [Referencia de Measurement Protocol](https://developers.google.com/analytics/devguides/collection/protocol/ga4/reference#transport)
- La primera transferencia registrada y la recuperación administrativa de Webpay quedan para revisión. Confirmar un estado sin abono verificado no dispara una compra. La aplicación no importa conversiones históricas ni llama a Google Ads Data Manager.

## Salida a producción

1. Publicar el arreglo de calendario y los videos independientemente si se necesita. La agrupación del Maestro lee los intentos Webpay existentes.
2. Antes de publicar el seguimiento, revisar la preferencia ofrecida al huésped, el texto de privacidad y el contenedor GTM. Comprobar que el importador de GA4 sea la compra principal prevista y que no haya una segunda etiqueta de compra por vista de confirmación. Verificar el ID de medición en la compilación y los secretos de GA4 y Meta en el servidor.
3. La migración de destinos amplía dos restricciones en **analytics_entregas**. Admite un destino adicional y el estado pendiente. Mantiene la clave única, permisos y registros existentes. Adquiere un bloqueo breve sobre esa tabla con límite de tres segundos. Si falla, se revierte la transacción completa. No modifica reservas ni dispara envíos. Revertir la aplicación permite mantener la ampliación de la tabla sin borrar evidencia.
4. En la primera compra real posterior, comparar abono, total y el estado de cada destino desde el Maestro. Revisar las filas pendientes, excluidas por falta de identificador, fallidas o sin constancia de envío. Los fallos al escribir auditoría dejan en los registros del servidor los códigos PURCHASE_AUDIT_INSERT_FAILED, PURCHASE_AUDIT_UPDATE_FAILED o PURCHASE_REVIEW_RECORD_FAILED. Ante un resultado incierto, conciliar antes de decidir cualquier reenvío. No hay una carga automática de recuperación ni una alerta por correo configurada.

La prueba local cubre pago con y sin identificación, consentimiento concedido o ausente, regreso repetido, exclusión de pruebas, cotización y confirmación de transferencia. Usar npm test para repetirla con datos ficticios.

type Entry={destino:string;estado:string;detalle:string|null};
const states:Record<string,string>={pending:'Envío pendiente de verificar',http_accepted:'Solicitud aceptada por el destino',validated:'Validación de prueba',failed:'Envío sin confirmar',excluded:'Excluida del envío',missing_configuration:'Falta configuración'};
const reasons:Record<string,string>={verified_transfer:'transferencia verificada, sin envío automático',recovered_webpay:'pago recuperado en revisión, sin envío automático',original_client_id_missing:'faltó el identificador de visitante original',consent_not_granted:'sin permiso de medición registrado',test_or_invalid_reservation:'prueba o pago no válido',measurement_id_or_api_secret_missing:'faltan credenciales',transport_error_or_timeout:'fallo de conexión',delivery_result_pending:'pendiente de comprobar',non_production_deployment:'entorno de prueba',meta_delivery_unconfirmed:'sin confirmación de Meta',meta_credentials_missing:'faltan credenciales de Meta',meta_matching_data_missing:'faltan datos de la visita para Meta'};
export default function DeliveryDetails({rows,click,utm,transfer}:{rows:Entry[];click:boolean;utm:boolean;transfer:boolean}) {
  return <details className="mt-2 text-xs font-normal text-gray-700">
    <summary className="cursor-pointer underline">Seguimiento de la venta</summary>
    <p>{click?'Clic publicitario registrado. ':''}{utm?'Hay etiquetas de campaña.':'Campaña sin identificar.'}</p>
    {['ga4','meta'].map(dest=>{
      const row=rows.find(r=>r.destino===dest);
      return <p key={dest}>{dest==='ga4'?'GA4':'Meta'} · {row ? states[row.estado] || 'Revisar registro' : transfer?'Revisión manual, sin envío automático':'Sin constancia de envío'}
        {row?.detalle && ' · '+(reasons[row.detalle]||'revisar respuesta técnica')}</p>;
    })}
    <p>Google Ads · compra atribuida pendiente de verificar en Google.</p>
  </details>;
}

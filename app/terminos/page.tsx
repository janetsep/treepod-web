import React from 'react';

export const metadata = {
    title: 'Términos y Condiciones | TreePod',
    description: 'Políticas de reserva, cancelación y convivencia de TreePod, tu glamping en Valle Las Trancas.',
    alternates: {
        canonical: '/terminos',
    },
    // openGraph propio: sin esto la página hereda og:title y og:url del home,
    // mostrando datos equivocados al compartir el enlace.
    openGraph: {
        title: 'Términos y Condiciones | TreePod',
        description: 'Políticas de reserva, cancelación y convivencia de TreePod, tu glamping en Valle Las Trancas.',
        url: '/terminos',
        images: ['/images/hero/domo-treepod-camara-18-2.jpg'],
    },
};

export default function TerminosPage() {
    return (
        <main className="bg-surface-light font-sans text-text-main min-h-screen pt-32 pb-24">
            <div className="container mx-auto px-6 max-w-4xl">
                {/* Cabecera editorial KM 72: folio + rótulo + filete, sin badge-píldora centrado */}
                <header className="mb-14 animate-fade-in-up">
                    <div className="flex items-baseline gap-4 mb-8">
                        <span className="font-display italic text-lg md:text-xl text-[#008CBF] tabular-nums" aria-hidden="true">Anexo</span>
                        <span className="font-sans font-semibold text-[11px] uppercase tracking-[0.14em] text-[#5B5348]">Legal</span>
                        <span className="flex-1 h-px self-center bg-[#1E1B16]/15" aria-hidden="true" />
                        <span className="hidden md:block font-display italic text-[12px] text-[#5B5348]/70">Valle Las Trancas · Ñuble</span>
                    </div>
                    <h1 className="h1-display"><span className="italic-display">Términos y</span> Condiciones</h1>
                </header>

                <div className="prose prose-lg mx-auto bg-white p-8 md:p-12 rounded-[2px] border border-[#1E1B16]/12 border-t-4 border-t-[#00ADEF] animate-fade-in text-text-sub">
                    <p className="lead font-bold text-text-main">
                        Al realizar una reserva en TreePod, aceptas las siguientes condiciones establecidas para asegurar el orden, respeto ambiental y correcto funcionamiento de nuestros servicios.
                    </p>

                    <div className="bg-surface-light/50 p-6 rounded-[2px] border border-[#1E1B16]/12 border-l-4 border-l-[#00ADEF] my-8 text-sm">
                        <p className="font-bold text-text-main mb-1">Identificación de la empresa</p>
                        <p className="mb-1"><strong>Razón social:</strong> Migryk Correa Ltda.</p>
                        <p className="mb-1"><strong>RUT:</strong> 76.286.428-2</p>
                        <p className="mb-1"><strong>Marca comercial:</strong> TreePod / Domos TreePod (domostreepod.cl)</p>
                        <p className="mb-1"><strong>Domicilio:</strong> Ruta N-55, Km 72, Valle Las Trancas, Pinto, Región de Ñuble, Chile</p>
                        <p><strong>Correo de contacto:</strong> info@domostreepod.cl</p>
                    </div>

                    <h2 className="text-text-main font-display font-bold mt-10 mb-4 text-2xl">1. Política de Reserva y Pago</h2>
                    <ul className="list-disc pl-6 space-y-2 mb-6">
                        <li><strong>Confirmación de Reserva:</strong> Una reserva solo se considera <strong>confirmada una vez procesado y verificado el pago del abono correspondiente (50% del total de la estadía)</strong>. El saldo restante se paga al momento del check-in. El envío de formularios, correos de intención, solicitudes vía WhatsApp o inicios de pago fallidos NO garantizan ni bloquean fechas en nuestro calendario.</li>
                        <li><strong>Medios de Pago:</strong> Aceptamos pagos mediante Transbank/Webpay (en línea) y Transferencia Electrónica coordinada directamente con nosotros por WhatsApp.</li>
                        <li><strong>Tarifas:</strong> Los valores indicados en la web están sujetos a modificación sin previo aviso. Sin embargo, para reservas confirmadas, se respetará íntegramente el valor acordado al momento del pago exitoso correspondiente a esa estadía.</li>
                    </ul>

                    <h2 className="text-text-main font-display font-bold mt-10 mb-4 text-2xl">2. Política de Cancelación y Modificación</h2>
                    <p>Comprendemos que los planes pueden cambiar, sin embargo nuestras políticas protegen la disponibilidad limitada de nuestros domos.</p>
                    <ul className="list-disc pl-6 space-y-2 mb-6">
                        <li><strong>Cancelaciones por parte del huésped:</strong> Con 15 días o más de antelación al check-in, se permitirá solicitar reembolso o reprogramación según el contacto directo y las condiciones contratadas. Cancelaciones dentro de los 14 días previos o no presentación no aplican para devolución. El detalle final estará visible en tu comprobante de reserva de acuerdo a cada tarifa.</li>
                        <li><strong>Rebaja de noches:</strong> Cuentan como cancelación sobre esas noches en específico.</li>
                        <li><strong>Casos de fuerza mayor:</strong> Te pedimos contactarnos a través de los canales oficiales. Evaluaremos cada solicitud bajo nuestra exclusiva consideración y política interna.</li>
                    </ul>

                    <h2 className="text-text-main font-display font-bold mt-10 mb-4 text-2xl">3. Horarios y Estadía</h2>
                    <ul className="list-disc pl-6 space-y-2 mb-6">
                        <li><strong>Check-in:</strong> A partir de las 16:00 hrs. de la fecha de llegada. Por favor avisa si estimas llegar más tarde para coordinar acceso.</li>
                        <li><strong>Check-out:</strong> Hasta las 12:00 hrs. de la fecha de salida. Si necesitas salir más tarde, escríbenos y lo coordinamos según disponibilidad.</li>
                    </ul>

                    <h2 className="text-text-main font-display font-bold mt-10 mb-4 text-2xl">4. Respeto por el Espacio y Convivencia</h2>
                    <p>TreePod es un entorno inserto en la naturaleza, enfocado en el descanso respetuoso del entorno.</p>
                    <ul className="list-disc pl-6 space-y-2 mb-6">
                        <li>Te pedimos mantener un volumen de voz y música acorde a un ambiente sereno. El horario de silencio es de 21:00 a 08:00 hrs (el mismo que informamos en Airbnb), y durante esas horas debes velar por no alterar el descanso de los demás ni afectar la fauna local circundante con estruendos excesivos.</li>
                        <li>El cuidado estructural y limpieza interior moderada del domo es de responsabilidad del huésped durante su estadía. Todo cobro por rotura, daño o destrucción de implementos e infraestructura por dolo o descuido inexcusable recaerá sobre el titular de la reserva.</li>
                        <li>En relación al consumo, te instamos a promover prácticas sostenibles del uso del agua y la energía, recordando que estamos en un entorno cordillerano.</li>
                    </ul>

                    <h2 className="text-text-main font-display font-bold mt-10 mb-4 text-2xl">5. Exención de Responsabilidad y Riesgos Naturales</h2>
                    <p>
                        TreePod se ubica en plena montaña de Valle Las Trancas, zona expuesta a las variables intrínsecas del clima silvestre (ej. nevazones, temporales, cortes repentinos del suministro de la red pública general).
                    </p>
                    <ul className="list-disc pl-6 space-y-2 mb-6">
                        <li>TreePod no se hace responsable por accidentes, caídas o situaciones físicas provocadas por factores inherentes a la actividad al aire libre. Todos los huéspedes asumen la condición agreste que rodea temporalmente las pasarelas o el bosque nativo. El actuar responsable y seguro es tu escudo principal.</li>
                        <li>En caso de pérdida de pertenencias personales, te sugerimos cerrar apropiadamente tu domo al salir de excursión, puesto que no podemos responsabilizarnos de eventualidades por descuido humano comprobable en el entorno del predio.</li>
                    </ul>

                    <div className="bg-surface-light/50 p-6 rounded-[2px] border border-[#1E1B16]/12 border-l-4 border-l-[#00ADEF] mt-6 font-bold text-text-main">
                        <p className="mb-2">¿Tienes alguna duda sobre nuestras condiciones?</p>
                        <p>Escríbenos y estaremos dispuestos a ayudarte y aclarar cada detalle a través de <strong>info@domostreepod.cl</strong></p>
                    </div>

                    <p className="text-sm mt-12 text-text-sub/70">
                        Última actualización: Marzo 2026.
                    </p>
                </div>
            </div>
        </main>
    );
}

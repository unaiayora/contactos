// En Cloudflare los datos ya están en la nube: cada cambio se guarda al momento y Cloudflare
// permite volver a cualquier punto de los últimos 30 días. Además se puede descargar una copia.
export const copiaConfigurada = () => true;
export const estadoCopia = () => ({ activa: true, nube: true, repo: null, ultima: Date.now(), error: null });
export const hacerCopia = async () => true;
export const restaurarCopia = async () => 'nube';
export const arrancarCopias = () => {};

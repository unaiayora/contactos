// En la versión del móvil no hay copia en la nube: las copias se descargan a mano (Ajustes).
export const copiaConfigurada = () => false;
export const estadoCopia = () => ({ activa: false, repo: null, ultima: null, error: null, local: true });
export const hacerCopia = async () => false;
export const restaurarCopia = async () => 'sin-configurar';
export const arrancarCopias = () => {};

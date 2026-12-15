// Se importa el primero en cada test: aísla la configuración del .env real.
process.env.SIN_ENV_FILE = '1';
process.env.APP_PASSWORD = 'clave-de-prueba';
process.env.SESSION_SECRET = 'secreto-de-prueba';
process.env.WA_APP_SECRET = 'app-secret-prueba';
process.env.WA_VERIFY_TOKEN = 'verify-prueba';
process.env.ZONA_HORARIA = 'Europe/Madrid';
